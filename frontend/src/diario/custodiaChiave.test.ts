// @vitest-environment node
// Ambiente "node": Web Crypto non è disponibile in jsdom; fake-indexeddb sostituisce IndexedDB.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { ArchivioChiaveDexie, ArchivioChiaveInMemoria } from './archivioChiave'
import { cifra, codifica, decifra, decodifica } from './cripto'
import {
  ErroreCustodia,
  ITERAZIONI_PBKDF2_MIN,
  cambiaPassphrase,
  creaCustodia,
  formattaRecoveryKey,
  leggiRecoveryKey,
  rigeneraRecoveryKey,
  ripristinaConRecoveryKey,
  sbloccaConPassphrase,
  sbloccaConRecoveryKey,
} from './custodiaChiave'
import { GestoreCifraturaClient } from './gestoreCifraturaClient'
import { ErroreChiaveNonDisponibile } from './providerChiave'
import { ProviderChiaveCustodita } from './providerChiaveCustodita'

const PASS = 'una passphrase lunga e privata'
const NUOVA = 'un’altra passphrase ancora più lunga'
// Con 600.000 iterazioni ogni derivazione costa ~0.2–0.5 s: i test usano il valore di produzione
// solo dove serve, gli altri lo abbassano (consentito solo sotto Vitest).
const VELOCE = { iterazioni: 1_000, consentiIterazioniBasseSoloTest: true }

const cifraProva = async (chiave: CryptoKey) => cifra(chiave, codifica('segreto'), 'ctx')
const leggiProva = async (chiave: CryptoKey, busta: Awaited<ReturnType<typeof cifraProva>>) =>
  decodifica(await decifra(chiave, busta, 'ctx'))

describe('Recovery Key: formato', () => {
  it('formatta e rilegge a 256 bit', () => {
    const byte = crypto.getRandomValues(new Uint8Array(32))
    const testo = formattaRecoveryKey(byte)
    expect(testo).toMatch(/^([0-9a-f]{8}-){7}[0-9a-f]{8}$/)
    expect(leggiRecoveryKey(testo.toUpperCase().replaceAll('-', ' '))).toEqual(byte)
  })

  it('rifiuta chiavi malformate', () => {
    for (const x of ['', 'abc', 'z'.repeat(64), 'a'.repeat(63)]) {
      expect(() => leggiRecoveryKey(x)).toThrow(ErroreCustodia)
    }
  })
})

describe('creaCustodia', () => {
  it('usa PBKDF2 ≥ 600.000 iterazioni e sale ≥ 128 bit per default', async () => {
    const { custodia } = await creaCustodia(PASS)
    expect(custodia.kdf.algoritmo).toBe('PBKDF2-SHA256')
    expect(custodia.kdf.iterazioni).toBe(ITERAZIONI_PBKDF2_MIN)
    expect(custodia.kdf.sale.byteLength).toBeGreaterThanOrEqual(16)
  })

  it('la chiave restituita non è esportabile', async () => {
    const { chiave } = await creaCustodia(PASS, VELOCE)
    expect(chiave.extractable).toBe(false)
    await expect(crypto.subtle.exportKey('raw', chiave)).rejects.toThrow()
  })

  it('rifiuta una passphrase troppo corta', async () => {
    await expect(creaCustodia('corta', VELOCE)).rejects.toMatchObject({ codice: 'PASSPHRASE_TROPPO_CORTA' })
  })

  it('due custodie hanno sale, IV e Recovery Key diversi', async () => {
    const a = await creaCustodia(PASS, VELOCE)
    const b = await creaCustodia(PASS, VELOCE)
    expect(a.custodia.kdf.sale).not.toEqual(b.custodia.kdf.sale)
    expect(a.custodia.wrapPassphrase.iv).not.toEqual(b.custodia.wrapPassphrase.iv)
    expect(a.recoveryKey).not.toBe(b.recoveryKey)
  })

  it('la custodia non contiene la DEK né la passphrase in chiaro', async () => {
    const { custodia } = await creaCustodia(PASS, VELOCE)
    const dump = JSON.stringify(custodia, (_, v) => (v instanceof Uint8Array ? [...v] : v))
    expect(dump).not.toContain('passphrase lunga')
    expect(custodia.wrapPassphrase.testoCifrato.byteLength).toBe(32 + 16) // DEK AES-256 + tag GCM
  })
})

