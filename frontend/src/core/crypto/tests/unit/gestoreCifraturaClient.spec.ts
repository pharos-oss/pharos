import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AES_GCM_IV_BYTES,
  ChiaveDiarioNonDisponibileError,
  ErroreCifraturaClient,
  ErroreDecifraturaError,
  GestoreCifraturaClient,
  PBKDF2_MIN_ITERATIONS,
  VERSIONE_ALGORITMO_DIARIO,
  VERSIONE_ALGORITMO_E2EE,
  base64ToBytes,
  bytesToBase64,
  type BundleChiaveDiario,
  type PayloadCifratoAES,
} from '../../gestoreCifraturaClient'

const PASSPHRASE = 'passphrase-di-test-1'
const subtle = globalThis.crypto.subtle

// PBKDF2 con 600.000 iterazioni è lento: il bundle si crea una sola volta per tutta la suite.
let bundle: BundleChiaveDiario
let recoveryKey: string

beforeAll(async () => {
  const gestore = new GestoreCifraturaClient()
  const risultato = await gestore.inizializzaChiaveDiario({ passphrase: PASSPHRASE })
  bundle = risultato.bundle
  recoveryKey = risultato.recoveryKeyFormattata
}, 30_000)

async function gestoreSbloccato(): Promise<GestoreCifraturaClient> {
  const gestore = new GestoreCifraturaClient()
  await gestore.sbloccaConPassphrase({ passphrase: PASSPHRASE, bundle })
  return gestore
}

describe('GestoreCifraturaClient — inizializzazione', () => {
  it('produce un bundle con due copie wrapped e parametri PBKDF2 conformi ad ADR-002', () => {
    expect(bundle.versione).toBe(1)
    expect(bundle.versione_algoritmo).toBe(VERSIONE_ALGORITMO_DIARIO)
    expect(bundle.copiaUtente.iterazioni).toBeGreaterThanOrEqual(PBKDF2_MIN_ITERATIONS)
    expect(base64ToBytes(bundle.copiaUtente.salt).byteLength).toBe(16) // 128 bit
    expect(base64ToBytes(bundle.copiaUtente.iv).byteLength).toBe(AES_GCM_IV_BYTES)
    expect(base64ToBytes(bundle.copiaRecovery.iv).byteLength).toBe(AES_GCM_IV_BYTES)
    expect(bundle.copiaUtente.dek_wrapped).not.toBe(bundle.copiaRecovery.dek_wrapped)
  })

  it('restituisce una Recovery Key da 256 bit (64 esadecimali in blocchi)', () => {
    expect(recoveryKey).toMatch(/^([0-9A-F]{8}-){7}[0-9A-F]{8}$/)
  })

  it('lascia il diario sbloccato dopo la creazione', async () => {
    const gestore = new GestoreCifraturaClient()
    expect(gestore.isSbloccato()).toBe(false)
    await gestore.inizializzaChiaveDiario({ passphrase: PASSPHRASE })
    expect(gestore.isSbloccato()).toBe(true)
  }, 30_000)

  it('rifiuta una passphrase più corta di 8 caratteri', async () => {
    await expect(new GestoreCifraturaClient().inizializzaChiaveDiario({ passphrase: 'corta' })).rejects.toMatchObject({
      codice: 'PASSPHRASE_NON_VALIDA',
    })
  })

  it('rifiuta iterazioni PBKDF2 sotto il minimo', async () => {
    await expect(
      new GestoreCifraturaClient().inizializzaChiaveDiario({ passphrase: PASSPHRASE, iterazioni: 1000 })
    ).rejects.toMatchObject({ codice: 'PASSPHRASE_NON_VALIDA' })
  })

  it('genera bundle diversi a ogni inizializzazione (salt e DEK casuali)', async () => {
    const altro = await new GestoreCifraturaClient().inizializzaChiaveDiario({ passphrase: PASSPHRASE })
    expect(altro.bundle.copiaUtente.salt).not.toBe(bundle.copiaUtente.salt)
    expect(altro.bundle.copiaUtente.dek_wrapped).not.toBe(bundle.copiaUtente.dek_wrapped)
    expect(altro.recoveryKeyFormattata).not.toBe(recoveryKey)
  }, 30_000)

  it('non contiene la passphrase né la Recovery Key in chiaro nel bundle', () => {
    const serializzato = JSON.stringify(bundle)
    expect(serializzato).not.toContain(PASSPHRASE)
    expect(serializzato).not.toContain(recoveryKey.replace(/-/g, ''))
  })
})

