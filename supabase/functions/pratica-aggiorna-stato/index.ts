import { createClient } from '@supabase/supabase-js';
import { verificaAuthCdfMfa } from '../_shared/authGuard.ts';
import { registraLogTecnico } from '../_shared/logTecnico.ts';
import { risolviSecretKeySupabase } from '../pratica-prendi-in-carico/presaInCarico.ts';
import {
  creaHandlerAggiornaStato,
  type ParametriNotificaInApp,
  type PayloadNotificaTransizione,
  type RichiestaAggiornamento,
  type RisultatoRpcAggiornamento,
} from './aggiornaStato.ts';

const ENDPOINT = 'pratica-aggiorna-stato';
const TIMEOUT_NOTIFICA_MS = 5_000;

function creaHandlerSupabase() {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  // `notifica-invia-cieca` usa `withSupabase({ auth: ["secret"] })`: accetta la chiave
  // `sb_secret_...` nell'header `apikey` (stessa risoluzione di `pratica-prendi-in-carico`).
  const secretKey = risolviSecretKeySupabase((chiave) => Deno.env.get(chiave));
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  return (req: Request): Promise<Response> => {
    const inizio = performance.now();
    const handler = creaHandlerAggiornaStato({
      autenticaCdf: verificaAuthCdfMfa,

      async eseguiRpcAggiornamento(cdfId: string, richiesta: RichiestaAggiornamento) {
        const { data, error } = await supabaseAdmin.rpc('rpc_cdf_aggiorna_pratica', {
          p_cdf_id: cdfId,
          p_pratica_id: richiesta.idPratica,
          p_nuovo_stato: richiesta.nuovoStato,
          p_nota_payload: richiesta.nota?.payloadCifrato ?? null,
          p_nota_iv: richiesta.nota?.iv ?? null,
          p_nota_visibile: richiesta.nota?.visibileUtente ?? true,
        });
        return {
          data: (data as RisultatoRpcAggiornamento | null) ?? null,
          error: error ? { code: error.code, message: error.message } : null,
        };
      },

      async inviaNotificaCieca(payload: PayloadNotificaTransizione): Promise<boolean> {
        if (!supabaseUrl || !secretKey) {
          return false;
        }
        const risposta = await fetch(`${supabaseUrl}/functions/v1/notifica-invia-cieca`, {
          method: 'POST',
          headers: { apikey: secretKey, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(TIMEOUT_NOTIFICA_MS),
        });
        return risposta.ok;
      },

      async salvaNotificaInApp(parametri: ParametriNotificaInApp): Promise<boolean> {
        const { error } = await supabaseAdmin.from('notifica').upsert(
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

      registraLog(status: number) {
        return registraLogTecnico({
          endpoint: ENDPOINT,
          status,
          durataMs: Math.round(performance.now() - inizio),
        });
      },
    });

    return handler(req);
  };
}

if (import.meta.main) {
  Deno.serve(creaHandlerSupabase());
}
