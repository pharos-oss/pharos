import { cifra, codifica, decifra, decodifica } from './cripto'
import type { ProviderChiaveDiario } from './providerChiave'
import type { ProviderChiaveCustodita } from './providerChiaveCustodita'
import type { BustaCifrata } from './tipi'

/**
 * SDD, CD_02_01: `GestoreCifraturaClient` (Control, PWA Utente).
 * Cifra e decifra localmente con AES-256-GCM; la chiave non lascia mai il client.
 * Le firme differiscono dall'SDD solo per i tipi: `Byte[]` → `Uint8Array`, e `contesto`
 * (AAD) che lega la busta al record di appartenenza.
 */
export class GestoreCifraturaClient {
  readonly #provider: ProviderChiaveDiario

  constructor(provider: ProviderChiaveDiario) {
    this.#provider = provider
  }

  /** SDD: cifraLocaleAES(). Lancia `ErroreChiaveNonDisponibile` se manca la chiave: nessun fallback in chiaro. */
  async cifraLocaleAES(dati: string | Uint8Array, contesto: string): Promise<BustaCifrata> {
    const chiave = await this.#provider.ottieniChiave()
    return cifra(chiave, typeof dati === 'string' ? codifica(dati) : dati, contesto)
  }

  /** SDD: decifraLocaleAES(), versione binaria (allegati). Il chiaro resta solo in memoria. */
  async decifraLocaleAESBinario(busta: BustaCifrata, contesto: string): Promise<Uint8Array> {
    const chiave = await this.#provider.ottieniChiave()
    return decifra(chiave, busta, contesto)
  }

  /** SDD: decifraLocaleAES(), versione testuale. */
  async decifraLocaleAES(busta: BustaCifrata, contesto: string): Promise<string> {
    return decodifica(await this.decifraLocaleAESBinario(busta, contesto))
  }

  /**
   * SDD: gestisciRecoveryKey(). Emette una nuova Recovery Key (la precedente smette di funzionare).
   * Differisce dall'SDD (`(): void`): serve la passphrase per riavvolgere la chiave e la nuova
   * Recovery Key va restituita per essere mostrata all'utente. Da riportare nel Class Diagram.
   */
  async gestisciRecoveryKey(passphrase: string): Promise<string> {
    if (!('rigeneraRecoveryKey' in this.#provider) || typeof this.#provider.rigeneraRecoveryKey !== 'function') {
      throw new Error('Il provider della chiave non supporta la Recovery Key.')
    }
    return (this.#provider as ProviderChiaveCustodita).rigeneraRecoveryKey(passphrase)
  }
}
