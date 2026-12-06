import { creaHandlerGetCdf } from '../_shared/cdfEndpoint.ts';
import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';

interface RigaPraticaRpc {
  id: string;
  codice_pratica: string;
  tipologia: string;
  data_ricezione: string;
  stato_corrente: string;
  key_version_id: string;
  numero_eventi_allegati: number;
}

Deno.serve(
  creaHandlerGetCdf('pratiche-cdf-lista', async ({ userId, supabaseAdmin, registraEsito }) => {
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
    const annoCorrente = new Date().getUTCFullYear();

    const pratiche = righe.map((r) => ({
      id: r.id,
      codicePratica: r.codice_pratica,
      tipologia: r.tipologia,
      dataRicezione: r.data_ricezione,
      statoCorrente: r.stato_corrente,
      keyVersionId: r.key_version_id,
      numeroEventiAllegati: r.numero_eventi_allegati,
    }));

    const kpi = {
      nuoveDaPrendereInCarico: righe.filter((p) => p.stato_corrente === 'INVIATA').length,
      inLavorazione: righe.filter(
        (p) => p.stato_corrente === 'PRESA_IN_CARICO' || p.stato_corrente === 'IN_LAVORAZIONE',
      ).length,
      inAttesaIntegrazioni: righe.filter((p) => p.stato_corrente === 'IN_ATTESA_INTEGRAZIONI').length,
      chiuseAnnoCorrente: righe.filter(
        (p) =>
          p.stato_corrente === 'CHIUSA' &&
          new Date(p.data_ricezione).getUTCFullYear() === annoCorrente,
      ).length,
    };

    await registraEsito(200);
    return rispostaOkJson({ pratiche, kpi });
  }),
);
