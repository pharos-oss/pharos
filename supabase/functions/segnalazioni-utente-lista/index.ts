import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';
import { creaHandlerGetUtente, type DipendenzeEndpointUtente } from '../_shared/utenteEndpoint.ts';
import { creaRispostaElencoUtente, type RigaPraticaUtenteRpc } from './elenco.ts';

/** RF_GU_06 — elenco delle segnalazioni inviate dall'utente autenticato. */
export function creaHandlerListaUtente(dipendenze: Partial<DipendenzeEndpointUtente> = {}) {
  return creaHandlerGetUtente(
    'segnalazioni-utente-lista',
    async ({ userId, supabaseAdmin, registraEsito }) => {
      const { data, error } = await supabaseAdmin.rpc('rpc_utente_elenco_pratiche', {
        p_utente_id: userId,
      });

      if (error) {
        await registraEsito(500);
        return rispostaErroreJson(
          500,
          'ERRORE_PERSISTENZA',
          'Impossibile recuperare l’elenco delle segnalazioni.',
        );
      }

      const righe: RigaPraticaUtenteRpc[] = Array.isArray(data)
        ? (data as RigaPraticaUtenteRpc[])
        : [];

      await registraEsito(200);
      return rispostaOkJson(creaRispostaElencoUtente(righe));
    },
    dipendenze,
  );
}

if (import.meta.main) {
  Deno.serve(creaHandlerListaUtente());
}
