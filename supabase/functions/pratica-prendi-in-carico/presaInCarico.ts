import type { EsitoAuthCdf } from '../_shared/authGuard.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';

export const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const MESSAGGIO_NOTIFICA_PRESA_IN_CARICO =
  'La tua segnalazione è stata presa in carico.';

export type CodiceConflittoPresaInCarico =
  | 'PRATICA_SOLA_LETTURA'
  | 'PRATICA_GIA_PRESA_IN_CARICO';

export interface RisultatoRpcPresaInCaricoSuccesso {
  esito: 'SUCCESSO';
  id_pratica: string;
  codice_pratica: string;
  owner_id: string;
  stato_precedente: 'INVIATA';
  stato_corrente: 'PRESA_IN_CARICO';
  id_transizione: string;
  audit_id: number;
  data_transizione: string;
}

export interface RisultatoRpcPresaInCaricoConflitto {
  esito: 'CONFLITTO';
  codice_conflitto: CodiceConflittoPresaInCarico;
  audit_id: number;
  id_pratica: string;
  codice_pratica: string;
  stato_corrente: string;
}

export type RisultatoRpcPresaInCarico =
  | RisultatoRpcPresaInCaricoSuccesso
  | RisultatoRpcPresaInCaricoConflitto;

export interface PayloadNotificaTransizione {
  idTransizione: string;
  idPratica: string;
  idUtente: string;
  idCdf: string;
  da: 'INVIATA';
  a: 'PRESA_IN_CARICO';
}

export interface RispostaPresaInCaricoDto {
  idPratica: string;
  codicePratica: string;
  statoPrecedente: 'INVIATA';
  statoCorrente: 'PRESA_IN_CARICO';
  idTransizione: string;
  auditId: number;
  dataTransizione: string;
  notificaInviata: boolean;
}

export interface ErroreRpcPostgres {
  code?: string;
  message?: string;
}

export interface ParametriFallbackNotificaDb {
  idUtente: string;
  idPratica: string;
  idTransizione: string;
  chiaveDeduplica: string;
}

export interface DipendenzePresaInCarico {
  autenticaCdf: (req: Request) => Promise<EsitoAuthCdf>;
  eseguiRpcPresaInCarico: (
    cdfId: string,
    idPratica: string,
  ) => Promise<{ data: RisultatoRpcPresaInCarico | null; error: ErroreRpcPostgres | null }>;
  inviaNotificaCieca: (payload: PayloadNotificaTransizione) => Promise<boolean>;
  fallbackNotificaDb: (parametri: ParametriFallbackNotificaDb) => Promise<boolean>;
  registraLog: (status: number) => Promise<void>;
}

/**
 * Risolve la secret key (`sb_secret_...`) usata da `@supabase/server` seguendo la stessa
 * precedenza di `resolveKeys("SUPABASE_SECRET_KEY", "SUPABASE_SECRET_KEYS")`:
 * Supabase Edge Runtime inietta automaticamente `SUPABASE_SECRET_KEYS` (JSON `{ default: "..." }`)
 * nei worker isolati filtrando le variabili `SUPABASE_INTERNAL_*`.
 */
export function risolviSecretKeySupabase(
  leggiEnv: (chiave: string) => string | undefined,
): string {
  const mappaJson = leggiEnv('SUPABASE_SECRET_KEYS')?.trim();
  if (mappaJson) {
    try {
      const parsed = JSON.parse(mappaJson) as unknown;
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        if (typeof record.default === 'string' && record.default.trim().length > 0) {
          return record.default.trim();
        }
      }
    } catch {
      // Ignora JSON malformato e prova la forma singolare
    }
  }

  return leggiEnv('SUPABASE_SECRET_KEY')?.trim() ?? '';
}

export function validaRichiestaPresaInCarico(
  body: unknown,
): { valido: true; idPratica: string } | { valido: false; errore: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { valido: false, errore: 'Corpo JSON della richiesta non valido.' };
  }

  const record = body as Record<string, unknown>;
  if (typeof record.idPratica !== 'string' || !UUID_V4_REGEX.test(record.idPratica.trim())) {
    return { valido: false, errore: 'Identificativo pratica non valido (atteso UUID v4).' };
  }

  return { valido: true, idPratica: record.idPratica.trim() };
}

