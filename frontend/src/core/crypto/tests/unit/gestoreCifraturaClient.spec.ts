import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  ChiaveDiarioNonDisponibileError,
  ErroreDecifraturaError,
  GestoreCifraturaClient,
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

  it('TC-UNIT-103.01 — rifiuta una passphrase più corta di 8 caratteri', async () => {
    await expect(new GestoreCifraturaClient().inizializzaChiaveDiario({ passphrase: 'corta' })).rejects.toMatchObject({
      codice: 'PASSPHRASE_NON_VALIDA',
    })
  })

  it('TC-UNIT-103.02 — rifiuta iterazioni PBKDF2 sotto il minimo', async () => {
    await expect(
      new GestoreCifraturaClient().inizializzaChiaveDiario({ passphrase: PASSPHRASE, iterazioni: 1000 })
    ).rejects.toMatchObject({ codice: 'PASSPHRASE_NON_VALIDA' })
  })
})

describe('GestoreCifraturaClient — sblocco e blocco', () => {

  it('TC-UNIT-105.01 — con passphrase vuota fallisce senza toccare le chiavi', async () => {
    await expect(new GestoreCifraturaClient().sbloccaConPassphrase({ passphrase: '', bundle })).rejects.toMatchObject({
      codice: 'PASSPHRASE_NON_VALIDA',
    })
  })

  it('TC-UNIT-105.02 — blocca() azzera la chiave: da quel momento cifrare è impossibile', async () => {
    const gestore = await gestoreSbloccato()
    gestore.blocca()
    expect(gestore.isSbloccato()).toBe(false)
    await expect(gestore.cifraLocaleAES('dato')).rejects.toBeInstanceOf(ChiaveDiarioNonDisponibileError)
  })
})

describe('GestoreCifraturaClient — Recovery Key', () => {
  it('TC-UNIT-104.01 — sblocca con la Recovery Key e restituisce il bundle invariato', async () => {
    const gestore = new GestoreCifraturaClient()
    const risultato = await gestore.gestisciRecoveryKey({ recoveryKeyFormattata: recoveryKey, bundle })
    expect(gestore.isSbloccato()).toBe(true)
    expect(risultato).toEqual(bundle)
  })

  it('TC-UNIT-104.02 — rifiuta una Recovery Key con formato non valido', async () => {
    await expect(
      new GestoreCifraturaClient().gestisciRecoveryKey({ recoveryKeyFormattata: 'non-valida', bundle })
    ).rejects.toMatchObject({ codice: 'RECOVERY_KEY_NON_VALIDA' })
  })

  it('TC-UNIT-104.03 — con nuova passphrase re-wrappa la DEK: la vecchia non funziona più, la nuova sì', async () => {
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
})

describe('GestoreCifraturaClient — cifratura testi (AES-256-GCM)', () => {
  let gestore: GestoreCifraturaClient

  beforeEach(async () => {
    gestore = await gestoreSbloccato()
  })

  it('TC-UNIT-101.01 — rileva la manomissione del ciphertext (tag GCM)', async () => {
    const payload = await gestore.cifraLocaleAES('integrità')
    const bytes = base64ToBytes(payload.payload_cifrato)
    bytes[0] ^= 0xff
    const manomesso: PayloadCifratoAES = { ...payload, payload_cifrato: bytesToBase64(bytes) }
    await expect(gestore.decifraLocaleAES(manomesso)).rejects.toBeInstanceOf(ErroreDecifraturaError)
  })

  it('TC-UNIT-101.02 — rifiuta un IV di lunghezza errata', async () => {
    const payload = await gestore.cifraLocaleAES('x')
    await expect(
      gestore.decifraLocaleAES({ ...payload, iv: bytesToBase64(new Uint8Array(8)) })
    ).rejects.toMatchObject({ codice: 'PAYLOAD_NON_VALIDO' })
  })

  it('TC-UNIT-101.03 — rifiuta una versione algoritmo sconosciuta', async () => {
    const payload = await gestore.cifraLocaleAES('x')
    const sconosciuto = { ...payload, versione_algoritmo: 'AES-v999' } as unknown as PayloadCifratoAES
    await expect(gestore.decifraLocaleAES(sconosciuto)).rejects.toMatchObject({
      codice: 'PAYLOAD_NON_VALIDO',
    })
  })
})

describe('GestoreCifraturaClient — allegati multipli', () => {
  let gestore: GestoreCifraturaClient

  beforeEach(async () => {
    gestore = await gestoreSbloccato()
  })

  it('TC-UNIT-101.04 — rileva un allegato manomesso', async () => {
    const cifrato = await gestore.cifraAllegatoLocaleAES(new Uint8Array(32).buffer)
    new Uint8Array(cifrato.contenuto_cifrato)[0] ^= 0xff
    await expect(gestore.decifraAllegatoLocaleAES(cifrato)).rejects.toBeInstanceOf(
      ErroreDecifraturaError
    )
  })

  it('TC-UNIT-101.05 — rifiuta IV o versione non validi', async () => {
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

  it('TC-UNIT-102.01 — rifiuta una chiave pubblica non valida', async () => {
    await expect(gestore.importaChiavePubblicaCDF('non-una-chiave')).rejects.toThrow()
  })

  it('TC-UNIT-102.02 — cifraAllegatoE2EE cifra un allegato binario con DEK effimera wrappata per il CDF', async () => {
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
