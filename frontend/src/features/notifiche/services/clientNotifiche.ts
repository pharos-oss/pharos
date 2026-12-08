// Ricezione notifiche lato client (RF_GU_07): sottoscrizione Realtime + elenco + segna come letta.
// Il trasporto è iniettato: in produzione lo implementa supabase-js (Realtime), nei test un finto.
export interface NotificaClient {
  id: string
  tipo:
    | 'PRESA_IN_CARICO'
    | 'AGGIORNAMENTO'
    | 'INTEGRAZIONI_RICHIESTE'
    | 'CHIUSURA'
    | 'NUOVA_SEGNALAZIONE'
    | 'INTEGRAZIONI_RICEVUTE'
    | 'ITER_INTERROTTO'
  /** Riferimento opaco alla pratica (assente negli avvisi broadcast al CDF). */
  idPratica: string | null
  messaggioGenerico: string
  dataInvio: string
  letta: boolean
}

export interface TrasportoNotifiche {
  /** Ritorna la funzione per annullare la sottoscrizione. */
  sottoscrivi(onNuova: (n: NotificaClient) => void, onRiconnesso?: () => void): () => void
  elenca(): Promise<NotificaClient[]>
  segnaLetta(id: string): Promise<void>
}

export class ClientNotifiche {
  #notifiche: NotificaClient[] = []
  #ascoltatori = new Set<() => void>()
  #annulla: (() => void) | null = null

  readonly #trasporto: TrasportoNotifiche

  constructor(trasporto: TrasportoNotifiche) {
    this.#trasporto = trasporto
  }

  async avvia(): Promise<void> {
    this.ferma() // un secondo avvia() non deve lasciare aperto il canale precedente
    this.#notifiche = []
    // Prima la sottoscrizione, poi l'elenco: una notifica inserita nell'intervallo non va persa.
    this.#annulla = this.#trasporto.sottoscrivi(
      (n) => {
        if (!this.#notifiche.some((x) => x.id === n.id)) this.#notifiche = [n, ...this.#notifiche]
        this.#notifica()
      },
      () => { void this.#ricarica() }, // dopo una riconnessione del canale si riallinea con il database
    )
    await this.#ricarica()
  }

  async #ricarica(): Promise<void> {
    const storico = await this.#trasporto.elenca()
    const arrivate = this.#notifiche.filter((n) => !storico.some((x) => x.id === n.id))
    this.#notifiche = [...arrivate, ...storico]
    this.#notifica()
  }

  ferma(): void {
    this.#annulla?.()
    this.#annulla = null
  }

  get elenco(): readonly NotificaClient[] { return this.#notifiche }
  get nonLette(): number { return this.#notifiche.filter((n) => !n.letta).length }

  async segnaLetta(id: string): Promise<void> {
    await this.#trasporto.segnaLetta(id)
    this.#notifiche = this.#notifiche.map((n) => (n.id === id ? { ...n, letta: true } : n))
    this.#notifica()
  }

  alCambiamento(fn: () => void): () => void {
    this.#ascoltatori.add(fn)
    return () => this.#ascoltatori.delete(fn)
  }

  #notifica() { this.#ascoltatori.forEach((fn) => fn()) }
}
// Il trasporto reale (Supabase Realtime) è in trasportoSupabase.ts.
// Web Push per la PWA: fuori dall'ambito della issue #94.