function messaggioConflitto(codice: CodiceConflittoPresaInCarico): string {
  if (codice === 'PRATICA_SOLA_LETTURA') {
    return 'Operazione non consentita: la pratica è chiusa o archiviata (sola lettura).';
  }
  return 'Operazione non consentita: la pratica risulta già presa in carico o in lavorazione.';
}

async function gestisciNotificaBestEffort(
  risultato: RisultatoRpcPresaInCaricoSuccesso,
  cdfId: string,
  dipendenze: Pick<DipendenzePresaInCarico, 'inviaNotificaCieca' | 'fallbackNotificaDb'>,
): Promise<boolean> {
  const payloadNotifica: PayloadNotificaTransizione = {
    idTransizione: risultato.id_transizione,
    idPratica: risultato.id_pratica,
    idUtente: risultato.owner_id,
    idCdf: cdfId,
    da: 'INVIATA',
    a: 'PRESA_IN_CARICO',
  };

  try {
    if (await dipendenze.inviaNotificaCieca(payloadNotifica)) {
      return true;
    }
  } catch {
    // Disaccoppiato (DPD Observer): tenta il fallback in-app senza mai annullare la transizione.
  }

  try {
    return await dipendenze.fallbackNotificaDb({
      idUtente: risultato.owner_id,
      idPratica: risultato.id_pratica,
      idTransizione: risultato.id_transizione,
      chiaveDeduplica: `${risultato.id_transizione}:${risultato.owner_id}:PRESA_IN_CARICO`,
    });
  } catch {
    return false;
  }
}

function mappaRispostaErroreRpc(error: ErroreRpcPostgres): {
  status: number;
  codice: string;
  messaggio: string;
} {
  if (error.code === 'P0002') {
    return {
      status: 404,
      codice: 'PRATICA_NON_TROVATA',
      messaggio: 'Pratica non trovata.',
    };
  }
  if (error.code === '42501') {
    return {
      status: 403,
      codice: 'RUOLO_NON_AUTORIZZATO',
      messaggio: 'Accesso riservato esclusivamente a un Consigliere di Fiducia attivo.',
    };
  }
  return {
    status: 500,
    codice: 'ERRORE_AUDIT_O_PERSISTENZA',
    messaggio: 'Impossibile completare la presa in carico auditata della pratica.',
  };
}

/**
 * Handler puro e testabile dell'Edge Function `pratica-prendi-in-carico`
 * (RF_GCDF_03 / UC_CDF_01 / STD_01 / ADR-002 §4.5).
 */
export function creaHandlerPresaInCarico(
  dipendenze: DipendenzePresaInCarico,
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

      let rawBody: unknown;
      try {
        rawBody = await req.json();
      } catch {
        await dipendenze.registraLog(400);
        return rispostaErroreJson(400, 'PAYLOAD_NON_VALIDO', 'Corpo JSON malformato.');
      }

      const validazione = validaRichiestaPresaInCarico(rawBody);
      if (!validazione.valido) {
        await dipendenze.registraLog(400);
        return rispostaErroreJson(400, 'ID_PRATICA_NON_VALIDO', validazione.errore);
      }

      const { data, error } = await dipendenze.eseguiRpcPresaInCarico(
        auth.userId,
        validazione.idPratica,
      );

      if (error || !data) {
        const mappato = mappaRispostaErroreRpc(error ?? {});
        await dipendenze.registraLog(mappato.status);
        return rispostaErroreJson(mappato.status, mappato.codice, mappato.messaggio);
      }

      if (data.esito === 'CONFLITTO') {
        await dipendenze.registraLog(409);
        return rispostaErroreJson(
          409,
          data.codice_conflitto,
          messaggioConflitto(data.codice_conflitto),
        );
      }

      const notificaInviata = await gestisciNotificaBestEffort(data, auth.userId, dipendenze);

      // `owner_id` non viene mai restituito al client CDF (separazione identità — ADR-002)
      const dto: RispostaPresaInCaricoDto = {
        idPratica: data.id_pratica,
        codicePratica: data.codice_pratica,
        statoPrecedente: data.stato_precedente,
        statoCorrente: data.stato_corrente,
        idTransizione: data.id_transizione,
        auditId: data.audit_id,
        dataTransizione: data.data_transizione,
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
