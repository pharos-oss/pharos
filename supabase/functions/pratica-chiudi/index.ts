import { createClient } from '@supabase/supabase-js';
import { verificaAuthCdfMfa } from '../_shared/authGuard.ts';
import { registraLogTecnico } from '../_shared/logTecnico.ts';
import {
  MESSAGGIO_NOTIFICA_CHIUSURA,
  creaHandlerChiusuraPratica,
  risolviSecretKeySupabase,
  type PayloadNotificaChiusura,
  type RisultatoRpcChiusura,
} from './chiusura.ts';

const ENDPOINT = 'pratica-chiudi';
const TIMEOUT_NOTIFICA_MS = 5_000;

function creaHandlerSupabase() {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const secretKey = risolviSecretKeySupabase((chiave) => Deno.env.get(chiave));
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  return (req: Request): Promise<Response> => {
    const inizio = performance.now();
    const handler = creaHandlerChiusuraPratica({
      autenticaCdf: verificaAuthCdfMfa,

      async eseguiRpcChiusura(cdfId, richiesta) {
        const { data, error } = await supabaseAdmin.rpc('rpc_cdf_chiudi_pratica', {
          p_cdf_id: cdfId,
          p_pratica_id: richiesta.idPratica,
          p_esito: richiesta.esito,
          p_nota_conclusiva_cifrata: richiesta.notaConclusivaCifrata,
          p_iv: richiesta.iv,
          p_versione_algoritmo: richiesta.versioneAlgoritmo,
        });
        return {
          data: (data as RisultatoRpcChiusura | null) ?? null,
          error: error ? { code: error.code, message: error.message } : null,
        };
      },

      async inviaNotificaCieca(payload: PayloadNotificaChiusura): Promise<boolean> {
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

      async fallbackNotificaDb({ idUtente, idPratica, chiaveDeduplica }): Promise<boolean> {
        const { error } = await supabaseAdmin
          .from('notifica')
          .upsert(
            {
              destinatario_ruolo: 'UTENTE',
              destinatario_id: idUtente,
              tipo: 'CHIUSURA',
              id_pratica: idPratica,
              messaggio_generico: MESSAGGIO_NOTIFICA_CHIUSURA,
              chiave_deduplica: chiaveDeduplica,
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
