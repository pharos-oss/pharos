import Dexie, { type EntityTable } from 'dexie'
import type { ChiaveCustodita } from './custodiaChiave'

/**
 * Dove si conserva la chiave del Diario *già avvolta* (mai la DEK in chiaro).
 * Database Dexie separato (`pharos-chiavi`) da quello dei dati del Diario (#87/#90):
 * così le due parti non si contendono lo schema e le versioni di Dexie.
 */
export interface ArchivioChiave {
  carica(): Promise<ChiaveCustodita | undefined>
  salva(custodia: ChiaveCustodita): Promise<void>
  elimina(): Promise<void>
}

export class ArchivioChiaveInMemoria implements ArchivioChiave {
  #custodia: ChiaveCustodita | undefined

  carica(): Promise<ChiaveCustodita | undefined> {
    return Promise.resolve(this.#custodia ? structuredClone(this.#custodia) : undefined)
  }

  salva(custodia: ChiaveCustodita): Promise<void> {
    this.#custodia = structuredClone(custodia)
    return Promise.resolve()
  }

  elimina(): Promise<void> {
    this.#custodia = undefined
    return Promise.resolve()
  }
}

interface RecordCustodia {
  /** Una sola custodia per dispositivo. */
  id: 'diario'
  custodia: ChiaveCustodita
}

export class ArchivioChiaveDexie implements ArchivioChiave {
  readonly #db: Dexie & { custodia: EntityTable<RecordCustodia, 'id'> }

  constructor(nomeDatabase = 'pharos-chiavi') {
    const db = new Dexie(nomeDatabase) as Dexie & { custodia: EntityTable<RecordCustodia, 'id'> }
    db.version(1).stores({ custodia: 'id' })
    this.#db = db
  }

  async carica(): Promise<ChiaveCustodita | undefined> {
    return (await this.#db.custodia.get('diario'))?.custodia
  }

  async salva(custodia: ChiaveCustodita): Promise<void> {
    await this.#db.custodia.put({ id: 'diario', custodia })
  }

  async elimina(): Promise<void> {
    await this.#db.custodia.delete('diario')
  }
}
