import {
  StatoFlussoInvio,
  type CodicePratica,
  type ErroreInvio,
  type IsoDateTimeString,
} from '../types/segnalazione';

export const EventoTransizioneInvio = {
  AVVIA_VALIDAZIONE: 'AVVIA_VALIDAZIONE',
  MOSTRA_RIEPILOGO: 'MOSTRA_RIEPILOGO',
  TORNA_A_MODIFICA: 'TORNA_A_MODIFICA',
  CONFERMA_E_CIFRA: 'CONFERMA_E_CIFRA',
  AVVIA_INVIO_BACKEND: 'AVVIA_INVIO_BACKEND',
  CONFERMA_INOLTRO: 'CONFERMA_INOLTRO',
  RIPRISTINA_SU_ERRORE: 'RIPRISTINA_SU_ERRORE',
  NUOVA_COMPILAZIONE: 'NUOVA_COMPILAZIONE',
} as const;

export type EventoTransizioneInvio =
  (typeof EventoTransizioneInvio)[keyof typeof EventoTransizioneInvio];

export interface VoceStoricoTransizioneLocale {
  readonly da: StatoFlussoInvio;
  readonly a: StatoFlussoInvio;
  readonly evento: EventoTransizioneInvio;
  readonly timestamp: IsoDateTimeString;
}

const MATRICE_TRANSIZIONI: Readonly<
  Record<
    StatoFlussoInvio,
    Partial<Record<EventoTransizioneInvio, StatoFlussoInvio>>
  >
> = {
  [StatoFlussoInvio.COMPOSIZIONE]: {
    [EventoTransizioneInvio.AVVIA_VALIDAZIONE]: StatoFlussoInvio.VALIDAZIONE,
    [EventoTransizioneInvio.NUOVA_COMPILAZIONE]: StatoFlussoInvio.COMPOSIZIONE,
  },
  [StatoFlussoInvio.VALIDAZIONE]: {
    [EventoTransizioneInvio.MOSTRA_RIEPILOGO]:
      StatoFlussoInvio.RIEPILOGO_INFORMATIVA,
    [EventoTransizioneInvio.RIPRISTINA_SU_ERRORE]:
      StatoFlussoInvio.COMPOSIZIONE,
  },
  [StatoFlussoInvio.RIEPILOGO_INFORMATIVA]: {
    [EventoTransizioneInvio.TORNA_A_MODIFICA]: StatoFlussoInvio.COMPOSIZIONE,
    [EventoTransizioneInvio.CONFERMA_E_CIFRA]:
      StatoFlussoInvio.CIFRATURA_E_UPLOAD,
  },
  [StatoFlussoInvio.CIFRATURA_E_UPLOAD]: {
    [EventoTransizioneInvio.AVVIA_INVIO_BACKEND]:
      StatoFlussoInvio.INVIO_BACKEND,
    [EventoTransizioneInvio.RIPRISTINA_SU_ERRORE]:
      StatoFlussoInvio.COMPOSIZIONE,
  },
  [StatoFlussoInvio.INVIO_BACKEND]: {
    [EventoTransizioneInvio.CONFERMA_INOLTRO]: StatoFlussoInvio.INVIATA,
    [EventoTransizioneInvio.RIPRISTINA_SU_ERRORE]:
      StatoFlussoInvio.COMPOSIZIONE,
  },
  [StatoFlussoInvio.INVIATA]: {
    [EventoTransizioneInvio.NUOVA_COMPILAZIONE]: StatoFlussoInvio.COMPOSIZIONE,
  },
};

/**
 * State machine client-side aderente a STD_01_Invio_Segnalazione (RF_GU_05).
 */
export class GestoreStatoSegnalazione {
  private statoCorrente: StatoFlussoInvio;
  private ultimoErrore: ErroreInvio | null;
  private codicePraticaAssegnato: CodicePratica | null;
  private readonly storico: VoceStoricoTransizioneLocale[];

  public constructor(
    statoIniziale: StatoFlussoInvio = StatoFlussoInvio.COMPOSIZIONE,
  ) {
    this.statoCorrente = statoIniziale;
    this.ultimoErrore = null;
    this.codicePraticaAssegnato = null;
    this.storico = [];
  }

  public get stato(): StatoFlussoInvio {
    return this.statoCorrente;
  }

  public get errore(): ErroreInvio | null {
    return this.ultimoErrore;
  }

  public get codicePratica(): CodicePratica | null {
    return this.codicePraticaAssegnato;
  }

  public get storicoTransizioni(): readonly VoceStoricoTransizioneLocale[] {
    return [...this.storico];
  }

  public get isInvioInCorso(): boolean {
    return (
      this.statoCorrente === StatoFlussoInvio.VALIDAZIONE ||
      this.statoCorrente === StatoFlussoInvio.CIFRATURA_E_UPLOAD ||
      this.statoCorrente === StatoFlussoInvio.INVIO_BACKEND
    );
  }

  public puoTransitare(evento: EventoTransizioneInvio): boolean {
    return MATRICE_TRANSIZIONI[this.statoCorrente][evento] !== undefined;
  }

  public transita(evento: EventoTransizioneInvio): StatoFlussoInvio {
    const statoSuccessivo = MATRICE_TRANSIZIONI[this.statoCorrente][evento];

    if (!statoSuccessivo) {
      throw new Error(
        `Transizione non consentita in STD_01_Invio_Segnalazione: evento "${evento}" dallo stato "${this.statoCorrente}".`,
      );
    }

    const precedente = this.statoCorrente;
    this.statoCorrente = statoSuccessivo;

    if (
      evento !== EventoTransizioneInvio.RIPRISTINA_SU_ERRORE &&
      statoSuccessivo !== StatoFlussoInvio.COMPOSIZIONE
    ) {
      this.ultimoErrore = null;
    }

    if (evento === EventoTransizioneInvio.NUOVA_COMPILAZIONE) {
      this.ultimoErrore = null;
      this.codicePraticaAssegnato = null;
    }

    this.storico.push({
      da: precedente,
      a: statoSuccessivo,
      evento,
      timestamp: new Date().toISOString(),
    });

    return this.statoCorrente;
  }

  /**
   * Gestisce un errore di validazione, cifratura, upload o rete riportando
   * lo statechart in COMPOSIZIONE senza azzerare i campi del modulo.
   */
  public fallisciERipristinaComposizione(errore: ErroreInvio): StatoFlussoInvio {
    this.ultimoErrore = errore;

    if (this.statoCorrente === StatoFlussoInvio.COMPOSIZIONE) {
      return this.statoCorrente;
    }

    return this.transita(EventoTransizioneInvio.RIPRISTINA_SU_ERRORE);
  }

  /**
   * Finalizza lo statechart nello stato terminale INVIATA registrando il CodicePratica.
   */
  public completaConSuccesso(codicePratica: CodicePratica): StatoFlussoInvio {
    this.codicePraticaAssegnato = codicePratica;
    this.ultimoErrore = null;
    return this.transita(EventoTransizioneInvio.CONFERMA_INOLTRO);
  }
}