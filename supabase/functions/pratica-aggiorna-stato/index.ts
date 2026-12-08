import { verificaAuthCdfMfa } from '../_shared/authGuard.ts';
import { creaContestoSupabaseCdf } from '../_shared/cdfPostEndpoint.ts';
import {
  creaHandlerAggiornaStato,
  type ParametriNotificaInApp,
  type RichiestaAggiornamento,
  type RisultatoRpcAggiornamento,
} from './aggiornaStato.ts';

function creaHandlerSupabase() {
  const ctx = creaContestoSupabaseCdf('pratica-aggiorna-stato');

  return (req: Request): Promise<Response> => {
    const handler = creaHandlerAggiornaStato({
      autenticaCdf: verificaAuthCdfMfa,

      async eseguiRpcAggiornamento(cdfId: string, richiesta: RichiestaAggiornamento) {
        const { data, error } = await ctx.supabaseAdmin.rpc('rpc_cdf_aggiorna_pratica', {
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

      inviaNotificaCieca: ctx.inviaNotificaCieca,

      salvaNotificaInApp(parametri: ParametriNotificaInApp): Promise<boolean> {
        return ctx.inserisciNotificaInApp(parametri);
      },

      registraLog: ctx.creaLoggerRichiesta(),
    });

    return handler(req);
  };
}

if (import.meta.main) {
  Deno.serve(creaHandlerSupabase());
}
