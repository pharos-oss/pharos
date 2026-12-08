/**
 * GestoreCifraturaClient — Infrastruttura crittografica lato client (Web Crypto API).
 *
 * Implementa il modello crittografico definito in ADR-002 (§4.2, §4.4, §4.6) e SDD:
 * - Diario, Eventi, Allegati e Bozze: AES-256-GCM con IV casuale a 96 bit per ogni record/file
 *   e chiave simmetrica DEK_Diario archiviata solo wrapped in due copie:
 *   1) KEK derivata da passphrase utente (PBKDF2-SHA256, >= 600.000 iterazioni, salt >= 128 bit)
 *   2) KEK derivata da Recovery Key casuale a 256 bit
 * - Segnalazioni inviate (E2EE): Envelope Encryption AES-256-GCM + RSA-OAEP (SHA-256).
 * - Igiene delle chiavi: le CryptoKey sbloccate in RAM hanno sempre extractable = false
 *   e non vengono mai persistite in localStorage/sessionStorage/cookie.
 */

export const VERSIONE_ALGORITMO_DIARIO = 'AES-256-GCM-v1' as const
export const VERSIONE_ALGORITMO_E2EE = 'E2EE-AES256GCM-RSAOAEP-SHA256-v1' as const
export const PBKDF2_MIN_ITERATIONS = 600_000
export const AES_GCM_IV_BYTES = 12 // 96 bit
export const PBKDF2_SALT_BYTES = 16 // 128 bit
export const RECOVERY_KEY_BYTES = 32 // 256 bit

export interface PayloadCifratoAES {
  payload_cifrato: string // Base64
  iv: string // Base64 (12 byte / 96 bit)
  versione_algoritmo: typeof VERSIONE_ALGORITMO_DIARIO
}

export interface AllegatoCifratoAES {
  contenuto_cifrato: ArrayBuffer
  iv: string // Base64 (12 byte / 96 bit)
  versione_algoritmo: typeof VERSIONE_ALGORITMO_DIARIO
}

export interface PayloadCifratoE2EE {
  payload_cifrato: string // Base64
  iv: string // Base64 (12 byte / 96 bit)
  versione_algoritmo: typeof VERSIONE_ALGORITMO_E2EE
  dek_cifrata_cdf: string // Base64 (RSA-OAEP SHA-256)
  dek_cifrata_utente: string | null // Base64 (AES-GCM wrapped con DEK_Diario o null)
  iv_dek_utente: string | null // Base64 (12 byte) se dek_cifrata_utente valorizzata
  key_version_id: string
}

export interface AllegatoCifratoE2EE {
  contenuto_cifrato: ArrayBuffer
  iv: string // Base64 (12 byte / 96 bit)
  versione_algoritmo: typeof VERSIONE_ALGORITMO_E2EE
  dek_cifrata_cdf: string // Base64 (RSA-OAEP SHA-256)
  dek_cifrata_utente: string | null // Base64 (AES-GCM wrapped con DEK_Diario o null)
  iv_dek_utente: string | null // Base64 (12 byte) se dek_cifrata_utente valorizzata
  key_version_id: string
}

export interface RichiestaCifraturaAllegatoE2EE {
  datiBinari: ArrayBuffer
  chiavePubblicaCDF: CryptoKey
  keyVersionId: string
  includiCopiaUtente?: boolean
}

export interface CopiaChiaveWrapped {
  dek_wrapped: string // Base64
  iv: string // Base64 (12 byte)
  salt: string // Base64 (16 byte)
  iterazioni: number
}

export interface BundleChiaveDiario {
  versione: 1
  versione_algoritmo: typeof VERSIONE_ALGORITMO_DIARIO
  /** Copia della DEK_Diario cifrata con la KEK derivata dalla passphrase utente. */
  copiaUtente: CopiaChiaveWrapped
  copiaRecovery: {
    dek_wrapped: string // Base64
    iv: string // Base64 (12 byte)
  }
  creatoIl: string // ISO-8601 UTC
  aggiornatoIl: string // ISO-8601 UTC
}

export interface RisultatoInizializzazioneChiave {
  bundle: BundleChiaveDiario
  /** Recovery Key a 256 bit in formato esadecimale a blocchi da mostrare una sola volta all'utente. */
  recoveryKeyFormattata: string
}

