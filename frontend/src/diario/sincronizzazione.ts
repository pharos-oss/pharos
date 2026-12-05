import type { EventoCifrato, IdEvento } from './tipi'

export type OperazioneSincronizzazione =
  | { tipo: 'salva'; evento: EventoCifrato }
  | { tipo: 'elimina'; id: IdEvento }

/**
 * Porta verso il server: riceve solo dati già cifrati (la copia sincronizzata resta
 * inaccessibile a Server Applicativo e CDF).
 *
 * TODO (task #87, #90): client reale verso Supabase/Persistenza Dati; serializzazione
 * delle buste (Uint8Array) in un formato trasportabile.
 */
export interface Sincronizzatore {
  invia(operazione: OperazioneSincronizzazione): Promise<void>
}

/**
 * Coda delle operazioni da sincronizzare (RNF_A_03: eventi registrati offline e
 * sincronizzati alla riconnessione). Un errore di rete lascia l'operazione in coda.
 */
export class CodaSincronizzazione {
  readonly #sincronizzatore: Sincronizzatore
  readonly #online: () => boolean
  readonly #coda: OperazioneSincronizzazione[] = []

  constructor(sincronizzatore: Sincronizzatore, online: () => boolean) {
    this.#sincronizzatore = sincronizzatore
    this.#online = online
  }

  get inAttesa(): number {
    return this.#coda.length
  }

  async accoda(operazione: OperazioneSincronizzazione): Promise<void> {
    this.#coda.push(operazione)
    await this.svuota()
  }

  /** Invia in ordine le operazioni in coda; si ferma al primo errore o se il dispositivo è offline. */
  async svuota(): Promise<void> {
    while (this.#online()) {
      const prossima = this.#coda[0]
      if (!prossima) return
      try {
        await this.#sincronizzatore.invia(prossima)
      } catch {
        return
      }
      this.#coda.shift()
    }
  }
}
