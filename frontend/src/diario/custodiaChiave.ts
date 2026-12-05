import { VERSIONE_BUSTA, codifica } from './cripto'
import type { BustaCifrata } from './tipi'

/**
 * Custodia della chiave del Diario (ADR-002, «Diario»): `DEK_Diario` (AES-256-GCM) non viene mai
 * salvata in chiaro, ma solo *wrapped* in due copie indipendenti:
 *  - dalla passphrase dell'utente (PBKDF2-SHA256, ≥ 600.000 iterazioni, salt casuale ≥ 128 bit);
 *  - da una Recovery Key casuale a 256 bit, mostrata una sola volta all'utente.
 * Perdere sia la passphrase sia la Recovery Key rende il Diario irrecuperabile (rischio accettato nell'ADR).
 */

export const ITERAZIONI_PBKDF2_MIN = 600_000
export const LUNGHEZZA_SALE_BYTE = 16
export const LUNGHEZZA_RECOVERY_KEY_BYTE = 32
/** DA CONFERMARE con i PM: l'ADR fissa la lunghezza minima (≥ 20) solo per la passphrase CDF. */
export const LUNGHEZZA_MIN_PASSPHRASE = 12

const CONTESTO_WRAP_PASSPHRASE = 'pharos:diario:dek:passphrase:v1'
const CONTESTO_WRAP_RECOVERY = 'pharos:diario:dek:recovery:v1'

export type CodiceErroreCustodia =
  | 'PASSPHRASE_TROPPO_CORTA'
  | 'PASSPHRASE_ERRATA'
  | 'RECOVERY_KEY_NON_VALIDA'
  | 'PARAMETRI_KDF_DEBOLI'

export class ErroreCustodia extends Error {
  readonly codice: CodiceErroreCustodia

  constructor(codice: CodiceErroreCustodia, messaggio: string) {
    super(messaggio)
    this.name = 'ErroreCustodia'
    this.codice = codice
  }
}

/** Ciò che si conserva sul dispositivo: nessun dato utile senza passphrase o Recovery Key. */
export interface ChiaveCustodita {
  versione: 1
  kdf: { algoritmo: 'PBKDF2-SHA256'; iterazioni: number; sale: Uint8Array }
  wrapPassphrase: BustaCifrata
  wrapRecovery: BustaCifrata
}

export interface OpzioniCustodia {
  /** Iterazioni PBKDF2; default e minimo: `ITERAZIONI_PBKDF2_MIN`. */
  iterazioni?: number
  /** SOLO PER I TEST: consente iterazioni sotto il minimo (senza, la creazione e lo sblocco le rifiutano). */
  consentiIterazioniBasseSoloTest?: boolean
}

export interface CustodiaCreata {
  custodia: ChiaveCustodita
  /** Chiave non esportabile, pronta all'uso. */
  chiave: CryptoKey
  /** Da mostrare una sola volta all'utente. */
  recoveryKey: string
}

// ---------- Recovery Key: formato leggibile ----------

export function generaRecoveryKey(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(LUNGHEZZA_RECOVERY_KEY_BYTE))
}

/** 64 caratteri esadecimali in 8 gruppi da 8, separati da «-». */
export function formattaRecoveryKey(byte: Uint8Array): string {
  const esa = [...byte].map((b) => b.toString(16).padStart(2, '0')).join('')
  return (esa.match(/.{8}/g) ?? []).join('-')
}

export function leggiRecoveryKey(testo: string): Uint8Array {
  const pulito = testo.replace(/[\s-]/g, '').toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(pulito)) {
    throw new ErroreCustodia('RECOVERY_KEY_NON_VALIDA', 'Recovery Key non valida.')
  }
  return Uint8Array.from((pulito.match(/.{2}/g) ?? []).map((c) => parseInt(c, 16)))
}

// ---------- Primitive ----------

function controllaPassphrase(passphrase: string): string {
  const normalizzata = passphrase.normalize('NFKC')
  if (normalizzata.length < LUNGHEZZA_MIN_PASSPHRASE) {
    throw new ErroreCustodia(
      'PASSPHRASE_TROPPO_CORTA',
      `La passphrase deve avere almeno ${LUNGHEZZA_MIN_PASSPHRASE} caratteri.`,
    )
  }
  return normalizzata
}