describe('sblocco', () => {
  it('con la passphrase decifra ciò che era stato cifrato alla creazione', async () => {
    const { custodia, chiave } = await creaCustodia(PASS, VELOCE)
    const busta = await cifraProva(chiave)
    expect(await leggiProva(await sbloccaConPassphrase(custodia, PASS, VELOCE), busta)).toBe('segreto')
  })

  it('con la Recovery Key sblocca la stessa chiave', async () => {
    const { custodia, chiave, recoveryKey } = await creaCustodia(PASS, VELOCE)
    const busta = await cifraProva(chiave)
    expect(await leggiProva(await sbloccaConRecoveryKey(custodia, recoveryKey), busta)).toBe('segreto')
  })

  it('passphrase errata → PASSPHRASE_ERRATA', async () => {
    const { custodia } = await creaCustodia(PASS, VELOCE)
    await expect(sbloccaConPassphrase(custodia, 'passphrase sbagliata!!', VELOCE)).rejects.toMatchObject({
      codice: 'PASSPHRASE_ERRATA',
    })
  })

  it('Recovery Key ben formata ma errata → RECOVERY_KEY_NON_VALIDA', async () => {
    const { custodia } = await creaCustodia(PASS, VELOCE)
    const altra = formattaRecoveryKey(crypto.getRandomValues(new Uint8Array(32)))
    await expect(sbloccaConRecoveryKey(custodia, altra)).rejects.toMatchObject({
      codice: 'RECOVERY_KEY_NON_VALIDA',
    })
  })

  it('un byte alterato nella DEK avvolta viene rilevato', async () => {
    const { custodia } = await creaCustodia(PASS, VELOCE)
    custodia.wrapPassphrase.testoCifrato[0] = (custodia.wrapPassphrase.testoCifrato[0] ?? 0) ^ 0xff
    await expect(sbloccaConPassphrase(custodia, PASS, VELOCE)).rejects.toBeInstanceOf(ErroreCustodia)
  })

  it('le due copie non sono intercambiabili (contesto autenticato)', async () => {
    const { custodia } = await creaCustodia(PASS, VELOCE)
    const scambiata = { ...custodia, wrapPassphrase: custodia.wrapRecovery }
    await expect(sbloccaConPassphrase(scambiata, PASS, VELOCE)).rejects.toBeInstanceOf(ErroreCustodia)
  })

  it('rifiuta un record con iterazioni abbassate (downgrade)', async () => {
    const { custodia } = await creaCustodia(PASS, VELOCE)
    // Senza il flag di test (come in produzione) il record con 1.000 iterazioni è rifiutato.
    await expect(sbloccaConPassphrase(custodia, PASS)).rejects.toMatchObject({
      codice: 'PARAMETRI_KDF_DEBOLI',
    })
    await expect(creaCustodia(PASS, { iterazioni: 1_000 })).rejects.toMatchObject({
      codice: 'PARAMETRI_KDF_DEBOLI',
    })
  })
})

describe('cambio passphrase e Recovery Key', () => {
  it('cambia passphrase senza perdere i dati', async () => {
    const { custodia, chiave } = await creaCustodia(PASS, VELOCE)
    const busta = await cifraProva(chiave)
    const nuova = await cambiaPassphrase(custodia, PASS, NUOVA, VELOCE)
    await expect(sbloccaConPassphrase(nuova, PASS, VELOCE)).rejects.toMatchObject({ codice: 'PASSPHRASE_ERRATA' })
    expect(await leggiProva(await sbloccaConPassphrase(nuova, NUOVA, VELOCE), busta)).toBe('segreto')
    expect(nuova.kdf.sale).not.toEqual(custodia.kdf.sale)
  })

  it('cambio con vecchia passphrase errata → errore e nulla cambia', async () => {
    const { custodia } = await creaCustodia(PASS, VELOCE)
    await expect(cambiaPassphrase(custodia, 'non è questa!!!!', NUOVA, VELOCE)).rejects.toMatchObject({
      codice: 'PASSPHRASE_ERRATA',
    })
  })

  it('passphrase dimenticata: la Recovery Key permette di impostarne una nuova', async () => {
    const { custodia, chiave, recoveryKey } = await creaCustodia(PASS, VELOCE)
    const busta = await cifraProva(chiave)
    const nuova = await ripristinaConRecoveryKey(custodia, recoveryKey, NUOVA, VELOCE)
    expect(await leggiProva(await sbloccaConPassphrase(nuova, NUOVA, VELOCE), busta)).toBe('segreto')
    // la Recovery Key resta valida
    expect(await leggiProva(await sbloccaConRecoveryKey(nuova, recoveryKey), busta)).toBe('segreto')
  })

  it('rigenerare la Recovery Key invalida la vecchia e conserva i dati', async () => {
    const { custodia, chiave, recoveryKey } = await creaCustodia(PASS, VELOCE)
    const busta = await cifraProva(chiave)
    const r = await rigeneraRecoveryKey(custodia, PASS, VELOCE)
    expect(r.recoveryKey).not.toBe(recoveryKey)
    await expect(sbloccaConRecoveryKey(r.custodia, recoveryKey)).rejects.toBeInstanceOf(ErroreCustodia)
    expect(await leggiProva(await sbloccaConRecoveryKey(r.custodia, r.recoveryKey), busta)).toBe('segreto')
  })
})