describe('GestoreCifraturaClient — sblocco e blocco', () => {
  it('sblocca con la passphrase corretta', async () => {
    const gestore = await gestoreSbloccato()
    expect(gestore.isSbloccato()).toBe(true)
  })

  it('con passphrase errata fallisce e resta bloccato', async () => {
    const gestore = new GestoreCifraturaClient()
    await expect(gestore.sbloccaConPassphrase({ passphrase: 'passphrase-sbagliata', bundle })).rejects.toBeInstanceOf(
      ErroreDecifraturaError
    )
    expect(gestore.isSbloccato()).toBe(false)
  })

  it('con passphrase vuota fallisce senza toccare le chiavi', async () => {
    await expect(new GestoreCifraturaClient().sbloccaConPassphrase({ passphrase: '', bundle })).rejects.toMatchObject({
      codice: 'PASSPHRASE_NON_VALIDA',
    })
  })

  it('con bundle corrotto fallisce', async () => {
    const corrotto: BundleChiaveDiario = {
      ...bundle,
      copiaUtente: { ...bundle.copiaUtente, dek_wrapped: bytesToBase64(new Uint8Array(40)) },
    }
    const gestore = new GestoreCifraturaClient()
    await expect(gestore.sbloccaConPassphrase({ passphrase: PASSPHRASE, bundle: corrotto })).rejects.toBeInstanceOf(
      ErroreDecifraturaError
    )
    expect(gestore.isSbloccato()).toBe(false)
  })

  it('blocca() azzera la chiave: da quel momento cifrare è impossibile', async () => {
    const gestore = await gestoreSbloccato()
    gestore.blocca()
    expect(gestore.isSbloccato()).toBe(false)
    await expect(gestore.cifraLocaleAES('dato')).rejects.toBeInstanceOf(ChiaveDiarioNonDisponibileError)
  })

  it('una passphrase sbagliata dopo uno sblocco riuscito lascia la chiave bloccata', async () => {
    const gestore = await gestoreSbloccato()
    await expect(gestore.sbloccaConPassphrase({ passphrase: 'passphrase-sbagliata', bundle })).rejects.toThrow()
    expect(gestore.isSbloccato()).toBe(false)
  })
})

