import type { EventoCifrato, IdEvento } from './tipi'

/**
 * Porta di persistenza locale del Diario: riceve e restituisce solo dati già cifrati.
 *
 * TODO (task #87, #90): implementazione reale su Dexie.js/IndexedDB e sincronizzazione
 * cifrata verso il server.
 */
export interface RepositorioDiario {
  salva(evento: EventoCifrato): Promise<void>
  ottieni(id: IdEvento): Promise<EventoCifrato | undefined>
  elenca(): Promise<EventoCifrato[]>
  elimina(id: IdEvento): Promise<void>
}

/** Stub per sviluppo e test: conserva copie degli oggetti, come farebbe un database. */
export class RepositorioDiarioInMemoria implements RepositorioDiario {
  #eventi = new Map<IdEvento, EventoCifrato>()

  salva(evento: EventoCifrato): Promise<void> {
    this.#eventi.set(evento.id, structuredClone(evento))
    return Promise.resolve()
  }

  ottieni(id: IdEvento): Promise<EventoCifrato | undefined> {
    const evento = this.#eventi.get(id)
    return Promise.resolve(evento ? structuredClone(evento) : undefined)
  }

  elenca(): Promise<EventoCifrato[]> {
    return Promise.resolve([...this.#eventi.values()].map((evento) => structuredClone(evento)))
  }

  elimina(id: IdEvento): Promise<void> {
    this.#eventi.delete(id)
    return Promise.resolve()
  }
}