describe('ProviderChiaveCustodita + archivio', () => {
  it('bloccato: ottieniChiave lancia ErroreChiaveNonDisponibile (nessun fallback in chiaro)', async () => {
    const provider = new ProviderChiaveCustodita(new ArchivioChiaveInMemoria(), VELOCE)
    await expect(provider.ottieniChiave()).rejects.toBeInstanceOf(ErroreChiaveNonDisponibile)
    await expect(provider.sbloccaConPassphrase(PASS)).rejects.toBeInstanceOf(ErroreChiaveNonDisponibile)
  })

  it('ciclo completo: inizializza → blocca → riavvio → sblocca → cifra', async () => {
    const archivio = new ArchivioChiaveInMemoria()
    const p1 = new ProviderChiaveCustodita(archivio, VELOCE)
    const recovery = await p1.inizializza(PASS)
    expect(recovery).toMatch(/^([0-9a-f]{8}-){7}[0-9a-f]{8}$/)
    const gestore1 = new GestoreCifraturaClient(p1)
    const busta = await gestore1.cifraLocaleAES('dato riservato', 'evento:1')

    p1.blocca()
    await expect(gestore1.decifraLocaleAES(busta, 'evento:1')).rejects.toBeInstanceOf(ErroreChiaveNonDisponibile)

    const p2 = new ProviderChiaveCustodita(archivio, VELOCE) // «nuova sessione»: stessa custodia salvata
    await p2.sbloccaConPassphrase(PASS)
    expect(await new GestoreCifraturaClient(p2).decifraLocaleAES(busta, 'evento:1')).toBe('dato riservato')
  })

  it('non sovrascrive una custodia esistente', async () => {
    const archivio = new ArchivioChiaveInMemoria()
    await new ProviderChiaveCustodita(archivio, VELOCE).inizializza(PASS)
    await expect(new ProviderChiaveCustodita(archivio, VELOCE).inizializza(NUOVA)).rejects.toThrow()
  })

  it('ripristino con Recovery Key sblocca e salva la nuova passphrase', async () => {
    const archivio = new ArchivioChiaveInMemoria()
    const p = new ProviderChiaveCustodita(archivio, VELOCE)
    const recovery = await p.inizializza(PASS)
    const busta = await new GestoreCifraturaClient(p).cifraLocaleAES('x', 'c')
    const q = new ProviderChiaveCustodita(archivio, VELOCE)
    await q.ripristinaConRecoveryKey(recovery, NUOVA)
    expect(q.sbloccata).toBe(true)
    const r = new ProviderChiaveCustodita(archivio, VELOCE)
    await r.sbloccaConPassphrase(NUOVA)
    expect(await new GestoreCifraturaClient(r).decifraLocaleAES(busta, 'c')).toBe('x')
  })

  it('GestoreCifraturaClient.gestisciRecoveryKey emette una nuova chiave', async () => {
    const p = new ProviderChiaveCustodita(new ArchivioChiaveInMemoria(), VELOCE)
    const prima = await p.inizializza(PASS)
    const nuova = await new GestoreCifraturaClient(p).gestisciRecoveryKey(PASS)
    expect(nuova).not.toBe(prima)
  })

  it('persiste su IndexedDB (Dexie) e sopravvive a una nuova istanza', async () => {
    const nome = `test-chiavi-${crypto.randomUUID()}`
    const p1 = new ProviderChiaveCustodita(new ArchivioChiaveDexie(nome), VELOCE)
    await p1.inizializza(PASS)
    const busta = await new GestoreCifraturaClient(p1).cifraLocaleAES('persistente', 'c')

    const p2 = new ProviderChiaveCustodita(new ArchivioChiaveDexie(nome), VELOCE)
    expect(await p2.esisteCustodia()).toBe(true)
    await p2.sbloccaConPassphrase(PASS)
    expect(await new GestoreCifraturaClient(p2).decifraLocaleAES(busta, 'c')).toBe('persistente')
  })

  it('su IndexedDB non finisce nulla di leggibile', async () => {
    const nome = `test-chiavi-${crypto.randomUUID()}`
    const archivio = new ArchivioChiaveDexie(nome)
    await new ProviderChiaveCustodita(archivio, VELOCE).inizializza(PASS)
    const record = await archivio.carica()
    expect(JSON.stringify(record, (_, v) => (v instanceof Uint8Array ? [...v] : v))).not.toContain('passphrase')
  })
})
