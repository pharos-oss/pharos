import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { type EsitoAuthCdf, verificaAuthCdfMfa } from './authGuard.ts';
import { corsHeaders } from './cors.ts';
import { rispostaErroreJson } from './errors.ts';
import { type MetadatiLogTecnico, registraLogTecnico } from './logTecnico.ts';

export interface ContestoEndpointCdf {
  req: Request;
  userId: string;
  supabaseAdmin: SupabaseClient;
  registraEsito: (status: number) => Promise<void>;
}

/** Dipendenze esterne dell'endpoint: sostituibili nei test, reali di default. */
export interface DipendenzeEndpointCdf {
  verificaAuth: (req: Request) => Promise<EsitoAuthCdf>;
  creaClientAdmin: () => SupabaseClient;
  registraLog: (voce: MetadatiLogTecnico) => Promise<void>;
}

const DIPENDENZE_PREDEFINITE: DipendenzeEndpointCdf = {
  verificaAuth: (req) => verificaAuthCdfMfa(req),
  creaClientAdmin: () =>
    createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false } },
    ),
  registraLog: registraLogTecnico,
};

/**
 * Wrapper condiviso per gli endpoint GET dell'area riservata CDF:
 * gestisce CORS preflight, verifica metodo GET, autenticazione MFA,
 * client service_role, logging tecnico privo di PII e fallback errori 500
 * (ogni esito, anche 4xx, viene registrato nel LogTecnico).
 */
export function creaHandlerGetCdf(
  endpoint: string,
  handler: (ctx: ContestoEndpointCdf) => Promise<Response>,
  dipendenze: Partial<DipendenzeEndpointCdf> = {},
): (req: Request) => Promise<Response> {
  const dip: DipendenzeEndpointCdf = { ...DIPENDENZE_PREDEFINITE, ...dipendenze };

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
