// Gestione Notifiche (#94, RF_GU_07). SDD CD_02_03: `inviaNotificaStato(idDestinatario, tipo, idPratica, idTransizione): EsitoInvio`.
// Logica pura, senza dipendenze da Deno/Supabase: canali, rubrica e registro errori sono iniettati.
// Regole di emissione: RF_GU_07, STD_01, UC_CDF_02. Privacy: ADR-002 (notifiche «cieche»).

export type StatoPratica =
  | 'INVIATA'
  | 'PRESA_IN_CARICO'
  | 'IN_LAVORAZIONE'
  | 'IN_ATTESA_INTEGRAZIONI'
  | 'CHIUSA'
  | 'ARCHIVIATA'

export type TipoNotifica =
  // verso l'utente
  | 'PRESA_IN_CARICO'
  | 'AGGIORNAMENTO'
  | 'INTEGRAZIONI_RICHIESTE'
  | 'CHIUSURA'
  // verso il CDF
  | 'NUOVA_SEGNALAZIONE'
  | 'INTEGRAZIONI_RICEVUTE'
  | 'ITER_INTERROTTO'

export type Destinatario = 'UTENTE' | 'CDF'
export type Canale = 'IN_APP' | 'EMAIL'
export type MotivoErrore = 'INDIRIZZO_NON_VALIDO' | 'SERVIZIO_NON_DISPONIBILE' | 'ERRORE_SALVATAGGIO'

export interface Notifica {
  id: string
  idDestinatario: string
  tipo: TipoNotifica
  /** Riferimento opaco alla pratica (solo nell'in-app, visibile dopo il login). */
  idPratica: string
  /** Testo generico: MAI contenuto della segnalazione, della nota o delle integrazioni (E2EE). */
  messaggioGenerico: string
  dataInvio: string
  letta: boolean
}

export type NuovaNotifica = Omit<Notifica, 'id'> & { chiaveDeduplica: string }

export interface RepositoryNotifiche {
  /** `nuova: false` se esisteva già una notifica con la stessa chiave (evento duplicato). */
  salva(n: NuovaNotifica): Promise<{ notifica: Notifica; nuova: boolean }>
}

/** Dati di contatto, letti dalla Persistenza Dati (RF_GU_07). `null` se non disponibile. */
export interface Contatti {
  emailDi(idDestinatario: string): Promise<string | null>
  /** Opt-in: l'e-mail è facoltativa e parte solo se l'utente l'ha attivata (SDD, Test Plan, ADR-002). */
  emailAttiva(idDestinatario: string): Promise<boolean>
}

/** Servizio di Notifiche esterno (e-mail). */
export interface CanaleEmail {
  invia(a: string, oggetto: string, testo: string): Promise<void>
}

/** Registro degli errori di consegna. Non deve contenere indirizzi né testi: solo canale, tipo e motivo. */
export interface RegistroErrori {
  registra(errore: { canale: Canale; tipo: TipoNotifica; motivo: MotivoErrore }): Promise<void>
}

/** Un cambio di stato della pratica. `idTransizione` identifica quella transizione (serve a evitare i duplicati). */
export interface Transizione {
  idTransizione: string
  idPratica: string
  idUtente: string
  idCdf: string
  /** `null` alla creazione della segnalazione. */
  da: StatoPratica | null
  a: StatoPratica
  /** Solo per `ARCHIVIATA`: rinuncia dell'utente (interrompiIter) oppure scadenza dei 30 giorni. */
  motivo?: 'RINUNCIA' | 'TIMEOUT'
}

export interface Previsione {
  destinatario: Destinatario
  tipo: TipoNotifica
}

/**
 * Avvisi fissi: dipendono solo dallo stato di arrivo. Gli altri casi hanno una regola a parte (sotto).
 * `INVIATA` non c'è: l'avviso «nuova segnalazione» al CDF lo scrive già `rpc_invia_segnalazione`.
 */