function iterazioniValide(opzioni: OpzioniCustodia): number {
  const iterazioni = opzioni.iterazioni ?? ITERAZIONI_PBKDF2_MIN
  if (iterazioni < ITERAZIONI_PBKDF2_MIN && !opzioni.consentiIterazioniBasseSoloTest) {
    throw new ErroreCustodia('PARAMETRI_KDF_DEBOLI', 'Iterazioni PBKDF2 inferiori al minimo.')
  }
  return iterazioni
}

async function derivaKekDaPassphrase(
  passphrase: string,
  sale: Uint8Array,
  iterazioni: number,
): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', codifica(passphrase) as BufferSource, 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sale as BufferSource, iterations: iterazioni },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  )
}

function importaKekDaRecoveryKey(byte: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', byte as BufferSource, { name: 'AES-GCM', length: 256 }, false, [
    'wrapKey',
    'unwrapKey',
  ])
}

async function avvolgi(dek: CryptoKey, kek: CryptoKey, contesto: string): Promise<BustaCifrata> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cifrato = await crypto.subtle.wrapKey('raw', dek, kek, {
    name: 'AES-GCM',
    iv: iv as BufferSource,
    additionalData: codifica(contesto) as BufferSource,
  })
  return { versione: VERSIONE_BUSTA, iv, testoCifrato: new Uint8Array(cifrato) }
}

async function svolgi(
  busta: BustaCifrata,
  kek: CryptoKey,
  contesto: string,
  estraibile: boolean,
  erroreSeFallisce: ErroreCustodia,
): Promise<CryptoKey> {
  try {
    return await crypto.subtle.unwrapKey(
      'raw',
      busta.testoCifrato as BufferSource,
      kek,
      {
        name: 'AES-GCM',
        iv: busta.iv as BufferSource,
        additionalData: codifica(contesto) as BufferSource,
      },
      { name: 'AES-GCM', length: 256 },
      estraibile,
      ['encrypt', 'decrypt'],
    )
  } catch {
    throw erroreSeFallisce
  }
}

const erroreSbagliata = () => new ErroreCustodia('PASSPHRASE_ERRATA', 'Passphrase errata.')
const erroreRecovery = () => new ErroreCustodia('RECOVERY_KEY_NON_VALIDA', 'Recovery Key non valida.')

function controllaKdf(custodia: ChiaveCustodita, opzioni: OpzioniCustodia): void {
  if (custodia.versione !== 1 || custodia.kdf.algoritmo !== 'PBKDF2-SHA256') {
    throw new ErroreCustodia('PARAMETRI_KDF_DEBOLI', 'Formato della custodia non supportato.')
  }
  // Un attaccante che altera il record non deve poter abbassare il costo del KDF.
  if (custodia.kdf.iterazioni < ITERAZIONI_PBKDF2_MIN && !opzioni.consentiIterazioniBasseSoloTest) {
    throw new ErroreCustodia('PARAMETRI_KDF_DEBOLI', 'Iterazioni PBKDF2 inferiori al minimo.')
  }
}

async function dekDaPassphrase(
  custodia: ChiaveCustodita,
  passphrase: string,
  estraibile: boolean,
  opzioni: OpzioniCustodia,
): Promise<CryptoKey> {
  controllaKdf(custodia, opzioni)
  const kek = await derivaKekDaPassphrase(
    passphrase.normalize('NFKC'),
    custodia.kdf.sale,
    custodia.kdf.iterazioni,
  )
  return svolgi(custodia.wrapPassphrase, kek, CONTESTO_WRAP_PASSPHRASE, estraibile, erroreSbagliata())
}

async function dekDaRecovery(
  custodia: ChiaveCustodita,
  recoveryKey: string,
  estraibile: boolean,
): Promise<CryptoKey> {
  const kek = await importaKekDaRecoveryKey(leggiRecoveryKey(recoveryKey))
  return svolgi(custodia.wrapRecovery, kek, CONTESTO_WRAP_RECOVERY, estraibile, erroreRecovery())
}

