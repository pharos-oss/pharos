import { createClient } from 'npm:@supabase/supabase-js@2';
import { verificaAuthCdfMfa } from '../_shared/authGuard.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';
import { registraLogTecnico } from '../_shared/logTecnico.ts';

export const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const inizio = performance.now();

  try {
    if (req.method !== 'GET') {
      return rispostaErroreJson(405, 'METODO_NON_CONSENTITO', 'Metodo HTTP non consentito.');
    }

    const auth = await verificaAuthCdfMfa(req);
    if (!auth.ok) {
      await registraLogTecnico({
        endpoint: 'pratiche-cdf-dettaglio',
        status: auth.status,
        durataMs: Math.round(performance.now() - inizio),
      });
      return rispostaErroreJson(auth.status, auth.codice, auth.messaggio);
    }

    const url = new URL(req.url);
    const idPratica = url.searchParams.get('idPratica') ?? '';

    if (!UUID_V4_REGEX.test(idPratica)) {
      return rispostaErroreJson(400, 'ID_PRATICA_NON_VALIDO', 'Identificativo pratica non valido.');
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false } },
    );

    const { data, error } = await supabaseAdmin.rpc('rpc_cdf_consulta_pratica', {
      p_cdf_id: auth.userId,
      p_pratica_id: idPratica,
    });

    if (error) {
      const isNotFound = error.code === 'P0002';
      const status = isNotFound ? 404 : 500;
      await registraLogTecnico({
        endpoint: 'pratiche-cdf-dettaglio',
        status,
        durataMs: Math.round(performance.now() - inizio),
      });
      return rispostaErroreJson(
        status,
        isNotFound ? 'PRATICA_NON_TROVATA' : 'ERRORE_AUDIT_O_PERSISTENZA',
        isNotFound
          ? 'Pratica non trovata o non accessibile.'
          : 'Impossibile completare la consultazione auditata della pratica.',
      );
    }

    await registraLogTecnico({
      endpoint: 'pratiche-cdf-dettaglio',
      status: 200,
      durataMs: Math.round(performance.now() - inizio),
    });

    return rispostaOkJson(data);
  } catch {
    return rispostaErroreJson(500, 'ERRORE_INTERNO', 'Errore imprevisto del servizio.');
  }
});
