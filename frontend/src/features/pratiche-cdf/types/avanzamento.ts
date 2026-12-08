import type { StatoPraticaCodice } from './pratica';

export type StatoSelezionabileCodice = 'IN_LAVORAZIONE' | 'IN_ATTESA_INTEGRAZIONI';

export interface NotaDaInserire {
  testo: string;
  visibileUtente: boolean;
}

export interface RichiestaAvanzamento {
  nuovoStato?: StatoSelezionabileCodice | null;
  nota?: NotaDaInserire | null;
}

export interface RispostaAggiornamentoDTO {
  idPratica: string;
  codicePratica: string;
  statoPrecedente: StatoPraticaCodice;
  statoCorrente: StatoPraticaCodice;
  idTransizione: string | null;
  idNota: string | null;
  auditId: number;
  dataAggiornamento: string;
  /** `null` se l'operazione non prevede una notifica (nota riservata). */
  notificaInviata: boolean | null;
}

export interface EsitoAggiornamento {
  risposta: RispostaAggiornamentoDTO;
  /** Nota appena inserita, già in chiaro per la visualizzazione locale. */
  nota: { id: string; testo: string; visibileUtente: boolean; dataInserimento: string } | null;
}

export type CodiceErroreAvanzamento =
  | 'RICHIESTA_NON_VALIDA'
  | 'NOTA_NON_VALIDA'
  | 'DATI_CIFRATURA_MANCANTI'
  | 'PRATICA_SOLA_LETTURA'
  | 'PRATICA_NON_PRESA_IN_CARICO'
  | 'PRATICA_ASSEGNATA_AD_ALTRO_CDF'
  | 'TRANSIZIONE_NON_AMMESSA'
  | 'PRATICA_NON_TROVATA'
  | 'RUOLO_NON_AUTORIZZATO'
  | 'MFA_RICHIESTA'
  | 'TOKEN_MANCANTE'
  | 'SESSIONE_NON_VALIDA'
  | 'ERRORE_AUDIT_O_PERSISTENZA'
  | 'ERRORE_INTERNO';

/** Errori per cui lo stato reale della pratica è cambiato o va riletto dal server. */
export const CODICI_CONFLITTO_AVANZAMENTO: ReadonlySet<CodiceErroreAvanzamento> = new Set([
  'PRATICA_SOLA_LETTURA',
  'PRATICA_NON_PRESA_IN_CARICO',
  'PRATICA_ASSEGNATA_AD_ALTRO_CDF',
  'TRANSIZIONE_NON_AMMESSA',
]);

export class ErroreAvanzamentoIter extends Error {
  public readonly codice: CodiceErroreAvanzamento;
  public readonly status?: number;

  constructor(parametri: {
    codice: CodiceErroreAvanzamento;
    messaggio: string;
    status?: number;
    cause?: unknown;
  }) {
    super(parametri.messaggio, { cause: parametri.cause });
    this.name = 'ErroreAvanzamentoIter';
    this.codice = parametri.codice;
    this.status = parametri.status;
  }

  public get isConflitto(): boolean {
    return CODICI_CONFLITTO_AVANZAMENTO.has(this.codice);
  }
}
