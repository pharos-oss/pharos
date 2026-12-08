import { createClient } from '@supabase/supabase-js';
import { registraLogTecnico } from '../_shared/logTecnico.ts';
import { verificaAuthUtente } from '../_shared/authGuard.ts';
import { risolviSecretKeySupabase } from '../pratica-prendi-in-carico/presaInCarico.ts';
import { MESSAGGIO_NOTIFICA_INTEGRAZIONI_RICEVUTE } from './supporto.ts';
import {
  creaHandlerIntegrazione,
  type PayloadNotificaIntegrazione,
  type RichiestaIntegrazione,
  type RisultatoRpcConflitto,
  type RisultatoRpcIntegrazione,
} from './integra.ts';

const ENDPOINT = 'segnalazione-integra';
const TIMEOUT_NOTIFICA_MS = 5_000;

function creaHandlerSupabase(): (req: Request) => Promise<Response> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const secretKey = risolviSecretKeySupabase((chiave) => Deno.env.get(chiave));
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  return (req) => {
    const inizio = performance.now();
    return creaHandlerIntegrazione({
      autenticaUtente: verificaAuthUtente,

      async eseguiRpc(utenteId: string, richiesta: RichiestaIntegrazione) {
        const { data, error } = await supabaseAdmin.rpc('rpc_utente_invia_integrazione', {
          p_utente_id: utenteId,
          p_pratica_id: richiesta.idPratica,
          p_payload_cifrato: richiesta.payloadCifrato.payload_cifrato,
          p_iv: richiesta.payloadCifrato.iv,
          p_versione_algoritmo: richiesta.payloadCifrato.versione_algoritmo,
          p_dek_cifrata_cdf: richiesta.payloadCifrato.dek_cifrata_cdf,
          p_key_version_id: richiesta.payloadCifrato.key_version_id,
          p_allegati_riferimenti: richiesta.allegatiRiferimenti,
        });
        return {
          data: (data as RisultatoRpcIntegrazione | RisultatoRpcConflitto | null) ?? null,
          error: error ? { code: error.code } : null,
        };
      },

      async inviaNotificaCieca(payload: PayloadNotificaIntegrazione): Promise<boolean> {
        if (!supabaseUrl || !secretKey) return false;
        const response = await fetch(`${supabaseUrl}/functions/v1/notifica-invia-cieca`, {
          method: 'POST',
          headers: { apikey: secretKey, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(TIMEOUT_NOTIFICA_MS),
        });
        return response.ok;
      },

      async fallbackNotificaDb({ idCdf, idPratica, idTransizione }): Promise<boolean> {
        const { error } = await supabaseAdmin.from('notifica').upsert(
          {
            destinatario_ruolo: 'CDF',
            destinatario_id: idCdf,
            tipo: 'INTEGRAZIONI_RICEVUTE',
            id_pratica: idPratica,
            messaggio_generico: MESSAGGIO_NOTIFICA_INTEGRAZIONI_RICEVUTE,
            chiave_deduplica: `${idTransizione}:${idCdf}:INTEGRAZIONI_RICEVUTE`,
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
    })(req);
  };
}

if (import.meta.main) {
  Deno.serve(creaHandlerSupabase());
}
