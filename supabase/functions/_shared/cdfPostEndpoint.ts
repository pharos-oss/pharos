import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { EsitoAuthCdf } from './authGuard.ts';
import { corsHeaders } from './cors.ts';
import { rispostaErroreJson } from './errors.ts';
import { registraLogTecnico } from './logTecnico.ts';
import { risolviSecretKeySupabase } from '../pratica-prendi-in-carico/presaInCarico.ts';

const TIMEOUT_NOTIFICA_MS = 5_000;

export interface ErroreRpcPostgres {
  code?: string;
  message?: string;
}

export interface ParametriNotificaInAppFallback {
  idUtente: string;
  idPratica: string;
  tipo: string;
  messaggioGenerico: string;
  chiaveDeduplica: string;
}

export interface ContestoSupabaseCdf {
  supabaseAdmin: SupabaseClient;
  inviaNotificaCieca: (payload: unknown) => Promise<boolean>;
  inserisciNotificaInApp: (parametri: ParametriNotificaInAppFallback) => Promise<boolean>;
  creaLoggerRichiesta: () => (status: number) => Promise<void>;
}

/**
 * Inizializza le dipendenze runtime condivise per le Edge Function POST dell'area CDF:
 * client admin (service_role), inoltro a `notifica-invia-cieca`, fallback su tabella
 * `notifica` e logger tecnico pseudonimizzato (ADR-002 §4.5).
 */
export function creaContestoSupabaseCdf(endpoint: string): ContestoSupabaseCdf {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const secretKey = risolviSecretKeySupabase((chiave) => Deno.env.get(chiave));
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    supabaseAdmin,

    async inviaNotificaCieca(payload: unknown): Promise<boolean> {
      if (!supabaseUrl || !secretKey) {
        return false;
      }
      const risposta = await fetch(`${supabaseUrl}/functions/v1/notifica-invia-cieca`, {
        method: 'POST',
        headers: {
          apikey: secretKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(TIMEOUT_NOTIFICA_MS),
      });
      return risposta.ok;
    },

    async inserisciNotificaInApp(parametri: ParametriNotificaInAppFallback): Promise<boolean> {
      const { error } = await supabaseAdmin
        .from('notifica')
        .upsert(
          {
            destinatario_ruolo: 'UTENTE',
            destinatario_id: parametri.idUtente,
            tipo: parametri.tipo,
            id_pratica: parametri.idPratica,
            messaggio_generico: parametri.messaggioGenerico,
            chiave_deduplica: parametri.chiaveDeduplica,
            letta: false,
          },
          { onConflict: 'chiave_deduplica', ignoreDuplicates: true },
        );
      return !error;
    },

    creaLoggerRichiesta() {
      const inizio = performance.now();
      return (status: number) =>
        registraLogTecnico({
          endpoint,
          status,
          durataMs: Math.round(performance.now() - inizio),
        });
    },
  };
}

export function mappaErroreRpcCdf(
  error: ErroreRpcPostgres,
  messaggioDefault: string,
  messaggioParametriNonValidi = 'Parametri della richiesta non validi.',
): { status: number; codice: string; messaggio: string } {
  if (error.code === 'P0002') {
    return { status: 404, codice: 'PRATICA_NON_TROVATA', messaggio: 'Pratica non trovata.' };
  }
  if (error.code === '42501') {
    return {
      status: 403,
      codice: 'RUOLO_NON_AUTORIZZATO',
      messaggio: 'Accesso riservato esclusivamente a un Consigliere di Fiducia attivo.',
    };
  }
  if (error.code === '22023') {
    return { status: 400, codice: 'PAYLOAD_NON_VALIDO', messaggio: messaggioParametriNonValidi };
  }
  return { status: 500, codice: 'ERRORE_AUDIT_O_PERSISTENZA', messaggio: messaggioDefault };
}

export async function inviaNotificaConFallback<TPayload, TFallback>(
  inviaNotificaCieca: (payload: TPayload) => Promise<boolean>,
  fallbackNotificaDb: (parametri: TFallback) => Promise<boolean>,
  payloadNotifica: TPayload,
  parametriFallback: TFallback,
): Promise<boolean> {
  try {
    if (await inviaNotificaCieca(payloadNotifica)) {
      return true;
    }
  } catch {
    // Disaccoppiato (DPD Observer): tenta il fallback in-app senza annullare l'operazione.
  }

  try {
    return await fallbackNotificaDb(parametriFallback);
  } catch {
    return false;
  }
}

export interface ConfigHandlerPostCdf {
  autenticaCdf: (req: Request) => Promise<EsitoAuthCdf>;
  registraLog: (status: number) => Promise<void>;
  gestisci: (cdfId: string, rawBody: unknown) => Promise<Response>;
}

/**
 * Wrapper puro per gli endpoint POST dell'area CDF: gestisce preflight CORS,
 * vincolo metodo POST, autenticazione CDF+MFA, parsing JSON e catch 500.
 */
export function creaHandlerPostCdf(
  config: ConfigHandlerPostCdf,
): (req: Request) => Promise<Response> {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders });
    }

    try {
      if (req.method !== 'POST') {
        await config.registraLog(405);
        return rispostaErroreJson(405, 'METODO_NON_CONSENTITO', 'Metodo HTTP non consentito.');
      }

      const auth = await config.autenticaCdf(req);
      if (!auth.ok) {
        await config.registraLog(auth.status);
        return rispostaErroreJson(auth.status, auth.codice, auth.messaggio);
      }

      let rawBody: unknown;
      try {
        rawBody = await req.json();
      } catch {
        await config.registraLog(400);
        return rispostaErroreJson(400, 'PAYLOAD_NON_VALIDO', 'Corpo JSON malformato.');
      }

      return await config.gestisci(auth.userId, rawBody);
    } catch {
      await config.registraLog(500);
      return rispostaErroreJson(500, 'ERRORE_INTERNO', 'Errore imprevisto del servizio.');
    }
  };
}
