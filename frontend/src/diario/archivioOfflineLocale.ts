import type { RepositorioDiario } from './repository'
import type { CodaSincronizzazione, OperazioneSincronizzazione } from './sincronizzazione'
import type { EventoCifrato, IdEvento } from './tipi'

/**
 * SDD, CD_02_01: `ArchivioOfflineLocale` (Service, PWA Utente).
 * Contiene solo record già cifrati + coda di sincronizzazione (ADR-002: IndexedDB/Dexie,
 * `sync_queue` FIFO, Last-Write-Wins). La persistenza reale (Dexie) è delle task #87/#90:
 * qui si dipende dall'interfaccia `RepositorioDiario`.
 */
export class ArchivioOfflineLocale {
  readonly #repository: RepositorioDiario
  readonly #coda: CodaSincronizzazione | undefined

  constructor(repository: RepositorioDiario, coda?: CodaSincronizzazione) {
    this.#repository = repository
    this.#coda = coda
  }

  /** SDD: salvaEventoLocale(). */
  salvaEventoLocale(evento: EventoCifrato): Promise<void> {
    return this.#repository.salva(evento)
  }

  ottieniEventoLocale(id: IdEvento): Promise<EventoCifrato | undefined> {
    return this.#repository.ottieni(id)
  }

  elencaEventiLocali(): Promise<EventoCifrato[]> {
    return this.#repository.elenca()
  }

  eliminaEventoLocale(id: IdEvento): Promise<void> {
    return this.#repository.elimina(id)
  }

  /** SDD: accodaSincronizzazione(). Tenta subito l'invio se il dispositivo è online. */
  async accodaSincronizzazione(operazione: OperazioneSincronizzazione): Promise<void> {
    await this.#coda?.accoda(operazione)
  }

  /** SDD: sincronizzaConServer(). `true` se la coda risulta vuota. */
  async sincronizzaConServer(): Promise<boolean> {
    if (!this.#coda) return true
    await this.#coda.svuota()
    return this.#coda.inAttesa === 0
  }
}
