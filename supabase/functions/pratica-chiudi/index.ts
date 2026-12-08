import { verificaAuthCdfMfa } from '../_shared/authGuard.ts';
import { creaContestoSupabaseCdf } from '../_shared/cdfPostEndpoint.ts';
import {
  MESSAGGIO_NOTIFICA_CHIUSURA,
  creaHandlerChiusuraPratica,
  type RisultatoRpcChiusura,
} from './chiusura.ts';

function creaHandlerSupabase() {
  const ctx = creaContestoSupabaseCdf('pratica-chiudi');

  return (req: Request): Promise<Response> => {
    const handler = creaHandlerChiusuraPratica({
      autenticaCdf: verificaAuthCdfMfa,

      async eseguiRpcChiusura(cdfId, richiesta) {
        const { data, error } = await ctx.supabaseAdmin.rpc('rpc_cdf_chiudi_pratica', {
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

      inviaNotificaCieca: ctx.inviaNotificaCieca,

      fallbackNotificaDb({ idUtente, idPratica, chiaveDeduplica }) {
        return ctx.inserisciNotificaInApp({
          idUtente,
          idPratica,
          tipo: 'CHIUSURA',
          messaggioGenerico: MESSAGGIO_NOTIFICA_CHIUSURA,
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
