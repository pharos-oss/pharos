import { allegatoARiga, eventoARiga, type RigaAllegato, type RigaEvento } from './serializzazione'
import type { OperazioneSincronizzazione, Sincronizzatore } from './sincronizzazione'

/** Accesso remoto minimo, iniettato: in produzione lo implementa `apiDiarioSupabase`, nei test un finto. */
export interface ApiDiarioRemota {
  /** Upsert: in caso di conflitto vince l'ultima scrittura (Last-Write-Wins, ADR-002). */
  salvaEvento(riga: RigaEvento, allegati: RigaAllegato[]): Promise<void>
  eliminaEvento(id: string): Promise<void>
  /** Carica il contenuto già cifrato nel bucket privato, con nome opaco `<idUtente>/<idAllegato>`. */
  caricaContenutoAllegato(idAllegato: string, contenutoCifrato: Uint8Array): Promise<void>
}

/**
 * Invia al server solo dati già cifrati (RF_GU_02: la copia sincronizzata resta inaccessibile a
 * Server Applicativo e CDF). Un errore di rete si propaga: `CodaSincronizzazione` lascia l'operazione in coda.
 */
export class SincronizzatoreSupabase implements Sincronizzatore {
  readonly #api: ApiDiarioRemota

  constructor(api: ApiDiarioRemota) {
    this.#api = api
  }

  async invia(operazione: OperazioneSincronizzazione): Promise<void> {
    if (operazione.tipo === 'elimina') {
      await this.#api.eliminaEvento(operazione.id)
      return
    }
    const { evento } = operazione
    // Prima i contenuti (grandi), poi le righe: se cade la rete in mezzo, la riga non punta a file mancanti.
    for (const allegato of evento.allegati) {
      await this.#api.caricaContenutoAllegato(allegato.id, allegato.contenutoCifrato.testoCifrato)
    }
    await this.#api.salvaEvento(
      eventoARiga(evento),
      evento.allegati.map((a) => allegatoARiga(evento.id, a)),
    )
  }
}
