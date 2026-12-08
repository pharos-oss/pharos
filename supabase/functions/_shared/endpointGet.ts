import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from './cors.ts';
import { rispostaErroreJson } from './errors.ts';
import { type MetadatiLogTecnico, registraLogTecnico } from './logTecnico.ts';

export type EsitoAuth =
  | { ok: true; userId: string }
  | { ok: false; status: number; codice: string; messaggio: string };

export interface ContestoEndpoint {
  req: Request;
  userId: string;
  supabaseAdmin: SupabaseClient;
  registraEsito: (status: number) => Promise<void>;
}

/** Dipendenze esterne dell'endpoint: sostituibili nei test, reali di default. */
export interface DipendenzeEndpoint {
  verificaAuth: (req: Request) => Promise<EsitoAuth>;
  creaClientAdmin: () => SupabaseClient;
  registraLog: (voce: MetadatiLogTecnico) => Promise<void>;
}

function creaClientAdminPredefinito(): SupabaseClient {
  return createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  );
}

/**
 * Wrapper condiviso per gli endpoint GET autenticati (area CDF e area Utente):
 * gestisce CORS preflight, verifica metodo GET, autenticazione (strategia iniettata),
 * client service_role, logging tecnico privo di PII e fallback errori 500
 * (ogni esito, anche 4xx, viene registrato nel LogTecnico).
 */
export function creaHandlerGetAutenticato(
  endpoint: string,
  verificaAuthPredefinita: (req: Request) => Promise<EsitoAuth>,
  handler: (ctx: ContestoEndpoint) => Promise<Response>,
  dipendenze: Partial<DipendenzeEndpoint> = {},
): (req: Request) => Promise<Response> {
  const dip: DipendenzeEndpoint = {
    verificaAuth: verificaAuthPredefinita,
    creaClientAdmin: creaClientAdminPredefinito,
    registraLog: registraLogTecnico,
    ...dipendenze,
  };

  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders });
    }

    const inizio = performance.now();
    const registraEsito = (status: number) =>
      dip.registraLog({
        endpoint,
        status,
        durataMs: Math.round(performance.now() - inizio),
      });

    try {
      if (req.method !== 'GET') {
        await registraEsito(405);
        return rispostaErroreJson(405, 'METODO_NON_CONSENTITO', 'Metodo HTTP non consentito.');
      }

      const auth = await dip.verificaAuth(req);
      if (!auth.ok) {
        await registraEsito(auth.status);
        return rispostaErroreJson(auth.status, auth.codice, auth.messaggio);
      }

      return await handler({
        req,
        userId: auth.userId,
        supabaseAdmin: dip.creaClientAdmin(),
        registraEsito,
      });
    } catch {
      await registraEsito(500);
      return rispostaErroreJson(500, 'ERRORE_INTERNO', 'Errore imprevisto del servizio.');
    }
  };
}
