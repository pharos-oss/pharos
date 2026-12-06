import { creaHandlerGetCdf } from '../_shared/cdfEndpoint.ts';
import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';

export const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(
  creaHandlerGetCdf('pratiche-cdf-dettaglio', async ({ req, userId, supabaseAdmin, registraEsito }) => {
    const url = new URL(req.url);
    const idPratica = url.searchParams.get('idPratica') ?? '';

    if (!UUID_V4_REGEX.test(idPratica)) {
      return rispostaErroreJson(400, 'ID_PRATICA_NON_VALIDO', 'Identificativo pratica non valido.');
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
    return rispostaOkJson(data);
  }),
);