describe('GestoreCifraturaClient — Recovery Key', () => {
  it('sblocca con la Recovery Key e restituisce il bundle invariato', async () => {
    const gestore = new GestoreCifraturaClient()
    const risultato = await gestore.gestisciRecoveryKey({ recoveryKeyFormattata: recoveryKey, bundle })
    expect(gestore.isSbloccato()).toBe(true)
    expect(risultato).toEqual(bundle)
  })

  it('accetta la Recovery Key in minuscolo e con spazi', async () => {
    const gestore = new GestoreCifraturaClient()
    await gestore.gestisciRecoveryKey({
      recoveryKeyFormattata: recoveryKey.toLowerCase().replace(/-/g, ' '),
      bundle,
    })
    expect(gestore.isSbloccato()).toBe(true)
  })

  it('la DEK recuperata decifra i dati cifrati con la passphrase', async () => {
    const conPassphrase = await gestoreSbloccato()
    const payload = await conPassphrase.cifraLocaleAES('evento riservato')

    const conRecovery = new GestoreCifraturaClient()
    await conRecovery.gestisciRecoveryKey({ recoveryKeyFormattata: recoveryKey, bundle })
    expect(await conRecovery.decifraLocaleAES(payload)).toBe('evento riservato')
  })

  it('rifiuta una Recovery Key con formato non valido', async () => {
    await expect(
      new GestoreCifraturaClient().gestisciRecoveryKey({ recoveryKeyFormattata: 'non-valida', bundle })
    ).rejects.toMatchObject({ codice: 'RECOVERY_KEY_NON_VALIDA' })
  })

  it('rifiuta una Recovery Key ben formata ma sbagliata', async () => {
    const sbagliata = Array(8).fill('AAAAAAAA').join('-')
    const gestore = new GestoreCifraturaClient()
    await expect(gestore.gestisciRecoveryKey({ recoveryKeyFormattata: sbagliata, bundle })).rejects.toBeInstanceOf(
      ErroreDecifraturaError
    )
    expect(gestore.isSbloccato()).toBe(false)
  })

  it('con nuova passphrase re-wrappa la DEK: la vecchia non funziona più, la nuova sì', async () => {
    const vecchio = await gestoreSbloccato()
    const payload = await vecchio.cifraLocaleAES('dato precedente al reset')

    const gestore = new GestoreCifraturaClient()
    const nuovoBundle = await gestore.gestisciRecoveryKey({ recoveryKeyFormattata: recoveryKey, bundle, nuovaPassphrase: 'nuova-passphrase-2' })

    expect(nuovoBundle.copiaUtente.salt).not.toBe(bundle.copiaUtente.salt)
    expect(nuovoBundle.copiaUtente.dek_wrapped).not.toBe(bundle.copiaUtente.dek_wrapped)
    expect(nuovoBundle.copiaRecovery).toEqual(bundle.copiaRecovery)
    expect(await gestore.decifraLocaleAES(payload)).toBe('dato precedente al reset')

    const conNuova = new GestoreCifraturaClient()
    await conNuova.sbloccaConPassphrase({ passphrase: 'nuova-passphrase-2', bundle: nuovoBundle })
    expect(await conNuova.decifraLocaleAES(payload)).toBe('dato precedente al reset')

    await expect(
      new GestoreCifraturaClient().sbloccaConPassphrase({ passphrase: PASSPHRASE, bundle: nuovoBundle })
    ).rejects.toBeInstanceOf(ErroreDecifraturaError)
  }, 30_000)

  it('rifiuta una nuova passphrase troppo corta', async () => {
    await expect(
      new GestoreCifraturaClient().gestisciRecoveryKey({ recoveryKeyFormattata: recoveryKey, bundle, nuovaPassphrase: 'corta' })
    ).rejects.toMatchObject({ codice: 'PASSPHRASE_NON_VALIDA' })
  })
})

