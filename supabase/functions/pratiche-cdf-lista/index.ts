import {
  creaHandlerGetCdf,
  type DipendenzeEndpointCdf,
} from '../_shared/cdfEndpoint.ts';
import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';
import { creaRispostaElencoCdf, type RigaPraticaRpc } from './elenco.ts';

export function creaHandlerListaCdf(dipendenze: Partial<DipendenzeEndpointCdf> = {}) {
  return creaHandlerGetCdf(
    'pratiche-cdf-lista',
    async ({ userId, supabaseAdmin, registraEsito }) => {
      const { data, error } = await supabaseAdmin.rpc('rpc_cdf_elenco_pratiche', {
        p_cdf_id: userId,
      });

      if (error) {
        await registraEsito(500);
        return rispostaErroreJson(
          500,
          'ERRORE_PERSISTENZA',
          'Impossibile recuperare l’elenco delle segnalazioni.',
        );
      }

      const righe: RigaPraticaRpc[] = Array.isArray(data) ? (data as RigaPraticaRpc[]) : [];

      await registraEsito(200);
      return rispostaOkJson(creaRispostaElencoCdf(righe));
    },
    dipendenze,
  );
}

if (import.meta.main) {
  Deno.serve(creaHandlerListaCdf());
}