async function avvolgiConPassphrase(
  dek: CryptoKey,
  passphrase: string,
  iterazioni: number,
): Promise<Pick<ChiaveCustodita, 'kdf' | 'wrapPassphrase'>> {
  const sale = crypto.getRandomValues(new Uint8Array(LUNGHEZZA_SALE_BYTE))
  const kek = await derivaKekDaPassphrase(passphrase, sale, iterazioni)
  return {
    kdf: { algoritmo: 'PBKDF2-SHA256', iterazioni, sale },
    wrapPassphrase: await avvolgi(dek, kek, CONTESTO_WRAP_PASSPHRASE),
  }
}

// ---------- API ----------

/** Primo avvio: genera `DEK_Diario`, la avvolge con passphrase e Recovery Key. */
export async function creaCustodia(
  passphrase: string,
  opzioni: OpzioniCustodia = {},
): Promise<CustodiaCreata> {
  const normalizzata = controllaPassphrase(passphrase)
  const iterazioni = iterazioniValide(opzioni)
  // Esportabile solo qui, per poterla avvolgere; l'oggetto non esce da questa funzione.
  const dek = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
  const recoveryByte = generaRecoveryKey()
  const custodia: ChiaveCustodita = {
    versione: 1,
    ...(await avvolgiConPassphrase(dek, normalizzata, iterazioni)),
    wrapRecovery: await avvolgi(dek, await importaKekDaRecoveryKey(recoveryByte), CONTESTO_WRAP_RECOVERY),
  }
  const chiave = await dekDaPassphrase(custodia, normalizzata, false, opzioni)
  return { custodia, chiave, recoveryKey: formattaRecoveryKey(recoveryByte) }
}

export function sbloccaConPassphrase(
  custodia: ChiaveCustodita,
  passphrase: string,
  opzioni: OpzioniCustodia = {},
): Promise<CryptoKey> {
  return dekDaPassphrase(custodia, passphrase, false, opzioni)
}

export function sbloccaConRecoveryKey(custodia: ChiaveCustodita, recoveryKey: string): Promise<CryptoKey> {
  return dekDaRecovery(custodia, recoveryKey, false)
}

/** Cambio passphrase: la DEK resta la stessa, quindi i dati già cifrati restano leggibili. */
export async function cambiaPassphrase(
  custodia: ChiaveCustodita,
  vecchia: string,
  nuova: string,
  opzioni: OpzioniCustodia = {},
): Promise<ChiaveCustodita> {
  const nuovaNorm = controllaPassphrase(nuova)
  const dek = await dekDaPassphrase(custodia, vecchia, true, opzioni)
  return {
    ...custodia,
    ...(await avvolgiConPassphrase(dek, nuovaNorm, iterazioniValide(opzioni))),
  }
}

/** Passphrase dimenticata: con la Recovery Key si imposta una nuova passphrase. */
export async function ripristinaConRecoveryKey(
  custodia: ChiaveCustodita,
  recoveryKey: string,
  nuovaPassphrase: string,
  opzioni: OpzioniCustodia = {},
): Promise<CustodiaCreata['custodia']> {
  const nuovaNorm = controllaPassphrase(nuovaPassphrase)
  const dek = await dekDaRecovery(custodia, recoveryKey, true)
  return {
    ...custodia,
    ...(await avvolgiConPassphrase(dek, nuovaNorm, iterazioniValide(opzioni))),
  }
}

/** SDD `gestisciRecoveryKey()`: emette una nuova Recovery Key (la vecchia smette di funzionare). */
export async function rigeneraRecoveryKey(
  custodia: ChiaveCustodita,
  passphrase: string,
  opzioni: OpzioniCustodia = {},
): Promise<{ custodia: ChiaveCustodita; recoveryKey: string }> {
  const dek = await dekDaPassphrase(custodia, passphrase, true, opzioni)
  const recoveryByte = generaRecoveryKey()
  return {
    custodia: {
      ...custodia,
      wrapRecovery: await avvolgi(dek, await importaKekDaRecoveryKey(recoveryByte), CONTESTO_WRAP_RECOVERY),
    },
    recoveryKey: formattaRecoveryKey(recoveryByte),
  }
}
