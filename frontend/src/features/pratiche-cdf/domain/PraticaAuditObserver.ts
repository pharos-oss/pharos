import type { StatoPraticaCodice } from '../types/pratica';

/**
 * Evento composto ESCLUSIVAMENTE da metadati operativi,
 * senza mai includere contenuti sensibili in chiaro (DPD_Pharos §2.3).
 */
export interface EventoOperativoPratica {
  idPratica?: string;
  codicePratica?: string;
  azione: 'CONSULTAZIONE_ELENCO' | 'CONSULTAZIONE_PRATICA' | 'PRESA_IN_CARICO' | 'CHIUSURA_PRATICA';
  statoCorrente?: StatoPraticaCodice;
  auditIdServer?: number;
  timestampIso: string;
  esito: 'SUCCESSO' | 'ERRORE';
}

export interface PraticaObserver {
  aggiorna(evento: EventoOperativoPratica): void | Promise<void>;
}

export class SubjectOperazioniPratica {
  private readonly osservatori = new Set<PraticaObserver>();

  public registraOsservatore(osservatore: PraticaObserver): void {
    this.osservatori.add(osservatore);
  }

  public rimuoviOsservatore(osservatore: PraticaObserver): void {
    this.osservatori.delete(osservatore);
  }

  protected async notificaOsservatori(evento: EventoOperativoPratica): Promise<void> {
    for (const osservatore of this.osservatori) {
      await osservatore.aggiorna(evento);
    }
  }
}
