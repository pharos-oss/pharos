import type { ArchivioChiave } from './archivioChiave'
import {
  cambiaPassphrase,
  creaCustodia,
  rigeneraRecoveryKey,
  ripristinaConRecoveryKey,
  sbloccaConPassphrase,
  sbloccaConRecoveryKey,
  type OpzioniCustodia,
} from './custodiaChiave'
import { ErroreChiaveNonDisponibile, type ProviderChiaveDiario } from './providerChiave'

/**
 * Provider reale della chiave del Diario. La chiave sbloccata vive solo in memoria
 * (non esportabile) e si perde alla chiusura della pagina: al riavvio serve la passphrase.
 * Finché è bloccato, `ottieniChiave()` lancia `ErroreChiaveNonDisponibile`: mai fallback in chiaro.
 */
export class ProviderChiaveCustodita implements ProviderChiaveDiario {
  readonly #archivio: ArchivioChiave
  readonly #opzioni: OpzioniCustodia
  #chiave: CryptoKey | null = null

  constructor(archivio: ArchivioChiave, opzioni: OpzioniCustodia = {}) {
    this.#archivio = archivio
    this.#opzioni = opzioni
  }

  get sbloccata(): boolean {
    return this.#chiave !== null
  }

  async esisteCustodia(): Promise<boolean> {
    return (await this.#archivio.carica()) !== undefined
  }

  ottieniChiave(): Promise<CryptoKey> {
    return this.#chiave ? Promise.resolve(this.#chiave) : Promise.reject(new ErroreChiaveNonDisponibile())
  }

  /** Primo avvio. Ritorna la Recovery Key, da mostrare una sola volta. Rifiuta di sovrascrivere una custodia esistente. */
  async inizializza(passphrase: string): Promise<string> {
    if (await this.esisteCustodia()) {
      throw new Error('Custodia già inizializzata su questo dispositivo.')
    }
    const { custodia, chiave, recoveryKey } = await creaCustodia(passphrase, this.#opzioni)
    await this.#archivio.salva(custodia)
    this.#chiave = chiave
    return recoveryKey
  }

  async sbloccaConPassphrase(passphrase: string): Promise<void> {
    this.#chiave = await sbloccaConPassphrase(await this.#carica(), passphrase, this.#opzioni)
  }

  /** Passphrase dimenticata: sblocca con la Recovery Key e imposta subito una nuova passphrase. */
  async ripristinaConRecoveryKey(recoveryKey: string, nuovaPassphrase: string): Promise<void> {
    const attuale = await this.#carica()
    const chiave = await sbloccaConRecoveryKey(attuale, recoveryKey)
    await this.#archivio.salva(
      await ripristinaConRecoveryKey(attuale, recoveryKey, nuovaPassphrase, this.#opzioni),
    )
    this.#chiave = chiave
  }

  async cambiaPassphrase(vecchia: string, nuova: string): Promise<void> {
    await this.#archivio.salva(await cambiaPassphrase(await this.#carica(), vecchia, nuova, this.#opzioni))
  }

  /** SDD `gestisciRecoveryKey()`: ne emette una nuova; la precedente non funziona più. */
  async rigeneraRecoveryKey(passphrase: string): Promise<string> {
    const { custodia, recoveryKey } = await rigeneraRecoveryKey(await this.#carica(), passphrase, this.#opzioni)
    await this.#archivio.salva(custodia)
    return recoveryKey
  }

  blocca(): void {
    this.#chiave = null
  }

  async #carica() {
    const custodia = await this.#archivio.carica()
    if (!custodia) throw new ErroreChiaveNonDisponibile('Nessuna chiave del Diario su questo dispositivo.')
    return custodia
  }
}