const AVVISO_PER_STATO: Partial<Record<StatoPratica, Previsione>> = {
  PRESA_IN_CARICO: { destinatario: 'UTENTE', tipo: 'PRESA_IN_CARICO' },
  IN_ATTESA_INTEGRAZIONI: { destinatario: 'UTENTE', tipo: 'INTEGRAZIONI_RICHIESTE' },
  CHIUSA: { destinatario: 'UTENTE', tipo: 'CHIUSURA' },
}

/** Da «In attesa di integrazioni» l'utente ha appena inviato le integrazioni: avvisa il CDF, non l'utente. */
function avvisiInLavorazione(t: Transizione): Previsione[] {
  return t.da === 'IN_ATTESA_INTEGRAZIONI'
    ? [{ destinatario: 'CDF', tipo: 'INTEGRAZIONI_RICEVUTE' }]
    : [{ destinatario: 'UTENTE', tipo: 'AGGIORNAMENTO' }]
}

/** Solo la rinuncia dell'utente avvisa il CDF; la scadenza dei 30 giorni non avvisa nessuno. */
function avvisiArchiviata(t: Transizione): Previsione[] {
  return t.motivo === 'RINUNCIA' ? [{ destinatario: 'CDF', tipo: 'ITER_INTERROTTO' }] : []
}

/**
 * Chi va avvisato e di cosa, a ogni transizione (STD_01).
 * Archiviazione: seguiamo STD_01 e i test frame TF_NOT, che non prevedono `notificaUtente()` in
 * `Archiviata`. L'issue #94 la elenca invece tra gli eventi per l'utente: discrepanza segnalata
 * ai PM nella PR #119; se cambia la decisione si modifica solo `avvisiArchiviata`.
 */
export function notificheDaInviare(t: Transizione): Previsione[] {
  if (t.a === 'IN_LAVORAZIONE') return avvisiInLavorazione(t)
  if (t.a === 'ARCHIVIATA') return avvisiArchiviata(t)
  const avviso = AVVISO_PER_STATO[t.a]
  return avviso ? [avviso] : []
}

/** In-app: generico, con il riferimento alla pratica come dato separato. */
const MESSAGGI_IN_APP: Record<TipoNotifica, string> = {
  PRESA_IN_CARICO: 'La tua segnalazione è stata presa in carico.',
  AGGIORNAMENTO: 'Lo stato della tua segnalazione è stato aggiornato.',
  INTEGRAZIONI_RICHIESTE: 'Per la tua segnalazione sono richieste integrazioni.',
  CHIUSURA: 'La tua segnalazione è stata chiusa.',
  NUOVA_SEGNALAZIONE: 'È arrivata una nuova segnalazione.',
  INTEGRAZIONI_RICEVUTE: 'Sono arrivate integrazioni per una pratica.',
  ITER_INTERROTTO: "L'utente ha interrotto l'iter di una pratica.",
}

/**
 * E-mail: totalmente neutra. Niente nome del servizio, niente riferimento alla pratica, niente tipo
 * di evento: la casella può essere letta da altri (ADR-002, test E2E sulle notifiche «non cieche»).
 * NB: l'issue #94 parla di «riferimento alla pratica» nelle notifiche; per l'e-mail prevale l'ADR.
 */
export const OGGETTO_EMAIL = 'Hai un nuovo messaggio'
export const TESTO_EMAIL = "Ci sono novità per te. Accedi all'applicazione per leggerle."

const EMAIL_VALIDA = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type EsitoCanale = 'OK' | 'ERRORE' | 'SALTATA' | 'DUPLICATA'
export interface EsitoInvio {
  idDestinatario: string
  tipo: TipoNotifica
  inApp: EsitoCanale
  email: EsitoCanale
}

export interface DipendenzeGestore {
  repo: RepositoryNotifiche
  contatti: Contatti
  email: CanaleEmail
  registro: RegistroErrori
  adesso?: () => Date
}

export class GestoreNotifiche {
  readonly #d: DipendenzeGestore

  constructor(dipendenze: DipendenzeGestore) {
    this.#d = dipendenze
  }