describe('GestoreCifraturaClient — cifratura testi (AES-256-GCM)', () => {
  let gestore: GestoreCifraturaClient

  beforeEach(async () => {
    gestore = await gestoreSbloccato()
  })

  it('cifra e decifra un testo (round-trip)', async () => {
    const payload = await gestore.cifraLocaleAES('Oggi è successo un episodio.')
    expect(payload.versione_algoritmo).toBe(VERSIONE_ALGORITMO_DIARIO)
    expect(await gestore.decifraLocaleAES(payload)).toBe('Oggi è successo un episodio.')
  })

  it('gestisce unicode, emoji e stringa vuota', async () => {
    for (const testo of ['\u00e0\u00e8\u00ec\u00f2\u00f9 😀 \u6f22\u5b57', '', 'x'.repeat(100_000)]) {
      const payload = await gestore.cifraLocaleAES(testo)
      expect(await gestore.decifraLocaleAES(payload)).toBe(testo)
    }
  })

  it('il testo in chiaro non compare nel payload cifrato', async () => {
    const payload = await gestore.cifraLocaleAES('TESTO-SEGRETO-RICONOSCIBILE')
    expect(JSON.stringify(payload)).not.toContain('TESTO-SEGRETO')
    expect(atob(payload.payload_cifrato)).not.toContain('TESTO-SEGRETO')
  })

  it('usa un IV da 96 bit diverso a ogni cifratura dello stesso testo', async () => {
    const a = await gestore.cifraLocaleAES('uguale')
    const b = await gestore.cifraLocaleAES('uguale')
    expect(base64ToBytes(a.iv).byteLength).toBe(AES_GCM_IV_BYTES)
    expect(a.iv).not.toBe(b.iv)
    expect(a.payload_cifrato).not.toBe(b.payload_cifrato)
  })

  it('rileva la manomissione del ciphertext (tag GCM)', async () => {
    const payload = await gestore.cifraLocaleAES('integrità')
    const bytes = base64ToBytes(payload.payload_cifrato)
    bytes[0] ^= 0xff
    const manomesso: PayloadCifratoAES = { ...payload, payload_cifrato: bytesToBase64(bytes) }
    await expect(gestore.decifraLocaleAES(manomesso)).rejects.toBeInstanceOf(ErroreDecifraturaError)
  })

  it('rileva la manomissione dell’IV', async () => {
    const payload = await gestore.cifraLocaleAES('integrità')
    const iv = base64ToBytes(payload.iv)
    iv[0] ^= 0xff
    await expect(
      gestore.decifraLocaleAES({ ...payload, iv: bytesToBase64(iv) })
    ).rejects.toBeInstanceOf(ErroreDecifraturaError)
  })

  it('rifiuta un IV di lunghezza errata', async () => {
    const payload = await gestore.cifraLocaleAES('x')
    await expect(
      gestore.decifraLocaleAES({ ...payload, iv: bytesToBase64(new Uint8Array(8)) })
    ).rejects.toMatchObject({ codice: 'PAYLOAD_NON_VALIDO' })
  })

  it('rifiuta una versione algoritmo sconosciuta', async () => {
    const payload = await gestore.cifraLocaleAES('x')
    const sconosciuto = { ...payload, versione_algoritmo: 'AES-v999' } as unknown as PayloadCifratoAES
    await expect(gestore.decifraLocaleAES(sconosciuto)).rejects.toMatchObject({
      codice: 'PAYLOAD_NON_VALIDO',
    })
  })

  it('rifiuta Base64 non valido', async () => {
    const payload = await gestore.cifraLocaleAES('x')
    await expect(
      gestore.decifraLocaleAES({ ...payload, payload_cifrato: '!!!non-base64!!!' })
    ).rejects.toMatchObject({ codice: 'PAYLOAD_NON_VALIDO' })
  })

  it('un altro diario (altra DEK) non riesce a decifrare', async () => {
    const payload = await gestore.cifraLocaleAES('solo mio')
    const altro = new GestoreCifraturaClient()
    await altro.inizializzaChiaveDiario({ passphrase: PASSPHRASE })
    await expect(altro.decifraLocaleAES(payload)).rejects.toBeInstanceOf(ErroreDecifraturaError)
  }, 30_000)
})

