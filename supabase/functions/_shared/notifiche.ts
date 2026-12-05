// Gestore Notifiche (SDD CD_02_03: `inviaNotificaStato(idDestinatario, tipo, messaggioGenerico): Notifica`).
// Logica pura e senza dipendenze da Deno/Supabase: il repository è iniettato, così si testa senza database.
// Regola di emissione: RF_GU_07 + STD_01 (ogni cambio di stato notifica l'utente).

export type StatoPratica =
  | 'INVIATA'
  | 'PRESA_IN_CARICO'
  | 'IN_LAVORAZIONE'
  | 'IN_ATTESA_INTEGRAZIONI'
  | 'CHIUSA'
  | 'ARCHIVIATA'

export type TipoNotifica = 'PRESA_IN_CARICO' | 'AGGIORNAMENTO' | 'INTEGRAZIONI_RICHIESTE' | 'CHIUSURA'

export interface Notifica {
  id: string
  idDestinatario: string
  tipo: TipoNotifica
  /** Testo generico: MAI contenuto della segnalazione, della nota o delle integrazioni (E2EE). */
  messaggioGenerico: string
  creataIl: string
  letta: boolean
}

export interface RepositoryNotifiche {
  salva(notifica: Omit<Notifica, 'id'>): Promise<Notifica>
}

export class ErroreNotifica extends Error {
  constructor(messaggio: string, readonly causa?: unknown) {
    super(messaggio)
    this.name = 'ErroreNotifica'
  }
}

/**
 * Stato → tipo di notifica (STD_01 / RF_GU_07).
 * DA CONFERMARE con i PM: ARCHIVIATA (l'issue #94 la elenca, STD_01 e i test frame TF_NOT no).
 * INVIATA non genera notifica all'utente: scatta `notificaCDF()`, destinatario diverso.
 */
const TIPO_PER_STATO: Partial<Record<StatoPratica, TipoNotifica>> = {
  PRESA_IN_CARICO: 'PRESA_IN_CARICO',
  IN_LAVORAZIONE: 'AGGIORNAMENTO',
  IN_ATTESA_INTEGRAZIONI: 'INTEGRAZIONI_RICHIESTE',
  CHIUSA: 'CHIUSURA',
}

const MESSAGGI_GENERICI: Record<TipoNotifica, string> = {
  PRESA_IN_CARICO: 'La tua segnalazione è stata presa in carico.',
  AGGIORNAMENTO: 'Lo stato della tua segnalazione è stato aggiornato.',
  INTEGRAZIONI_RICHIESTE: 'Per la tua segnalazione sono richieste integrazioni.',
  CHIUSURA: 'La tua segnalazione è stata chiusa.',
}

export function tipoNotificaPerStato(stato: StatoPratica): TipoNotifica | null {
  return TIPO_PER_STATO[stato] ?? null
}

export class GestoreNotifiche {
  constructor(
    private readonly repo: RepositoryNotifiche,
    private readonly adesso: () => Date = () => new Date(),
  ) {}

  /** Crea la notifica generica per il destinatario. Il testo è sempre scelto dal sistema, mai passato dal chiamante. */
  async inviaNotificaStato(idDestinatario: string, tipo: TipoNotifica): Promise<Notifica> {
    if (!idDestinatario) throw new ErroreNotifica('Destinatario mancante.')
    try {
      return await this.repo.salva({
        idDestinatario,
        tipo,
        messaggioGenerico: MESSAGGI_GENERICI[tipo],
        creataIl: this.adesso().toISOString(),
        letta: false,
      })
    } catch (causa) {
      throw new ErroreNotifica('Salvataggio della notifica non riuscito.', causa)
    }
  }

  /**
   * Da chiamare a ogni cambio di stato. Ritorna `null` se lo stato non notifica l'utente.
   * Un fallimento qui NON deve annullare il cambio di stato: il chiamante lo registra e prosegue (TF_NOT_09).
   */
  async notificaCambioStato(idUtente: string, nuovoStato: StatoPratica): Promise<Notifica | null> {
    const tipo = tipoNotificaPerStato(nuovoStato)
    return tipo ? this.inviaNotificaStato(idUtente, tipo) : null
  }
}

export class RepositoryNotificheInMemoria implements RepositoryNotifiche {
  readonly salvate: Notifica[] = []
  #contatore = 0
  salva(n: Omit<Notifica, 'id'>): Promise<Notifica> {
    const notifica = { ...n, id: `n${++this.#contatore}` }
    this.salvate.push(notifica)
    return Promise.resolve(notifica)
  }
}
