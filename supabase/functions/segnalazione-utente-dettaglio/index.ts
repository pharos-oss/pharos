import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';
import { creaHandlerGetUtente, type DipendenzeEndpointUtente } from '../_shared/utenteEndpoint.ts';
import { creaRispostaDettaglioUtente, type DettaglioPraticaUtenteRpc } from './dettaglio.ts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** RF_GU_06 — cronologia stati e note visibili di una segnalazione propria. */
export function creaHandlerDettaglioUtente(dipendenze: Partial<DipendenzeEndpointUtente> = {}) {
  return creaHandlerGetUtente(
    'segnalazione-utente-dettaglio',
    async ({ req, userId, supabaseAdmin, registraEsito }) => {
      const idPratica = new URL(req.url).searchParams.get('idPratica');
      if (!idPratica || !UUID_REGEX.test(idPratica)) {
        await registraEsito(400);
        return rispostaErroreJson(400, 'RICHIESTA_NON_VALIDA', 'Identificativo pratica non valido.');
      }

      const { data, error } = await supabaseAdmin.rpc('rpc_utente_dettaglio_pratica', {
        p_utente_id: userId,
        p_pratica_id: idPratica,
      });

      if (error?.code === 'P0002') {
        await registraEsito(404);
        return rispostaErroreJson(404, 'NON_TROVATA', 'Segnalazione non trovata.');
      }

      if (error || !data) {
        await registraEsito(500);
        return rispostaErroreJson(
          500,
          'ERRORE_PERSISTENZA',
          'Impossibile recuperare i dettagli della segnalazione.',
        );
      }

      await registraEsito(200);
      return rispostaOkJson(creaRispostaDettaglioUtente(data as DettaglioPraticaUtenteRpc));
    },
    dipendenze,
  );
}

if (import.meta.main) {
  Deno.serve(creaHandlerDettaglioUtente());
}