describe('GestoreCifraturaClient — chiave mancante (diario bloccato)', () => {
  it.each([
    ['cifraLocaleAES', (g: GestoreCifraturaClient) => g.cifraLocaleAES('x')],
    [
      'decifraLocaleAES',
      (g: GestoreCifraturaClient) =>
        g.decifraLocaleAES({ payload_cifrato: 'AA==', iv: bytesToBase64(new Uint8Array(12)), versione_algoritmo: VERSIONE_ALGORITMO_DIARIO }),
    ],
    ['cifraAllegatoLocaleAES', (g: GestoreCifraturaClient) => g.cifraAllegatoLocaleAES(new ArrayBuffer(4))],
    [
      'decifraAllegatoLocaleAES',
      (g: GestoreCifraturaClient) =>
        g.decifraAllegatoLocaleAES({
          contenuto_cifrato: new ArrayBuffer(32),
          iv: bytesToBase64(new Uint8Array(12)),
          versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
        }),
    ],
  ])('%s lancia ChiaveDiarioNonDisponibileError', async (_nome, operazione) => {
    const gestore = new GestoreCifraturaClient()
    const errore = await operazione(gestore).catch((e: unknown) => e)
    expect(errore).toBeInstanceOf(ChiaveDiarioNonDisponibileError)
    expect(errore).toBeInstanceOf(ErroreCifraturaClient)
    expect((errore as ErroreCifraturaClient).codice).toBe('CHIAVE_NON_DISPONIBILE')
  })
})

describe('GestoreCifraturaClient — allegati multipli', () => {
  let gestore: GestoreCifraturaClient

  beforeEach(async () => {
    gestore = await gestoreSbloccato()
  })

  it('cifra e decifra un allegato binario', async () => {
    const originale = new Uint8Array([0, 1, 2, 3, 250, 251, 252, 253, 254, 255])
    const cifrato = await gestore.cifraAllegatoLocaleAES(originale.buffer)
    expect(cifrato.versione_algoritmo).toBe(VERSIONE_ALGORITMO_DIARIO)
    const decifrato = new Uint8Array(await gestore.decifraAllegatoLocaleAES(cifrato))
    expect(Array.from(decifrato)).toEqual(Array.from(originale))
  })

  it('gestisce più allegati con IV distinti e contenuti indipendenti', async () => {
    const file = [1, 2, 3, 4, 5].map((n) => new Uint8Array(1024).fill(n))
    const cifrati = await Promise.all(file.map((f) => gestore.cifraAllegatoLocaleAES(f.buffer)))

    expect(new Set(cifrati.map((c) => c.iv)).size).toBe(file.length)

    for (let i = 0; i < file.length; i++) {
      const dec = new Uint8Array(await gestore.decifraAllegatoLocaleAES(cifrati[i]))
      expect(Array.from(dec)).toEqual(Array.from(file[i]))
    }
  })

  it('il contenuto cifrato è più lungo di 16 byte (tag GCM) e diverso dal chiaro', async () => {
    const chiaro = new Uint8Array(64).fill(7)
    const cifrato = await gestore.cifraAllegatoLocaleAES(chiaro.buffer)
    expect(cifrato.contenuto_cifrato.byteLength).toBe(64 + 16)
    expect(Array.from(new Uint8Array(cifrato.contenuto_cifrato).slice(0, 64))).not.toEqual(
      Array.from(chiaro)
    )
  })

  it('accetta un allegato vuoto', async () => {
    const cifrato = await gestore.cifraAllegatoLocaleAES(new ArrayBuffer(0))
    expect((await gestore.decifraAllegatoLocaleAES(cifrato)).byteLength).toBe(0)
  })

  it('rileva un allegato manomesso', async () => {
    const cifrato = await gestore.cifraAllegatoLocaleAES(new Uint8Array(32).buffer)
    new Uint8Array(cifrato.contenuto_cifrato)[0] ^= 0xff
    await expect(gestore.decifraAllegatoLocaleAES(cifrato)).rejects.toBeInstanceOf(
      ErroreDecifraturaError
    )
  })

  it('rifiuta IV o versione non validi', async () => {
    const cifrato = await gestore.cifraAllegatoLocaleAES(new Uint8Array(8).buffer)
    await expect(
      gestore.decifraAllegatoLocaleAES({ ...cifrato, iv: bytesToBase64(new Uint8Array(4)) })
    ).rejects.toMatchObject({ codice: 'PAYLOAD_NON_VALIDO' })
    await expect(
      gestore.decifraAllegatoLocaleAES({ ...cifrato, versione_algoritmo: 'x' as never })
    ).rejects.toMatchObject({ codice: 'PAYLOAD_NON_VALIDO' })
  })
})

