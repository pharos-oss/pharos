import type { EsitoAuthCdf } from '../_shared/authGuard.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';

export const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const BASE64_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;
/** Una nota di 2000 caratteri cifrata e in base64 resta ben sotto questo limite. */
export const MAX_LUNGHEZZA_PAYLOAD_NOTA = 16_384;
/** IV AES-GCM a 96 bit codificato in base64. */
export const LUNGHEZZA_IV_BASE64 = 16;

export const ERRORE_RICHIESTA_INTEGRAZIONI_SENZA_NOTA =
  'Per richiedere integrazioni indica cosa serve all’utente con una nota visibile all’utente.';

export const STATI_SELEZIONABILI = ['IN_LAVORAZIONE', 'IN_ATTESA_INTEGRAZIONI'] as const;
export type StatoSelezionabile = (typeof STATI_SELEZIONABILI)[number];
export type StatoPraticaServer =
  | 'INVIATA'
  | 'PRESA_IN_CARICO'
  | 'IN_LAVORAZIONE'
  | 'IN_ATTESA_INTEGRAZIONI'
  | 'CHIUSA'
  | 'ARCHIVIATA';

export type CodiceConflittoAvanzamento =
  | 'PRATICA_SOLA_LETTURA'
  | 'PRATICA_NON_PRESA_IN_CARICO'
  | 'PRATICA_ASSEGNATA_AD_ALTRO_CDF'
  | 'TRANSIZIONE_NON_AMMESSA';

/** Testi identici a quelli della Gestione Notifiche (`_shared/notifiche.ts`, in-app generici). */
export const MESSAGGI_NOTIFICA = {
  AGGIORNAMENTO: 'Lo stato della tua segnalazione è stato aggiornato.',
  INTEGRAZIONI_RICHIESTE: 'Per la tua segnalazione sono richieste integrazioni.',
} as const;
export type TipoNotificaAvanzamento = keyof typeof MESSAGGI_NOTIFICA;

export interface NotaCifrataRichiesta {
  payloadCifrato: string;
  iv: string;
  visibileUtente: boolean;
}

export interface RichiestaAggiornamento {
  idPratica: string;
  nuovoStato: StatoSelezionabile | null;
  nota: NotaCifrataRichiesta | null;
}

export interface RisultatoRpcAggiornamentoSuccesso {
  esito: 'SUCCESSO';
  id_pratica: string;
  codice_pratica: string;
  owner_id: string;
  stato_precedente: StatoPraticaServer;
  stato_corrente: StatoPraticaServer;
  id_transizione: string | null;
  id_nota: string | null;
  nota_visibile_utente: boolean | null;
  audit_id: number;
  data_aggiornamento: string;
}

export interface RisultatoRpcAggiornamentoConflitto {
  esito: 'CONFLITTO';
  codice_conflitto: CodiceConflittoAvanzamento;
  audit_id: number;
  id_pratica: string;
  codice_pratica: string;
  stato_corrente: StatoPraticaServer;
}

export type RisultatoRpcAggiornamento =
  | RisultatoRpcAggiornamentoSuccesso
  | RisultatoRpcAggiornamentoConflitto;

export interface ErroreRpcPostgres {
  code?: string;
  message?: string;
}

export interface PayloadNotificaTransizione {
  idTransizione: string;
  idPratica: string;
  idUtente: string;
  idCdf: string;
  da: StatoPraticaServer;
  a: StatoPraticaServer;
}

export interface ParametriNotificaInApp {
  idUtente: string;
  idPratica: string;
  tipo: TipoNotificaAvanzamento;
  messaggioGenerico: string;
  chiaveDeduplica: string;
}

export interface RispostaAggiornamentoDto {
  idPratica: string;
  codicePratica: string;
  statoPrecedente: StatoPraticaServer;
  statoCorrente: StatoPraticaServer;
  idTransizione: string | null;
  idNota: string | null;
  auditId: number;
  dataAggiornamento: string;
  /** `null` se l'operazione non prevede una notifica (es. nota riservata). */
  notificaInviata: boolean | null;
}

export interface DipendenzeAggiornamento {
  autenticaCdf: (req: Request) => Promise<EsitoAuthCdf>;
  eseguiRpcAggiornamento: (
    cdfId: string,
    richiesta: RichiestaAggiornamento,
  ) => Promise<{ data: RisultatoRpcAggiornamento | null; error: ErroreRpcPostgres | null }>;
  inviaNotificaCieca: (payload: PayloadNotificaTransizione) => Promise<boolean>;
  salvaNotificaInApp: (parametri: ParametriNotificaInApp) => Promise<boolean>;
  registraLog: (status: number) => Promise<void>;
}

type EsitoValidazione =
  | { valido: true; richiesta: RichiestaAggiornamento }
  | { valido: false; errore: string };

