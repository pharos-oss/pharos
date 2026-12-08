import {
  creaHandlerGetCdf,
  type DipendenzeEndpointCdf,
} from '../_shared/cdfEndpoint.ts';
import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';

export const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function creaHandlerDettaglioCdf(dipendenze: Partial<DipendenzeEndpointCdf> = {}) {
  return creaHandlerGetCdf(
    'pratiche-cdf-dettaglio',
    async ({ req, userId, supabaseAdmin, registraEsito }) => {
      const url = new URL(req.url);
      const idPratica = url.searchParams.get('idPratica') ?? '';

      if (!UUID_V4_REGEX.test(idPratica)) {
        await registraEsito(400);
        return rispostaErroreJson(400, 'ID_PRATICA_NON_VALIDO', 'Identificativo pratica non valido.');
      }

      // Lettura senza effetti collaterali PRIMA della consultazione auditata: se fallisce non
      // resta una voce di audit SUCCESSO per una risposta che l'utente non ha ricevuto.
      const { data: integrazioni, error: erroreIntegrazioni } = await supabaseAdmin.rpc(
        'rpc_cdf_consulta_integrazioni',
        { p_cdf_id: userId, p_pratica_id: idPratica },
      );
      // P0002: pratica non ancora assegnata a questo CDF (es. appena inviata): non ha integrazioni
      // e l'esito (consultazione o 404) è deciso dalla RPC auditata qui sotto.
      if (erroreIntegrazioni && erroreIntegrazioni.code !== 'P0002') {
        await registraEsito(500);
        return rispostaErroreJson(
          500,
          'ERRORE_CONSULTAZIONE_INTEGRAZIONI',
          'Impossibile recuperare le integrazioni cifrate della pratica.',
        );
      }

      const { data, error } = await supabaseAdmin.rpc('rpc_cdf_consulta_pratica', {
        p_cdf_id: userId,
        p_pratica_id: idPratica,
      });

      if (error) {
        const isNotFound = error.code === 'P0002';
        const status = isNotFound ? 404 : 500;
        await registraEsito(status);
        return rispostaErroreJson(
          status,
          isNotFound ? 'PRATICA_NON_TROVATA' : 'ERRORE_AUDIT_O_PERSISTENZA',
          isNotFound
            ? 'Pratica non trovata o non accessibile.'
            : 'Impossibile completare la consultazione auditata della pratica.',
        );
      }

      await registraEsito(200);
      return rispostaOkJson({
        ...(data as Record<string, unknown>),
        integrazioni: Array.isArray(integrazioni) ? integrazioni : [],
      });
    },
    dipendenze,
  );
}

if (import.meta.main) {
  Deno.serve(creaHandlerDettaglioCdf());
}
