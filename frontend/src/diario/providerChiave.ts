import { generaChiaveDiario } from './cripto'

/** La chiave del Diario non è disponibile (smarrita, non sbloccata, dispositivo nuovo senza Recovery Key). */
export class ErroreChiaveNonDisponibile extends Error {
  constructor(messaggio = 'Chiave del Diario non disponibile: impossibile cifrare o decifrare.') {
    super(messaggio)
    this.name = 'ErroreChiaveNonDisponibile'
  }
}

/**
 * Fornisce la chiave AES-256 del Diario.
 *
 * Implementazione reale: `ProviderChiaveCustodita` (DEK_Diario avvolta da passphrase PBKDF2 e Recovery Key, ADR-002).
 * `ProviderChiaveInMemoria` resta solo per i test.
 */
export interface ProviderChiaveDiario {
  /** Lancia `ErroreChiaveNonDisponibile` se la chiave non è utilizzabile: mai ripiegare sul testo in chiaro. */
  ottieniChiave(): Promise<CryptoKey>
}

/** Stub per sviluppo e test: la chiave vive solo in memoria e si perde alla chiusura. */
export class ProviderChiaveInMemoria implements ProviderChiaveDiario {
  #chiave: Promise<CryptoKey> | null = null

  ottieniChiave(): Promise<CryptoKey> {
    this.#chiave ??= generaChiaveDiario()
    return this.#chiave
  }
}