function validaNota(valore: unknown): NotaCifrataRichiesta | string {
  if (typeof valore !== 'object' || valore === null || Array.isArray(valore)) {
    return 'Nota non valida.';
  }
  const nota = valore as Record<string, unknown>;
  if (
    typeof nota.payloadCifrato !== 'string' ||
    nota.payloadCifrato.length === 0 ||
    nota.payloadCifrato.length > MAX_LUNGHEZZA_PAYLOAD_NOTA ||
    !BASE64_REGEX.test(nota.payloadCifrato)
  ) {
    return 'Contenuto cifrato della nota non valido.';
  }
  if (
    typeof nota.iv !== 'string' ||
    nota.iv.length !== LUNGHEZZA_IV_BASE64 ||
    !BASE64_REGEX.test(nota.iv)
  ) {
    return 'IV della nota non valido.';
  }
  if (typeof nota.visibileUtente !== 'boolean') {
    return 'Visibilità della nota non valida.';
  }
  return {
    payloadCifrato: nota.payloadCifrato,
    iv: nota.iv,
    visibileUtente: nota.visibileUtente,
  };
}

export function validaRichiestaAggiornamento(body: unknown): EsitoValidazione {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { valido: false, errore: 'Corpo JSON della richiesta non valido.' };
  }
  const record = body as Record<string, unknown>;

  if (typeof record.idPratica !== 'string' || !UUID_V4_REGEX.test(record.idPratica.trim())) {
    return { valido: false, errore: 'Identificativo pratica non valido (atteso UUID v4).' };
  }

  let nuovoStato: StatoSelezionabile | null = null;
  if (record.nuovoStato !== undefined && record.nuovoStato !== null) {
    if (!STATI_SELEZIONABILI.includes(record.nuovoStato as StatoSelezionabile)) {
      return { valido: false, errore: 'Stato richiesto non selezionabile.' };
    }
    nuovoStato = record.nuovoStato as StatoSelezionabile;
  }

  let nota: NotaCifrataRichiesta | null = null;
  if (record.nota !== undefined && record.nota !== null) {
    const esitoNota = validaNota(record.nota);
    if (typeof esitoNota === 'string') {
      return { valido: false, errore: esitoNota };
    }
    nota = esitoNota;
  }

  if (nuovoStato === null && nota === null) {
    return { valido: false, errore: 'Indicare un nuovo stato, una nota o entrambi.' };
  }

  // RF_GCDF_05: la richiesta di integrazioni deve dire all'utente cosa serve
  if (nuovoStato === 'IN_ATTESA_INTEGRAZIONI' && (nota === null || !nota.visibileUtente)) {
    return { valido: false, errore: ERRORE_RICHIESTA_INTEGRAZIONI_SENZA_NOTA };
  }

  return { valido: true, richiesta: { idPratica: record.idPratica.trim(), nuovoStato, nota } };
}

const MESSAGGI_CONFLITTO: Record<CodiceConflittoAvanzamento, string> = {
  PRATICA_SOLA_LETTURA:
    'Operazione non consentita: la pratica è chiusa o archiviata (sola lettura), nessuna modifica è ammessa.',
  PRATICA_NON_PRESA_IN_CARICO:
    'Operazione non consentita: la pratica deve prima essere presa in carico.',
  PRATICA_ASSEGNATA_AD_ALTRO_CDF:
    'Operazione non consentita: la pratica è assegnata a un altro Consigliere di Fiducia.',
  TRANSIZIONE_NON_AMMESSA:
    'Transizione di stato non ammessa dallo stato attuale della pratica.',
};

function tipoNotificaPerStato(stato: StatoPraticaServer): TipoNotificaAvanzamento {
  return stato === 'IN_ATTESA_INTEGRAZIONI' ? 'INTEGRAZIONI_RICHIESTE' : 'AGGIORNAMENTO';
}

/**
 * Notifica best-effort (DPD Observer): non annulla mai l'aggiornamento già confermato.
 * - cambio di stato: Gestione Notifiche (`notifica-invia-cieca`, con e-mail su opt-in), con ripiego
 *   sulla sola notifica in-app deduplicata;
 * - sola nota visibile all'utente: avviso in-app generico;
 * - sola nota riservata: nessun avviso.
 */
async function notificaUtente(
  risultato: RisultatoRpcAggiornamentoSuccesso,
  cdfId: string,
  dipendenze: Pick<DipendenzeAggiornamento, 'inviaNotificaCieca' | 'salvaNotificaInApp'>,
): Promise<boolean | null> {
  const cambioStato = risultato.id_transizione !== null;
  if (!cambioStato && risultato.nota_visibile_utente !== true) {
    return null;
  }

  if (cambioStato) {
    try {
      const inviata = await dipendenze.inviaNotificaCieca({
        idTransizione: risultato.id_transizione as string,
        idPratica: risultato.id_pratica,
        idUtente: risultato.owner_id,
        idCdf: cdfId,
        da: risultato.stato_precedente,
        a: risultato.stato_corrente,
      });
      if (inviata) return true;
    } catch {
      // Passa al ripiego in-app: la transizione è già confermata.
      registraErroreNotifica('notifica-invia-cieca', risultato);
    }
  }

  const tipo = cambioStato ? tipoNotificaPerStato(risultato.stato_corrente) : 'AGGIORNAMENTO';
  const idEvento = (cambioStato ? risultato.id_transizione : risultato.id_nota) as string;
  try {
    return await dipendenze.salvaNotificaInApp({
      idUtente: risultato.owner_id,
      idPratica: risultato.id_pratica,
      tipo,
      messaggioGenerico: MESSAGGI_NOTIFICA[tipo],
      chiaveDeduplica: `${idEvento}:${risultato.owner_id}:${tipo}`,
    });
  } catch {
    registraErroreNotifica('notifica-in-app', risultato);
    return false;
  }
}

