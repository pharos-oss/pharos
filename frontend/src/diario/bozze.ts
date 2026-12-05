import { cifra, codifica, decifra, decodifica } from './cripto'
import type { ProviderChiaveDiario } from './providerChiave'
import type { BustaCifrata, IdEvento } from './tipi'

/** Dati di una bozza di segnalazione (RF_GU_04). */
export interface DatiBozza {
  tipologia: string
  descrizione: string
  idEventi: IdEvento[]
}

export interface Bozza extends DatiBozza {
  id: string
  dataUltimoSalvataggio: string
}

/** Come viene conservata: solo `id` e data restano in chiaro (UC_03: bozze inaccessibili al CDF). */
export interface BozzaCifrata {
  id: string
  dataUltimoSalvataggio: string
  busta: BustaCifrata
}

/** TODO (task #87, #90): implementazione reale su Dexie/IndexedDB. */
export interface RepositorioBozze {
  salva(bozza: BozzaCifrata): Promise<void>
  elenca(): Promise<BozzaCifrata[]>
  elimina(id: string): Promise<void>
}

export class RepositorioBozzeInMemoria implements RepositorioBozze {
  #bozze = new Map<string, BozzaCifrata>()

  salva(bozza: BozzaCifrata): Promise<void> {
    this.#bozze.set(bozza.id, structuredClone(bozza))
    return Promise.resolve()
  }

  elenca(): Promise<BozzaCifrata[]> {
    return Promise.resolve([...this.#bozze.values()].map((bozza) => structuredClone(bozza)))
  }

  elimina(id: string): Promise<void> {
    this.#bozze.delete(id)
    return Promise.resolve()
  }
}

export interface DipendenzeGestoreBozze {
  provider: ProviderChiaveDiario
  repository: RepositorioBozze
  generaId?: () => string
  adesso?: () => Date
}

/** Le bozze di segnalazione seguono la stessa cifratura del Diario. */
export class GestoreBozze {
  readonly #provider: ProviderChiaveDiario
  readonly #repository: RepositorioBozze
  readonly #generaId: () => string
  readonly #adesso: () => Date

  constructor(dipendenze: DipendenzeGestoreBozze) {
    this.#provider = dipendenze.provider
    this.#repository = dipendenze.repository
    this.#generaId = dipendenze.generaId ?? (() => crypto.randomUUID())
    this.#adesso = dipendenze.adesso ?? (() => new Date())
  }

  /** Salva (o aggiorna, se `id` è dato) una bozza cifrata e restituisce il suo id. */
  async salvaBozza(dati: DatiBozza, id: string = this.#generaId()): Promise<string> {
    const chiave = await this.#provider.ottieniChiave()
    const busta = await cifra(chiave, codifica(JSON.stringify(dati)), `bozza:${id}`)
    await this.#repository.salva({ id, dataUltimoSalvataggio: this.#adesso().toISOString(), busta })
    return id
  }

  async ottieniBozze(): Promise<Bozza[]> {
    const chiave = await this.#provider.ottieniChiave()
    const cifrate = await this.#repository.elenca()
    return Promise.all(
      cifrate.map(async (cifrata) => {
        const dati = JSON.parse(
          decodifica(await decifra(chiave, cifrata.busta, `bozza:${cifrata.id}`)),
        ) as DatiBozza
        return { id: cifrata.id, dataUltimoSalvataggio: cifrata.dataUltimoSalvataggio, ...dati }
      }),
    )
  }

  /** Dopo l'invio della segnalazione la bozza viene eliminata (UC_03, SC_U_06). */
  eliminaBozza(id: string): Promise<void> {
    return this.#repository.elimina(id)
  }
}
