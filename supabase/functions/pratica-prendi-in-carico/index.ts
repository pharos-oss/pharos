import { verificaAuthCdfMfa } from '../_shared/authGuard.ts';
import { creaContestoSupabaseCdf } from '../_shared/cdfPostEndpoint.ts';
import {
  MESSAGGIO_NOTIFICA_PRESA_IN_CARICO,
  creaHandlerPresaInCarico,
  type RisultatoRpcPresaInCarico,
} from './presaInCarico.ts';

function creaHandlerSupabase() {
  const ctx = creaContestoSupabaseCdf('pratica-prendi-in-carico');

  return (req: Request): Promise<Response> => {
    const handler = creaHandlerPresaInCarico({
      autenticaCdf: verificaAuthCdfMfa,

      async eseguiRpcPresaInCarico(cdfId, idPratica) {
        const { data, error } = await ctx.supabaseAdmin.rpc('rpc_cdf_prendi_in_carico', {
          p_cdf_id: cdfId,
          p_pratica_id: idPratica,
        });
        return {
          data: (data as RisultatoRpcPresaInCarico | null) ?? null,
          error: error ? { code: error.code, message: error.message } : null,
        };
      },

      inviaNotificaCieca: ctx.inviaNotificaCieca,

      fallbackNotificaDb({ idUtente, idPratica, chiaveDeduplica }) {
        return ctx.inserisciNotificaInApp({
          idUtente,
          idPratica,
          tipo: 'PRESA_IN_CARICO',
          messaggioGenerico: MESSAGGIO_NOTIFICA_PRESA_IN_CARICO,
          chiaveDeduplica,
        });
      },

      registraLog: ctx.creaLoggerRichiesta(),
    });

    return handler(req);
  };
}

if (import.meta.main) {
  Deno.serve(creaHandlerSupabase());
}
