import { createClient } from "@supabase/supabase-js";
import { verificaAuthCdfMfa } from '../_shared/authGuard.ts';
import { registraLogTecnico } from '../_shared/logTecnico.ts';
import {
  MESSAGGIO_NOTIFICA_PRESA_IN_CARICO,
  creaHandlerPresaInCarico,
  risolviSecretKeySupabase,
  type PayloadNotificaTransizione,
  type RisultatoRpcPresaInCarico,
} from './presaInCarico.ts';

const ENDPOINT = 'pratica-prendi-in-carico';
const TIMEOUT_NOTIFICA_MS = 5_000;

function creaHandlerSupabase() {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  // `@supabase/server` (`withSupabase({ auth: ["secret"] })` in `notifica-invia-cieca`)
  // accetta la chiave `sb_secret_...` nell'header `apikey`, risolta da `SUPABASE_SECRET_KEYS` / `SUPABASE_SECRET_KEY`.
  const secretKey = risolviSecretKeySupabase((chiave) => Deno.env.get(chiave));
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  return (req: Request): Promise<Response> => {
    const inizio = performance.now();
    const handler = creaHandlerPresaInCarico({
      autenticaCdf: verificaAuthCdfMfa,

      async eseguiRpcPresaInCarico(cdfId, idPratica) {
        const { data, error } = await supabaseAdmin.rpc('rpc_cdf_prendi_in_carico', {
          p_cdf_id: cdfId,
          p_pratica_id: idPratica,
        });
        return {
          data: (data as RisultatoRpcPresaInCarico | null) ?? null,
          error: error ? { code: error.code, message: error.message } : null,
        };
      },

      async inviaNotificaCieca(payload: PayloadNotificaTransizione): Promise<boolean> {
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
              tipo: 'PRESA_IN_CARICO',
              id_pratica: idPratica,
              messaggio_generico: MESSAGGIO_NOTIFICA_PRESA_IN_CARICO,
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
