import { createClient } from 'npm:@supabase/supabase-js@2';
import { verificaAuthCdfMfa } from '../_shared/authGuard.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';
import { registraLogTecnico } from '../_shared/logTecnico.ts';

interface RigaPraticaRpc {
  id: string;
  codice_pratica: string;
  tipologia: string;
  data_ricezione: string;
  stato_corrente: string;
  key_version_id: string;
  numero_eventi_allegati: number;
}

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
        endpoint: 'pratiche-cdf-lista',
        status: auth.status,
        durataMs: Math.round(performance.now() - inizio),
      });
      return rispostaErroreJson(auth.status, auth.codice, auth.messaggio);
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false } },
    );

    const { data, error } = await supabaseAdmin.rpc('rpc_cdf_elenco_pratiche', {
      p_cdf_id: auth.userId,
    });

    if (error) {
      await registraLogTecnico({
        endpoint: 'pratiche-cdf-lista',
        status: 500,
        durataMs: Math.round(performance.now() - inizio),
      });
      return rispostaErroreJson(
        500,
        'ERRORE_PERSISTENZA',
        'Impossibile recuperare l’elenco delle segnalazioni.',
      );
    }

    const righe: RigaPraticaRpc[] = Array.isArray(data) ? (data as RigaPraticaRpc[]) : [];
    const annoCorrente = new Date().getUTCFullYear();

    const pratiche = righe.map((r) => ({
      id: r.id,
      codicePratica: r.codice_pratica,
      tipologia: r.tipologia,
      dataRicezione: r.data_ricezione,
      statoCorrente: r.stato_corrente,
      keyVersionId: r.key_version_id,
      numeroEventiAllegati: r.numero_eventi_allegati,
    }));

    const kpi = {
      nuoveDaPrendereInCarico: righe.filter((p) => p.stato_corrente === 'INVIATA').length,
      inLavorazione: righe.filter(
        (p) => p.stato_corrente === 'PRESA_IN_CARICO' || p.stato_corrente === 'IN_LAVORAZIONE',
      ).length,
      inAttesaIntegrazioni: righe.filter((p) => p.stato_corrente === 'IN_ATTESA_INTEGRAZIONI').length,
      chiuseAnnoCorrente: righe.filter(
        (p) =>
          p.stato_corrente === 'CHIUSA' &&
          new Date(p.data_ricezione).getUTCFullYear() === annoCorrente,
      ).length,
    };

    await registraLogTecnico({
      endpoint: 'pratiche-cdf-lista',
      status: 200,
      durataMs: Math.round(performance.now() - inizio),
    });

    return rispostaOkJson({ pratiche, kpi });
  } catch {
    return rispostaErroreJson(500, 'ERRORE_INTERNO', 'Errore imprevisto del servizio.');
  }
});
