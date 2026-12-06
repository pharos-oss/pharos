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

export interface CopiaChiaveWrapped {
  dek_wrapped: string // Base64
  iv: string // Base64 (12 byte)
  salt: string // Base64 (16 byte)
  iterazioni: number
}

export interface BundleChiaveDiario {
  versione: 1
  versione_algoritmo: typeof VERSIONE_ALGORITMO_DIARIO
  copiaPassphrase: CopiaChiaveWrapped
  copiaRecovery: {
    dek_wrapped: string // Base64
    iv: string // Base64 (12 byte)
  }
  creatoIl: string // ISO-8601 UTC
  aggiornatoIl: string // ISO-8601 UTC
}

export interface RisultatoInizializzazioneChiave {
  bundle: BundleChiaveDiario
  /** Recovery Key a 256 bit in formato leggibile (Base32 / esadecimale a blocchi) da mostrare una sola volta all'utente. */
  recoveryKeyFormattata: string
}

export class ErroreCifraturaClient extends Error {
  readonly codice:
    | 'WEB_CRYPTO_NON_DISPONIBILE'
    | 'CHIAVE_NON_DISPONIBILE'
    | 'PASSPHRASE_NON_VALIDA'
    | 'RECOVERY_KEY_NON_VALIDA'
    | 'DECIFRATURA_FALLITA'
    | 'PAYLOAD_NON_VALIDO'

  constructor(
    codice: ErroreCifraturaClient['codice'],
    messaggio: string,
    cause?: unknown
  ) {
    super(messaggio, { cause })
    this.name = 'ErroreCifraturaClient'
    this.codice = codice
  }
}

export class ChiaveDiarioNonDisponibileError extends ErroreCifraturaClient {
  constructor(
    messaggio = 'Chiave crittografica del diario non sbloccata in memoria. Sbloccare il diario con passphrase o Recovery Key.'
  ) {
    super('CHIAVE_NON_DISPONIBILE', messaggio)
    this.name = 'ChiaveDiarioNonDisponibileError'
  }
}

export class ErroreDecifraturaError extends ErroreCifraturaClient {
  constructor(
    messaggio = 'Impossibile decifrare il contenuto: chiave errata o payload manomesso.',
    cause?: unknown
  ) {
    super('DECIFRATURA_FALLITA', messaggio, cause)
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
    throw new ErroreCifraturaClient('PAYLOAD_NON_VALIDO', 'Codifica Base64 non valida.', err)
  }
}

function getSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new ErroreCifraturaClient(
      'WEB_CRYPTO_NON_DISPONIBILE',
      'Web Crypto API non disponibile in questo contesto (richiesto HTTPS o localhost).'
    )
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