/** Traccia nel log tecnico il mancato avviso: solo identificativi, mai testi o contenuti. */
function registraErroreNotifica(canale: string, risultato: RisultatoRpcAggiornamentoSuccesso): void {
  console.error(
    JSON.stringify({
      evento: 'ERRORE_NOTIFICA_AVANZAMENTO',
      canale,
      idPratica: risultato.id_pratica,
      idTransizione: risultato.id_transizione,
      idNota: risultato.id_nota,
    }),
  );
}

function mappaErroreRpc(error: ErroreRpcPostgres): { status: number; codice: string; messaggio: string } {
  switch (error.code) {
    case 'P0002':
      return { status: 404, codice: 'PRATICA_NON_TROVATA', messaggio: 'Pratica non trovata.' };
    case '42501':
      return {
        status: 403,
        codice: 'RUOLO_NON_AUTORIZZATO',
        messaggio: 'Accesso riservato esclusivamente a un Consigliere di Fiducia attivo.',
      };
    case '22023':
      return { status: 400, codice: 'RICHIESTA_NON_VALIDA', messaggio: 'Richiesta di aggiornamento non valida.' };
    default:
      return {
        status: 500,
        codice: 'ERRORE_AUDIT_O_PERSISTENZA',
        messaggio: 'Salvataggio non riuscito: lo stato della pratica è rimasto invariato.',
      };
  }
}

/**
 * Handler puro e testabile dell'Edge Function `pratica-aggiorna-stato`
 * (RF_GCDF_04 / UC_CDF_01 / SC_CDF_02 / STD_01).
 */
export function creaHandlerAggiornaStato(
  dipendenze: DipendenzeAggiornamento,
): (req: Request) => Promise<Response> {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders });
    }

    try {
      if (req.method !== 'POST') {
        await dipendenze.registraLog(405);
        return rispostaErroreJson(405, 'METODO_NON_CONSENTITO', 'Metodo HTTP non consentito.');
      }

      const auth = await dipendenze.autenticaCdf(req);
      if (!auth.ok) {
        await dipendenze.registraLog(auth.status);
        return rispostaErroreJson(auth.status, auth.codice, auth.messaggio);
      }

      let corpo: unknown;
      try {
        corpo = await req.json();
      } catch {
        await dipendenze.registraLog(400);
        return rispostaErroreJson(400, 'PAYLOAD_NON_VALIDO', 'Corpo JSON malformato.');
      }

      const validazione = validaRichiestaAggiornamento(corpo);
      if (!validazione.valido) {
        await dipendenze.registraLog(400);
        return rispostaErroreJson(400, 'RICHIESTA_NON_VALIDA', validazione.errore);
      }

      const { data, error } = await dipendenze.eseguiRpcAggiornamento(
        auth.userId,
        validazione.richiesta,
      );

      if (error || !data) {
        const mappato = mappaErroreRpc(error ?? {});
        await dipendenze.registraLog(mappato.status);
        return rispostaErroreJson(mappato.status, mappato.codice, mappato.messaggio);
      }

      if (data.esito === 'CONFLITTO') {
        await dipendenze.registraLog(409);
        return rispostaErroreJson(409, data.codice_conflitto, MESSAGGI_CONFLITTO[data.codice_conflitto]);
      }

      const notificaInviata = await notificaUtente(data, auth.userId, dipendenze);

      // `owner_id` non viene mai restituito al client CDF (separazione identità — ADR-002)
      const dto: RispostaAggiornamentoDto = {
        idPratica: data.id_pratica,
        codicePratica: data.codice_pratica,
        statoPrecedente: data.stato_precedente,
        statoCorrente: data.stato_corrente,
        idTransizione: data.id_transizione,
        idNota: data.id_nota,
        auditId: data.audit_id,
        dataAggiornamento: data.data_aggiornamento,
        notificaInviata,
      };

      await dipendenze.registraLog(200);
      return rispostaOkJson(dto, 200);
    } catch {
      await dipendenze.registraLog(500);
      return rispostaErroreJson(500, 'ERRORE_INTERNO', 'Errore imprevisto del servizio.');
    }
  };
}