export interface OpzioniInizializzazioneChiave {
  passphrase: string
  iterazioni?: number
}

export interface CredenzialiSbloccoPassphrase {
  passphrase: string
  bundle: BundleChiaveDiario
}

export interface RichiestaRecoveryKey {
  recoveryKeyFormattata: string
  bundle: BundleChiaveDiario
  nuovaPassphrase?: string
}

export interface RichiestaCifraturaE2EE {
  dati: string
  chiavePubblicaCDF: CryptoKey
  keyVersionId: string
  includiCopiaUtente?: boolean
}

export interface RichiestaDecifraturaE2EEUtente {
  payload_cifrato: string // Base64 AES-256-GCM (cifrato con la DEK_Pratica)
  iv: string // Base64 96 bit
  dek_cifrata_utente: string // Base64 DEK_Pratica wrappata (AES-GCM) con la DEK_Diario
  iv_dek_utente: string // Base64 96 bit
}

export type CodiceErroreCifratura =
  | 'WEB_CRYPTO_NON_DISPONIBILE'
  | 'CHIAVE_NON_DISPONIBILE'
  | 'PASSPHRASE_NON_VALIDA'
  | 'RECOVERY_KEY_NON_VALIDA'
  | 'DECIFRATURA_FALLITA'
  | 'PAYLOAD_NON_VALIDO'

export interface ParametriErroreCifratura {
  codice: CodiceErroreCifratura
  messaggio: string
  cause?: unknown
}

export interface OpzioniErroreMessaggio {
  messaggio?: string
  cause?: unknown
}

interface ParametriDerivazioneKek {
  passphrase: string
  salt: Uint8Array<ArrayBuffer>
  iterazioni: number
}

interface ParametriWrapPassphrase {
  dekTemporanea: CryptoKey
  passphrase: string
  iterazioni: number
}

interface RisultatoWrapPassphrase {
  copiaUtente: CopiaChiaveWrapped
  kek: CryptoKey
  iv: Uint8Array<ArrayBuffer>
  dekWrappedRaw: ArrayBuffer
}

interface ParametriUnwrapDek {
  wrapped: BufferSource
  kek: CryptoKey
  iv: Uint8Array<ArrayBuffer>
  extractable: boolean
  messaggioErrore: string
}

export class ErroreCifraturaClient extends Error {
  readonly codice: CodiceErroreCifratura

  constructor(parametri: ParametriErroreCifratura) {
    super(parametri.messaggio, { cause: parametri.cause })
    this.name = 'ErroreCifraturaClient'
    this.codice = parametri.codice
  }
}

export class ChiaveDiarioNonDisponibileError extends ErroreCifraturaClient {
  constructor(opzioni: OpzioniErroreMessaggio = {}) {
    super({
      codice: 'CHIAVE_NON_DISPONIBILE',
      messaggio:
        opzioni.messaggio ??
        'Chiave crittografica del diario non sbloccata in memoria. Sbloccare il diario con passphrase o Recovery Key.',
      cause: opzioni.cause,
    })
    this.name = 'ChiaveDiarioNonDisponibileError'
  }
}

export class ErroreDecifraturaError extends ErroreCifraturaClient {
  constructor(opzioni: OpzioniErroreMessaggio = {}) {
    super({
      codice: 'DECIFRATURA_FALLITA',
      messaggio:
        opzioni.messaggio ??
        'Impossibile decifrare il contenuto: chiave errata o payload manomesso.',
      cause: opzioni.cause,
    })
    this.name = 'ErroreDecifraturaError'
  }
}

// --- Utility di codifica binaria / Base64 ---

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...chunk)
  }
  return btoa(binary)
}

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  try {
    const binary = atob(base64)
    const buffer = new ArrayBuffer(binary.length)
    const bytes = new Uint8Array(buffer)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    return bytes
  } catch (err) {
    throw new ErroreCifraturaClient({
      codice: 'PAYLOAD_NON_VALIDO',
      messaggio: 'Codifica Base64 non valida.',
      cause: err,
    })
  }
}

function getSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new ErroreCifraturaClient({
      codice: 'WEB_CRYPTO_NON_DISPONIBILE',
      messaggio:
        'Web Crypto API non disponibile in questo contesto (richiesto HTTPS o localhost).',
    })
  }
  return globalThis.crypto.subtle
}