function parseRecoveryKey(recoveryKeyFormattata: string): Uint8Array<ArrayBuffer> {
  const pulita = recoveryKeyFormattata.replace(/[\s-]/g, '').toUpperCase()
  if (!/^[0-9A-F]{64}$/.test(pulita)) {
    throw new ErroreCifraturaClient(
      'RECOVERY_KEY_NON_VALIDA',
      'Formato della Recovery Key non valido (attesi 256 bit esadecimali).'
    )
  }
  const buffer = new ArrayBuffer(RECOVERY_KEY_BYTES)
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < RECOVERY_KEY_BYTES; i++) {
    bytes[i] = parseInt(pulita.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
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
   * le due copie wrapped (passphrase + Recovery Key 256 bit).
   * La chiave mantenuta in RAM viene re-importata con extractable = false.
   */
  async inizializzaChiaveDiario(
    passphrase: string,
    iterazioni: number = PBKDF2_MIN_ITERATIONS
  ): Promise<RisultatoInizializzazioneChiave> {
    if (!passphrase || passphrase.length < 8) {
      throw new ErroreCifraturaClient(
        'PASSPHRASE_NON_VALIDA',
        'La passphrase del diario deve contenere almeno 8 caratteri.'
      )
    }
    if (iterazioni < PBKDF2_MIN_ITERATIONS) {
      throw new ErroreCifraturaClient(
        'PASSPHRASE_NON_VALIDA',
        `Il numero di iterazioni PBKDF2 deve essere almeno ${PBKDF2_MIN_ITERATIONS}.`
      )
    }

    const subtle = getSubtleCrypto()

    // Genera DEK temporaneamente estraibile solo per eseguire il wrapping iniziale
    const dekTemporanea = await subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    )

    const saltPassphrase = generaByteCasuali(PBKDF2_SALT_BYTES)
    const kekPassphrase = await this.derivaKekDaPassphrase(passphrase, saltPassphrase, iterazioni)
    const ivPassphrase = generaByteCasuali(AES_GCM_IV_BYTES)
    const dekWrappedPassphrase = await subtle.wrapKey('raw', dekTemporanea, kekPassphrase, {
      name: 'AES-GCM',
      iv: ivPassphrase,
    })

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

    // Re-importa la DEK in RAM come non estraibile (extractable: false)
    this.dekDiario = await subtle.unwrapKey(
      'raw',
      dekWrappedPassphrase,
      kekPassphrase,
      { name: 'AES-GCM', iv: ivPassphrase },
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
    )

    const recoveryKeyFormattata = formattaRecoveryKey(recoveryRawBytes)
    // Azzera il buffer della recovery key grezza in memoria appena formattata
    recoveryRawBytes.fill(0)

    const now = new Date().toISOString()
    const bundle: BundleChiaveDiario = {
      versione: 1,
      versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
      copiaPassphrase: {
        dek_wrapped: bytesToBase64(new Uint8Array(dekWrappedPassphrase)),
        iv: bytesToBase64(ivPassphrase),
        salt: bytesToBase64(saltPassphrase),
        iterazioni,
      },
      copiaRecovery: {
        dek_wrapped: bytesToBase64(new Uint8Array(dekWrappedRecovery)),
        iv: bytesToBase64(ivRecovery),
      },
      creatoIl: now,
      aggiornatoIl: now,
    }

    return { bundle, recoveryKeyFormattata }
  }

  /**
   * Sblocca la DEK_Diario in RAM (extractable = false) tramite passphrase utente.
   */
  async sbloccaConPassphrase(passphrase: string, bundle: BundleChiaveDiario): Promise<void> {
    if (!passphrase) {
      throw new ErroreCifraturaClient('PASSPHRASE_NON_VALIDA', 'Passphrase non fornita.')
    }

    const subtle = getSubtleCrypto()
    const { dek_wrapped, iv, salt, iterazioni } = bundle.copiaPassphrase
    const kek = await this.derivaKekDaPassphrase(passphrase, base64ToBytes(salt), iterazioni)

    try {
      this.dekDiario = await subtle.unwrapKey(
        'raw',
        base64ToBytes(dek_wrapped),
        kek,
        { name: 'AES-GCM', iv: base64ToBytes(iv) },
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
      )
    } catch (err) {
      this.dekDiario = null
      throw new ErroreDecifraturaError(
        'Passphrase errata o bundle della chiave corrotto.',
        err
      )
    }
  }

  /**
   * Sblocca la DEK_Diario in RAM tramite Recovery Key (256 bit) e, opzionalmente,
   * consente di re-wrappare la DEK con una nuova passphrase (recupero completo).
   * Allineato a gestisciRecoveryKey() in CD_02_01 e ADR-002 §4.2.
   */
  async gestisciRecoveryKey(
    recoveryKeyFormattata: string,
    bundle: BundleChiaveDiario,
    nuovaPassphrase?: string
  ): Promise<BundleChiaveDiario> {
    const subtle = getSubtleCrypto()
    const recoveryBytes = parseRecoveryKey(recoveryKeyFormattata)

    const kekRecovery = await subtle.importKey(
      'raw',
      recoveryBytes,
      { name: 'AES-GCM', length: 256 },
      false,
      ['wrapKey', 'unwrapKey']
    )
    recoveryBytes.fill(0)

    const ivRecovery = base64ToBytes(bundle.copiaRecovery.iv)
    const wrappedRecovery = base64ToBytes(bundle.copiaRecovery.dek_wrapped)

    if (!nuovaPassphrase) {
      try {
        this.dekDiario = await subtle.unwrapKey(
          'raw',
          wrappedRecovery,
          kekRecovery,
          { name: 'AES-GCM', iv: ivRecovery },
          { name: 'AES-GCM', length: 256 },
          false,
          ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
        )
        return bundle
      } catch (err) {
        this.dekDiario = null
        throw new ErroreDecifraturaError(
          'Recovery Key errata o bundle della chiave corrotto.',
          err
        )
      }
    }

    if (nuovaPassphrase.length < 8) {
      throw new ErroreCifraturaClient(
        'PASSPHRASE_NON_VALIDA',
        'La nuova passphrase deve contenere almeno 8 caratteri.'
      )
    }

    // Unwrap temporaneamente estraibile per re-wrappare con la nuova passphrase
    let dekTemporanea: CryptoKey
    try {
      dekTemporanea = await subtle.unwrapKey(
        'raw',
        wrappedRecovery,
        kekRecovery,
        { name: 'AES-GCM', iv: ivRecovery },
        { name: 'AES-GCM', length: 256 },
        true,
        ['encrypt', 'decrypt']
      )
    } catch (err) {
      this.dekDiario = null
      throw new ErroreDecifraturaError(
        'Recovery Key errata o bundle della chiave corrotto.',
        err
      )
    }

    const nuovoSalt = generaByteCasuali(PBKDF2_SALT_BYTES)
    const iterazioni = Math.max(bundle.copiaPassphrase.iterazioni, PBKDF2_MIN_ITERATIONS)
    const nuovaKek = await this.derivaKekDaPassphrase(nuovaPassphrase, nuovoSalt, iterazioni)
    const nuovoIv = generaByteCasuali(AES_GCM_IV_BYTES)
    const nuovaDekWrapped = await subtle.wrapKey('raw', dekTemporanea, nuovaKek, {
      name: 'AES-GCM',
      iv: nuovoIv,
    })

    // Mantiene in RAM esclusivamente la copia non estraibile
    this.dekDiario = await subtle.unwrapKey(
      'raw',
      nuovaDekWrapped,
      nuovaKek,
      { name: 'AES-GCM', iv: nuovoIv },
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
    )

    return {
      ...bundle,
      copiaPassphrase: {
        dek_wrapped: bytesToBase64(new Uint8Array(nuovaDekWrapped)),
        iv: bytesToBase64(nuovoIv),
        salt: bytesToBase64(nuovoSalt),
        iterazioni,
      },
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
      throw new ErroreCifraturaClient(
        'PAYLOAD_NON_VALIDO',
        `Versione algoritmo non supportata: ${payload.versione_algoritmo}`
      )
    }

    const dek = this.ottieniDekRichiesta()
    const subtle = getSubtleCrypto()
    const iv = base64ToBytes(payload.iv)
    const ciphertext = base64ToBytes(payload.payload_cifrato)

    if (iv.byteLength !== AES_GCM_IV_BYTES) {
      throw new ErroreCifraturaClient(
        'PAYLOAD_NON_VALIDO',
        'Lunghezza IV non valida (attesi 96 bit).'
      )
    }

    try {
      const plaintext = await subtle.decrypt({ name: 'AES-GCM', iv }, dek, ciphertext)
      return textDecoder.decode(plaintext)
    } catch (err) {
      throw new ErroreDecifraturaError(
        'Decifratura locale fallita: chiave non corrispondente o dati manomessi.',
        err
      )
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
      throw new ErroreCifraturaClient(
        'PAYLOAD_NON_VALIDO',
        `Versione algoritmo allegato non supportata: ${allegato.versione_algoritmo}`
      )
    }

    const dek = this.ottieniDekRichiesta()
    const subtle = getSubtleCrypto()
    const iv = base64ToBytes(allegato.iv)

    if (iv.byteLength !== AES_GCM_IV_BYTES) {
      throw new ErroreCifraturaClient(
        'PAYLOAD_NON_VALIDO',
        'Lunghezza IV allegato non valida (attesi 96 bit).'
      )
    }

    try {
      return await subtle.decrypt({ name: 'AES-GCM', iv }, dek, allegato.contenuto_cifrato)
    } catch (err) {
      throw new ErroreDecifraturaError(
        'Decifratura allegato fallita: chiave non corrispondente o file manomesso.',
        err
      )
    }
  }

  /**
   * Envelope Encryption E2EE per l'invio definitivo della segnalazione al CDF (UC_03 passo 7-8).
   * Genera una DEK_Pratica effimera AES-256-GCM, cifra i dati e wrappa la DEK_Pratica con:
   * - la chiave pubblica RSA-OAEP (SHA-256) del CDF (`dek_cifrata_cdf`);
   * - opzionalmente la DEK_Diario dell'utente (`dek_cifrata_utente`) per lo storico personale.
   */
  async cifraE2EE(
    dati: string,
    chiavePubblicaCDF: CryptoKey,
    keyVersionId: string,
    includiCopiaUtente = true
  ): Promise<PayloadCifratoE2EE> {
    const subtle = getSubtleCrypto()

    const dekPratica = await subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    )

    const iv = generaByteCasuali(AES_GCM_IV_BYTES)
    const ciphertext = await subtle.encrypt(
      { name: 'AES-GCM', iv },
      dekPratica,
      textEncoder.encode(dati)
    )

    const dekWrappedCdf = await subtle.wrapKey('raw', dekPratica, chiavePubblicaCDF, {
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
      payload_cifrato: bytesToBase64(new Uint8Array(ciphertext)),
      iv: bytesToBase64(iv),
      versione_algoritmo: VERSIONE_ALGORITMO_E2EE,
      dek_cifrata_cdf: bytesToBase64(new Uint8Array(dekWrappedCdf)),
      dek_cifrata_utente,
      iv_dek_utente,
      key_version_id: keyVersionId,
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

  private async derivaKekDaPassphrase(
    passphrase: string,
    salt: Uint8Array<ArrayBuffer>,
    iterazioni: number
  ): Promise<CryptoKey> {
    const subtle = getSubtleCrypto()
    const baseKey = await subtle.importKey(
      'raw',
      textEncoder.encode(passphrase),
      'PBKDF2',
      false,
      ['deriveKey']
    )

    return subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt,
        iterations: iterazioni,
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