  /**
   * Da chiamare a ogni cambio di stato. NON lancia mai: un guasto di consegna non deve interrompere
   * l'iter della pratica; viene registrato e l'esito è restituito al chiamante.
   */
  async notificaTransizione(t: Transizione): Promise<EsitoInvio[]> {
    const esiti: EsitoInvio[] = []
    for (const p of notificheDaInviare(t)) {
      const idDestinatario = p.destinatario === 'UTENTE' ? t.idUtente : t.idCdf
      esiti.push(await this.inviaNotificaStato(idDestinatario, p.tipo, t.idPratica, t.idTransizione))
    }
    return esiti
  }

  /** SDD `inviaNotificaStato()`. Il testo lo sceglie il sistema: nessun chiamante può inserire dati sensibili. */
  async inviaNotificaStato(
    idDestinatario: string,
    tipo: TipoNotifica,
    idPratica: string,
    idTransizione: string,
  ): Promise<EsitoInvio> {
    const esito: EsitoInvio = { idDestinatario, tipo, inApp: 'ERRORE', email: 'SALTATA' }

    // 1) In-app. Il canale e-mail è indipendente: se questo cade, l'avviso arriva comunque via e-mail.
    try {
      const { nuova } = await this.#d.repo.salva({
        idDestinatario,
        tipo,
        idPratica,
        messaggioGenerico: MESSAGGI_IN_APP[tipo],
        dataInvio: (this.#d.adesso ?? (() => new Date()))().toISOString(),
        letta: false,
        chiaveDeduplica: `${idTransizione}:${idDestinatario}:${tipo}`,
      })
      esito.inApp = nuova ? 'OK' : 'DUPLICATA'
    } catch {
      await this.#registra('IN_APP', tipo, 'ERRORE_SALVATAGGIO')
    }
    // Evento già gestito: niente seconda e-mail.
    if (esito.inApp === 'DUPLICATA') return esito

    // 2) E-mail: solo su opt-in (di default resta la sola notifica in-app) e se c'è un indirizzo valido.
    try {
      if (!(await this.#d.contatti.emailAttiva(idDestinatario))) return esito
      const indirizzo = await this.#d.contatti.emailDi(idDestinatario)
      if (!indirizzo || !EMAIL_VALIDA.test(indirizzo)) {
        await this.#registra('EMAIL', tipo, 'INDIRIZZO_NON_VALIDO')
      } else {
        await this.#d.email.invia(indirizzo, OGGETTO_EMAIL, TESTO_EMAIL)
        esito.email = 'OK'
      }
    } catch {
      esito.email = 'ERRORE'
      await this.#registra('EMAIL', tipo, 'SERVIZIO_NON_DISPONIBILE')
    }
    return esito
  }

  async #registra(canale: Canale, tipo: TipoNotifica, motivo: MotivoErrore): Promise<void> {
    try {
      await this.#d.registro.registra({ canale, tipo, motivo })
    } catch {
      // Anche il registro può essere giù: non deve mai interrompere l'iter.
    }
  }
}

// ---------- Implementazioni in memoria, per sviluppo e test ----------

export class RepositoryNotificheInMemoria implements RepositoryNotifiche {
  readonly salvate: Notifica[] = []
  readonly #chiavi = new Set<string>()
  #contatore = 0

  salva(n: NuovaNotifica): Promise<{ notifica: Notifica; nuova: boolean }> {
    const { chiaveDeduplica, ...resto } = n
    if (this.#chiavi.has(chiaveDeduplica)) {
      return Promise.resolve({ notifica: { ...resto, id: 'esistente' }, nuova: false })
    }
    this.#chiavi.add(chiaveDeduplica)
    const notifica = { ...resto, id: `n${++this.#contatore}` }
    this.salvate.push(notifica)
    return Promise.resolve({ notifica, nuova: true })
  }
}

export class RegistroErroriInMemoria implements RegistroErrori {
  readonly errori: { canale: Canale; tipo: TipoNotifica; motivo: MotivoErrore }[] = []
  registra(errore: { canale: Canale; tipo: TipoNotifica; motivo: MotivoErrore }): Promise<void> {
    this.errori.push(errore)
    return Promise.resolve()
  }
}