function generaByteCasuali(lunghezza: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(lunghezza)
  const bytes = new Uint8Array(buffer)
  globalThis.crypto.getRandomValues(bytes)
  return bytes
}

function formattaRecoveryKey(rawBytes: Uint8Array): string {
  const hex = Array.from(rawBytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('')
  // 64 caratteri hex raggruppati in 8 blocchi da 8 separati da '-'
  return hex.match(/.{1,8}/g)?.join('-') ?? hex
}

function parseRecoveryKey(input: { recoveryKeyFormattata: string }): Uint8Array<ArrayBuffer> {
  const pulita = input.recoveryKeyFormattata.replace(/[\s-]/g, '').toUpperCase()
  if (!/^[0-9A-F]{64}$/.test(pulita)) {
    throw new ErroreCifraturaClient({
      codice: 'RECOVERY_KEY_NON_VALIDA',
      messaggio: 'Formato della Recovery Key non valido (attesi 256 bit esadecimali).',
    })
  }
  const buffer = new ArrayBuffer(RECOVERY_KEY_BYTES)
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < RECOVERY_KEY_BYTES; i++) {
    bytes[i] = Number.parseInt(pulita.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

function validaPassphraseNuova(passphrase: string): void {
  if (!passphrase || passphrase.length < 8) {
    throw new ErroreCifraturaClient({
      codice: 'PASSPHRASE_NON_VALIDA',
      messaggio: 'La passphrase del diario deve contenere almeno 8 caratteri.',
    })
  }
}

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

/**
 * Classe di controllo client-side allineata a CD_02_01 (GestoreCifraturaClient).
 * Mantiene la DEK_Diario esclusivamente in RAM come CryptoKey con extractable = false.
 */
export class GestoreCifraturaClient {
  private dekDiario: CryptoKey | null = null

  /**
   * Indica se la DEK_Diario è attualmente sbloccata in RAM.
   */
  isSbloccato(): boolean {
    return this.dekDiario !== null
  }

  /**
   * Azzera immediatamente la chiave dalla RAM (logout, timeout inattività, Panic Button).
   */
  blocca(): void {
    this.dekDiario = null
  }

  /**
   * Inizializza un nuovo Diario generando una DEK_Diario AES-256-GCM e producendo
   * le due copie wrapped (passphrase utente + Recovery Key 256 bit).
   * La chiave mantenuta in RAM viene re-importata con extractable = false.
   */
  async inizializzaChiaveDiario(
    opzioni: OpzioniInizializzazioneChiave
  ): Promise<RisultatoInizializzazioneChiave> {
    const iterazioni = opzioni.iterazioni ?? PBKDF2_MIN_ITERATIONS
    validaPassphraseNuova(opzioni.passphrase)
    if (iterazioni < PBKDF2_MIN_ITERATIONS) {
      throw new ErroreCifraturaClient({
        codice: 'PASSPHRASE_NON_VALIDA',
        messaggio: `Il numero di iterazioni PBKDF2 deve essere almeno ${PBKDF2_MIN_ITERATIONS}.`,
      })
    }

    const subtle = getSubtleCrypto()
    const dekTemporanea = await subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    )

    const wrapPassphrase = await this.wrappaDekConPassphrase({
      dekTemporanea,
      passphrase: opzioni.passphrase,
      iterazioni,
    })
    const wrapRecovery = await this.wrappaDekConRecovery(dekTemporanea)

    this.dekDiario = await this.unwrapDek({
      wrapped: wrapPassphrase.dekWrappedRaw,
      kek: wrapPassphrase.kek,
      iv: wrapPassphrase.iv,
      extractable: false,
      messaggioErrore: 'Errore nella re-importazione della chiave in memoria.',
    })

    const now = new Date().toISOString()
    const bundle: BundleChiaveDiario = {
      versione: 1,
      versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
      copiaUtente: wrapPassphrase.copiaUtente,
      copiaRecovery: wrapRecovery.copiaRecovery,
      creatoIl: now,
      aggiornatoIl: now,
    }

    return { bundle, recoveryKeyFormattata: wrapRecovery.recoveryKeyFormattata }
  }

  /**
   * Sblocca la DEK_Diario in RAM (extractable = false) tramite passphrase utente.
   */
  async sbloccaConPassphrase(credenziali: CredenzialiSbloccoPassphrase): Promise<void> {
    if (!credenziali.passphrase) {
      throw new ErroreCifraturaClient({
        codice: 'PASSPHRASE_NON_VALIDA',
        messaggio: 'Passphrase non fornita.',
      })
    }

    const { dek_wrapped, iv, salt, iterazioni } = credenziali.bundle.copiaUtente
    const kek = await this.derivaKekDaPassphrase({
      passphrase: credenziali.passphrase,
      salt: base64ToBytes(salt),
      iterazioni,
    })

    this.dekDiario = await this.unwrapDek({
      wrapped: base64ToBytes(dek_wrapped),
      kek,
      iv: base64ToBytes(iv),
      extractable: false,
      messaggioErrore: 'Passphrase errata o bundle della chiave corrotto.',
    })
  }

  /**
   * Sblocca la DEK_Diario in RAM tramite Recovery Key (256 bit) e, opzionalmente,
   * consente di re-wrappare la DEK con una nuova passphrase (recupero completo).
   * Allineato a gestisciRecoveryKey() in CD_02_01 e ADR-002 §4.2.
   */
  async gestisciRecoveryKey(richiesta: RichiestaRecoveryKey): Promise<BundleChiaveDiario> {
    const kekRecovery = await this.importaKekRecovery({
      recoveryKeyFormattata: richiesta.recoveryKeyFormattata,
    })
    const ivRecovery = base64ToBytes(richiesta.bundle.copiaRecovery.iv)
    const wrappedRecovery = base64ToBytes(richiesta.bundle.copiaRecovery.dek_wrapped)

    if (!richiesta.nuovaPassphrase) {
      this.dekDiario = await this.unwrapDek({
        wrapped: wrappedRecovery,
        kek: kekRecovery,
        iv: ivRecovery,
        extractable: false,
        messaggioErrore: 'Recovery Key errata o bundle della chiave corrotto.',
      })
      return richiesta.bundle
    }

    validaPassphraseNuova(richiesta.nuovaPassphrase)

    const dekTemporanea = await this.unwrapDek({
      wrapped: wrappedRecovery,
      kek: kekRecovery,
      iv: ivRecovery,
      extractable: true,
      messaggioErrore: 'Recovery Key errata o bundle della chiave corrotto.',
    })

    const iterazioni = Math.max(richiesta.bundle.copiaUtente.iterazioni, PBKDF2_MIN_ITERATIONS)
    const nuovoWrap = await this.wrappaDekConPassphrase({
      dekTemporanea,
      passphrase: richiesta.nuovaPassphrase,
      iterazioni,
    })

    this.dekDiario = await this.unwrapDek({
      wrapped: nuovoWrap.dekWrappedRaw,
      kek: nuovoWrap.kek,
      iv: nuovoWrap.iv,
      extractable: false,
      messaggioErrore: 'Errore durante la rotazione della chiave del diario.',
    })

    return {
      ...richiesta.bundle,
      copiaUtente: nuovoWrap.copiaUtente,
      aggiornatoIl: new Date().toISOString(),
    }
  }

  /**
   * Cifra una stringa (testo o JSON serializzato) con AES-256-GCM usando la DEK_Diario in RAM
   * e un IV casuale a 96 bit distinto per ogni invocazione.
   */
  async cifraLocaleAES(dati: string): Promise<PayloadCifratoAES> {
    const dek = this.ottieniDekRichiesta()
    const subtle = getSubtleCrypto()
    const iv = generaByteCasuali(AES_GCM_IV_BYTES)
    const plaintext = textEncoder.encode(dati)

    const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv }, dek, plaintext)

    return {
      payload_cifrato: bytesToBase64(new Uint8Array(ciphertext)),
      iv: bytesToBase64(iv),
      versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
    }
  }

  /**
   * Decifra localmente in memoria un payload AES-256-GCM cifrato con la DEK_Diario.
   * Qualsiasi manomissione del ciphertext o dell'IV fa fallire il tag di autenticazione GCM.
   */
  async decifraLocaleAES(payload: PayloadCifratoAES): Promise<string> {
    if (payload.versione_algoritmo !== VERSIONE_ALGORITMO_DIARIO) {
      throw new ErroreCifraturaClient({
        codice: 'PAYLOAD_NON_VALIDO',
        messaggio: `Versione algoritmo non supportata: ${payload.versione_algoritmo}`,
      })
    }

    const dek = this.ottieniDekRichiesta()
    const subtle = getSubtleCrypto()
    const iv = base64ToBytes(payload.iv)
    const ciphertext = base64ToBytes(payload.payload_cifrato)

    if (iv.byteLength !== AES_GCM_IV_BYTES) {
      throw new ErroreCifraturaClient({
        codice: 'PAYLOAD_NON_VALIDO',
        messaggio: 'Lunghezza IV non valida (attesi 96 bit).',
      })
    }

    try {
      const plaintext = await subtle.decrypt({ name: 'AES-GCM', iv }, dek, ciphertext)
      return textDecoder.decode(plaintext)
    } catch (err) {
      throw new ErroreDecifraturaError({
        messaggio: 'Decifratura locale fallita: chiave non corrispondente o dati manomessi.',
        cause: err,
      })
    }
  }

  /**
   * Decifra sul client un payload E2EE (es. NotaCDF visibile all'utente) usando la copia
   * utente della DEK_Pratica: la DEK_Pratica viene unwrappata con la DEK_Diario in RAM
   * (`extractable = false`) e usata solo per la decifratura, mai esportata né persistita.
   */
  async decifraE2EEUtente(richiesta: RichiestaDecifraturaE2EEUtente): Promise<string> {
    const dekDiario = this.ottieniDekRichiesta()
    const subtle = getSubtleCrypto()
    const ivDek = base64ToBytes(richiesta.iv_dek_utente)
    const iv = base64ToBytes(richiesta.iv)

    if (ivDek.byteLength !== AES_GCM_IV_BYTES || iv.byteLength !== AES_GCM_IV_BYTES) {
      throw new ErroreCifraturaClient({
        codice: 'PAYLOAD_NON_VALIDO',
        messaggio: 'Lunghezza IV non valida (attesi 96 bit).',
      })
    }

    try {
      const dekPratica = await subtle.unwrapKey(
        'raw',
        base64ToBytes(richiesta.dek_cifrata_utente),
        dekDiario,
        { name: 'AES-GCM', iv: ivDek },
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
      )
      const plaintext = await subtle.decrypt(
        { name: 'AES-GCM', iv },
        dekPratica,
        base64ToBytes(richiesta.payload_cifrato)
      )
      return textDecoder.decode(plaintext)
    } catch (err) {
      throw new ErroreDecifraturaError({
        messaggio: 'Decifratura fallita: chiave non corrispondente o dati manomessi.',
        cause: err,
      })
    }
  }

  /**
   * Cifra un file binario (allegato multimediale) con AES-256-GCM e IV casuale a 96 bit.
   */
  async cifraAllegatoLocaleAES(datiBinari: ArrayBuffer): Promise<AllegatoCifratoAES> {
    const dek = this.ottieniDekRichiesta()
    const subtle = getSubtleCrypto()
    const iv = generaByteCasuali(AES_GCM_IV_BYTES)

    const contenuto_cifrato = await subtle.encrypt({ name: 'AES-GCM', iv }, dek, datiBinari)

    return {
      contenuto_cifrato,
      iv: bytesToBase64(iv),
      versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
    }
  }

  /**
   * Decifra localmente in memoria un allegato binario cifrato con AES-256-GCM.
   */
  async decifraAllegatoLocaleAES(allegato: AllegatoCifratoAES): Promise<ArrayBuffer> {
    if (allegato.versione_algoritmo !== VERSIONE_ALGORITMO_DIARIO) {
      throw new ErroreCifraturaClient({
        codice: 'PAYLOAD_NON_VALIDO',
        messaggio: `Versione algoritmo allegato non supportata: ${allegato.versione_algoritmo}`,
      })
    }

    const dek = this.ottieniDekRichiesta()
    const subtle = getSubtleCrypto()
    const iv = base64ToBytes(allegato.iv)

    if (iv.byteLength !== AES_GCM_IV_BYTES) {
      throw new ErroreCifraturaClient({
        codice: 'PAYLOAD_NON_VALIDO',
        messaggio: 'Lunghezza IV allegato non valida (attesi 96 bit).',
      })
    }

    try {
      return await subtle.decrypt({ name: 'AES-GCM', iv }, dek, allegato.contenuto_cifrato)
    } catch (err) {
      throw new ErroreDecifraturaError({
        messaggio: 'Decifratura allegato fallita: chiave non corrispondente o file manomesso.',
        cause: err,
      })
    }
  }

  /**
   * Envelope Encryption E2EE per l'invio definitivo della segnalazione al CDF (UC_03 passo 7-8).
   * Genera una DEK_Pratica effimera AES-256-GCM, cifra i dati e wrappa la DEK_Pratica con:
   * - la chiave pubblica RSA-OAEP (SHA-256) del CDF (`dek_cifrata_cdf`);
   * - opzionalmente la DEK_Diario dell'utente (`dek_cifrata_utente`) per lo storico personale.
   */
  async cifraE2EE(richiesta: RichiestaCifraturaE2EE): Promise<PayloadCifratoE2EE> {
    const esito = await this.cifraBufferE2EE({
      dati: textEncoder.encode(richiesta.dati),
      chiavePubblicaCDF: richiesta.chiavePubblicaCDF,
      keyVersionId: richiesta.keyVersionId,
      includiCopiaUtente: richiesta.includiCopiaUtente,
    })

    return {
      payload_cifrato: bytesToBase64(new Uint8Array(esito.contenuto_cifrato)),
      iv: esito.iv,
      versione_algoritmo: esito.versione_algoritmo,
      dek_cifrata_cdf: esito.dek_cifrata_cdf,
      dek_cifrata_utente: esito.dek_cifrata_utente,
      iv_dek_utente: esito.iv_dek_utente,
      key_version_id: esito.key_version_id,
    }
  }

  /**
   * Envelope Encryption E2EE per singoli allegati binari della segnalazione (FT_04 / UC_03).
   */
  async cifraAllegatoE2EE(richiesta: RichiestaCifraturaAllegatoE2EE): Promise<AllegatoCifratoE2EE> {
    return this.cifraBufferE2EE({
      dati: richiesta.datiBinari,
      chiavePubblicaCDF: richiesta.chiavePubblicaCDF,
      keyVersionId: richiesta.keyVersionId,
      includiCopiaUtente: richiesta.includiCopiaUtente,
    })
  }

  private async cifraBufferE2EE(richiesta: {
    dati: BufferSource
    chiavePubblicaCDF: CryptoKey
    keyVersionId: string
    includiCopiaUtente?: boolean
  }): Promise<AllegatoCifratoE2EE> {
    const subtle = getSubtleCrypto()
    const includiCopiaUtente = richiesta.includiCopiaUtente ?? true

    const dekPratica = await subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    )

    const iv = generaByteCasuali(AES_GCM_IV_BYTES)
    const contenuto_cifrato = await subtle.encrypt({ name: 'AES-GCM', iv }, dekPratica, richiesta.dati)

    const dekWrappedCdf = await subtle.wrapKey('raw', dekPratica, richiesta.chiavePubblicaCDF, {
      name: 'RSA-OAEP',
    })

    let dek_cifrata_utente: string | null = null
    let iv_dek_utente: string | null = null

    if (includiCopiaUtente && this.dekDiario) {
      const ivUtente = generaByteCasuali(AES_GCM_IV_BYTES)
      const dekWrappedUtente = await subtle.wrapKey('raw', dekPratica, this.dekDiario, {
        name: 'AES-GCM',
        iv: ivUtente,
      })
      dek_cifrata_utente = bytesToBase64(new Uint8Array(dekWrappedUtente))
      iv_dek_utente = bytesToBase64(ivUtente)
    }

    return {
      contenuto_cifrato,
      iv: bytesToBase64(iv),
      versione_algoritmo: VERSIONE_ALGORITMO_E2EE,
      dek_cifrata_cdf: bytesToBase64(new Uint8Array(dekWrappedCdf)),
      dek_cifrata_utente,
      iv_dek_utente,
      key_version_id: richiesta.keyVersionId,
    }
  }

  /**
   * Importa una chiave pubblica RSA-OAEP (SHA-256) in formato SPKI Base64/PEM
   * utilizzabile con cifraE2EE().
   */
  async importaChiavePubblicaCDF(spkiBase64OPem: string): Promise<CryptoKey> {
    const subtle = getSubtleCrypto()
    const pulita = spkiBase64OPem
      .replace(/-----BEGIN PUBLIC KEY-----/g, '')
      .replace(/-----END PUBLIC KEY-----/g, '')
      .replace(/\s+/g, '')

    return subtle.importKey(
      'spki',
      base64ToBytes(pulita),
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['wrapKey']
    )
  }

  private ottieniDekRichiesta(): CryptoKey {
    if (!this.dekDiario) {
      throw new ChiaveDiarioNonDisponibileError()
    }
    return this.dekDiario
  }

  private async wrappaDekConPassphrase(
    parametri: ParametriWrapPassphrase
  ): Promise<RisultatoWrapPassphrase> {
    const subtle = getSubtleCrypto()
    const salt = generaByteCasuali(PBKDF2_SALT_BYTES)
    const kek = await this.derivaKekDaPassphrase({
      passphrase: parametri.passphrase,
      salt,
      iterazioni: parametri.iterazioni,
    })
    const iv = generaByteCasuali(AES_GCM_IV_BYTES)
    const dekWrappedRaw = await subtle.wrapKey('raw', parametri.dekTemporanea, kek, {
      name: 'AES-GCM',
      iv,
    })

    return {
      copiaUtente: {
        dek_wrapped: bytesToBase64(new Uint8Array(dekWrappedRaw)),
        iv: bytesToBase64(iv),
        salt: bytesToBase64(salt),
        iterazioni: parametri.iterazioni,
      },
      kek,
      iv,
      dekWrappedRaw,
    }
  }

  private async wrappaDekConRecovery(dekTemporanea: CryptoKey): Promise<{
    copiaRecovery: BundleChiaveDiario['copiaRecovery']
    recoveryKeyFormattata: string
  }> {
    const subtle = getSubtleCrypto()
    const recoveryRawBytes = generaByteCasuali(RECOVERY_KEY_BYTES)
    const kekRecovery = await subtle.importKey(
      'raw',
      recoveryRawBytes,
      { name: 'AES-GCM', length: 256 },
      false,
      ['wrapKey', 'unwrapKey']
    )
    const ivRecovery = generaByteCasuali(AES_GCM_IV_BYTES)
    const dekWrappedRecovery = await subtle.wrapKey('raw', dekTemporanea, kekRecovery, {
      name: 'AES-GCM',
      iv: ivRecovery,
    })

    const recoveryKeyFormattata = formattaRecoveryKey(recoveryRawBytes)
    // Azzera il buffer della recovery key grezza in memoria appena formattata
    recoveryRawBytes.fill(0)

    return {
      copiaRecovery: {
        dek_wrapped: bytesToBase64(new Uint8Array(dekWrappedRecovery)),
        iv: bytesToBase64(ivRecovery),
      },
      recoveryKeyFormattata,
    }
  }

  private async importaKekRecovery(input: {
    recoveryKeyFormattata: string
  }): Promise<CryptoKey> {
    const subtle = getSubtleCrypto()
    const recoveryBytes = parseRecoveryKey(input)
    const kekRecovery = await subtle.importKey(
      'raw',
      recoveryBytes,
      { name: 'AES-GCM', length: 256 },
      false,
      ['wrapKey', 'unwrapKey']
    )
    recoveryBytes.fill(0)
    return kekRecovery
  }

  private async unwrapDek(parametri: ParametriUnwrapDek): Promise<CryptoKey> {
    const subtle = getSubtleCrypto()
    const usages: KeyUsage[] = parametri.extractable
      ? ['encrypt', 'decrypt']
      : ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']

    try {
      return await subtle.unwrapKey(
        'raw',
        parametri.wrapped,
        parametri.kek,
        { name: 'AES-GCM', iv: parametri.iv },
        { name: 'AES-GCM', length: 256 },
        parametri.extractable,
        usages
      )
    } catch (err) {
      this.dekDiario = null
      throw new ErroreDecifraturaError({
        messaggio: parametri.messaggioErrore,
        cause: err,
      })
    }
  }

  private async derivaKekDaPassphrase(
    parametri: ParametriDerivazioneKek
  ): Promise<CryptoKey> {
    const subtle = getSubtleCrypto()
    const baseKey = await subtle.importKey(
      'raw',
      textEncoder.encode(parametri.passphrase),
      'PBKDF2',
      false,
      ['deriveKey']
    )

    return subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: parametri.salt,
        iterations: parametri.iterazioni,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['wrapKey', 'unwrapKey']
    )
  }
}

export const gestoreCifraturaClient = new GestoreCifraturaClient()