describe('GestoreCifraturaClient — E2EE verso il CDF', () => {
  let coppia: CryptoKeyPair
  let gestore: GestoreCifraturaClient

  beforeAll(async () => {
    coppia = await subtle.generateKey(
      { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
    )
  })

  beforeEach(async () => {
    gestore = await gestoreSbloccato()
  })

  async function decifraComeCdf(payload: Awaited<ReturnType<GestoreCifraturaClient['cifraE2EE']>>) {
    const dek = await subtle.unwrapKey(
      'raw',
      base64ToBytes(payload.dek_cifrata_cdf),
      coppia.privateKey,
      { name: 'RSA-OAEP' },
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    )
    const chiaro = await subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(payload.iv) },
      dek,
      base64ToBytes(payload.payload_cifrato)
    )
    return new TextDecoder().decode(chiaro)
  }

  it('il CDF con la chiave privata recupera il contenuto', async () => {
    const payload = await gestore.cifraE2EE({ dati: 'segnalazione', chiavePubblicaCDF: coppia.publicKey, keyVersionId: 'kv-1' })
    expect(payload.versione_algoritmo).toBe(VERSIONE_ALGORITMO_E2EE)
    expect(payload.key_version_id).toBe('kv-1')
    expect(await decifraComeCdf(payload)).toBe('segnalazione')
  })

  it('include la copia per l’utente, decifrabile con la DEK_Diario', async () => {
    const payload = await gestore.cifraE2EE({ dati: 'segnalazione', chiavePubblicaCDF: coppia.publicKey, keyVersionId: 'kv-1' })
    expect(payload.dek_cifrata_utente).not.toBeNull()
    expect(payload.iv_dek_utente).not.toBeNull()

    const dekDiario = (gestore as unknown as { dekDiario: CryptoKey }).dekDiario
    const dekPratica = await subtle.unwrapKey(
      'raw',
      base64ToBytes(payload.dek_cifrata_utente!),
      dekDiario,
      { name: 'AES-GCM', iv: base64ToBytes(payload.iv_dek_utente!) },
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    )
    const chiaro = await subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(payload.iv) },
      dekPratica,
      base64ToBytes(payload.payload_cifrato)
    )
    expect(new TextDecoder().decode(chiaro)).toBe('segnalazione')
  })

  it('senza copia utente i campi relativi sono null', async () => {
    const payload = await gestore.cifraE2EE({ dati: 'x', chiavePubblicaCDF: coppia.publicKey, keyVersionId: 'kv-1', includiCopiaUtente: false })
    expect(payload.dek_cifrata_utente).toBeNull()
    expect(payload.iv_dek_utente).toBeNull()
  })

  it('con diario bloccato cifra comunque per il CDF ma senza copia utente', async () => {
    const bloccato = new GestoreCifraturaClient()
    const payload = await bloccato.cifraE2EE({ dati: 'x', chiavePubblicaCDF: coppia.publicKey, keyVersionId: 'kv-1' })
    expect(payload.dek_cifrata_utente).toBeNull()
    expect(await decifraComeCdf(payload)).toBe('x')
  })

  it('ogni invio usa una DEK_Pratica e un IV nuovi', async () => {
    const a = await gestore.cifraE2EE({ dati: 'x', chiavePubblicaCDF: coppia.publicKey, keyVersionId: 'kv-1' })
    const b = await gestore.cifraE2EE({ dati: 'x', chiavePubblicaCDF: coppia.publicKey, keyVersionId: 'kv-1' })
    expect(a.dek_cifrata_cdf).not.toBe(b.dek_cifrata_cdf)
    expect(a.iv).not.toBe(b.iv)
  })

  it('importa la chiave pubblica da PEM e da Base64 SPKI', async () => {
    const spki = bytesToBase64(new Uint8Array(await subtle.exportKey('spki', coppia.publicKey)))
    const pem = `-----BEGIN PUBLIC KEY-----\n${spki.match(/.{1,64}/g)!.join('\n')}\n-----END PUBLIC KEY-----`

    for (const formato of [spki, pem]) {
      const chiave = await gestore.importaChiavePubblicaCDF(formato)
      expect(chiave.extractable).toBe(false)
      const payload = await gestore.cifraE2EE({ dati: 'via import', chiavePubblicaCDF: chiave, keyVersionId: 'kv-2' })
      expect(await decifraComeCdf(payload)).toBe('via import')
    }
  })

  it('rifiuta una chiave pubblica non valida', async () => {
    await expect(gestore.importaChiavePubblicaCDF('non-una-chiave')).rejects.toThrow()
  })

  it('cifraAllegatoE2EE cifra un allegato binario con DEK effimera wrappata per il CDF', async () => {
    const datiBinari = new Uint8Array([10, 20, 30, 40, 50]).buffer
    const esito = await gestore.cifraAllegatoE2EE({
      datiBinari,
      chiavePubblicaCDF: coppia.publicKey,
      keyVersionId: 'kv-allegato-1',
    })

    expect(esito.versione_algoritmo).toBe(VERSIONE_ALGORITMO_E2EE)
    expect(esito.key_version_id).toBe('kv-allegato-1')
    expect(esito.dek_cifrata_utente).not.toBeNull()

    const dekRaw = await subtle.unwrapKey(
      'raw',
      base64ToBytes(esito.dek_cifrata_cdf),
      coppia.privateKey,
      { name: 'RSA-OAEP' },
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    )
    const decifrato = await subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(esito.iv) },
      dekRaw,
      esito.contenuto_cifrato
    )
    expect(Array.from(new Uint8Array(decifrato))).toEqual([10, 20, 30, 40, 50])
  })
})

