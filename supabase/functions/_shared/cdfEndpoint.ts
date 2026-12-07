import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { verificaAuthCdfMfa } from './authGuard.ts';
import { corsHeaders } from './cors.ts';
import { rispostaErroreJson } from './errors.ts';
import { registraLogTecnico } from './logTecnico.ts';

export interface ContestoEndpointCdf {
  req: Request;
  userId: string;
  supabaseAdmin: SupabaseClient;
  registraEsito: (status: number) => Promise<void>;
}

/**
 * Wrapper condiviso per gli endpoint GET dell'area riservata CDF:
 * gestisce CORS preflight, verifica metodo GET, autenticazione MFA,
 * client service_role, logging tecnico privo di PII e fallback errori 500
 * (registrati nel LogTecnico prima della risposta generica).
 */
export function creaHandlerGetCdf(
  endpoint: string,
  handler: (ctx: ContestoEndpointCdf) => Promise<Response>,
): (req: Request) => Promise<Response> {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders });
    }

    const inizio = performance.now();
    const registraEsito = (status: number) =>
      registraLogTecnico({
        endpoint,
        status,
        durataMs: Math.round(performance.now() - inizio),
      });

    try {
      if (req.method !== 'GET') {
        return rispostaErroreJson(405, 'METODO_NON_CONSENTITO', 'Metodo HTTP non consentito.');
      }

      const auth = await verificaAuthCdfMfa(req);
      if (!auth.ok) {
        await registraEsito(auth.status);
        return rispostaErroreJson(auth.status, auth.codice, auth.messaggio);
      }

      const supabaseAdmin = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
        { auth: { persistSession: false } },
      );

      return await handler({ req, userId: auth.userId, supabaseAdmin, registraEsito });
    } catch {
      await registraEsito(500);
      return rispostaErroreJson(500, 'ERRORE_INTERNO', 'Errore imprevisto del servizio.');
    }
  };
}