describe('GestoreCifraturaClient — igiene delle chiavi', () => {
  it('la DEK in RAM non è estraibile', async () => {
    const gestore = await gestoreSbloccato()
    const dek = (gestore as unknown as { dekDiario: CryptoKey }).dekDiario
    expect(dek.extractable).toBe(false)
    await expect(subtle.exportKey('raw', dek)).rejects.toThrow()
  })

  it('anche dopo recupero con Recovery Key la DEK non è estraibile', async () => {
    const gestore = new GestoreCifraturaClient()
    await gestore.gestisciRecoveryKey({ recoveryKeyFormattata: recoveryKey, bundle, nuovaPassphrase: 'nuova-passphrase-3' })
    const dek = (gestore as unknown as { dekDiario: CryptoKey }).dekDiario
    expect(dek.extractable).toBe(false)
  }, 30_000)

  it('nulla viene scritto in localStorage o sessionStorage', async () => {
    // Storage finti: non dipendono dall'ambiente (Node recenti definiscono un localStorage proprio)
    const scritture: string[] = []
    const storageSpia = {
      setItem: (chiave: string) => void scritture.push(chiave),
      getItem: () => null,
      removeItem: () => {},
      clear: () => {},
      key: () => null,
      length: 0,
    }
    vi.stubGlobal('localStorage', storageSpia)
    vi.stubGlobal('sessionStorage', storageSpia)
    try {
      const gestore = await gestoreSbloccato()
      await gestore.cifraLocaleAES('x')
      gestore.blocca()
      expect(scritture).toEqual([])
    } finally {
      // cspell:disable-next-line
      vi.unstubAllGlobals()
    }
  })
})

describe('utility Base64', () => {
  it('round-trip su byte arbitrari, anche oltre la dimensione del chunk', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => i % 256)
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(Array.from(bytes))
  })

  it('base64ToBytes lancia PAYLOAD_NON_VALIDO su input non valido', () => {
    expect(() => base64ToBytes('@@@')).toThrow(ErroreCifraturaClient)
  })
})
