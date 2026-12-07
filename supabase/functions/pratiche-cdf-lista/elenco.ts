export interface RigaPraticaRpc {
  id: string;
  codice_pratica: string;
  tipologia: string;
  data_ricezione: string;
  stato_corrente: string;
  key_version_id: string;
  numero_eventi_allegati: number;
}

export interface PraticaCdfRiepilogo {
  id: string;
  codicePratica: string;
  tipologia: string;
  dataRicezione: string;
  statoCorrente: string;
  keyVersionId: string;
  numeroEventiAllegati: number;
}

export interface KpiDashboardCdf {
  nuoveDaPrendereInCarico: number;
  inLavorazione: number;
  inAttesaIntegrazioni: number;
  chiuseAnnoCorrente: number;
}

export interface RispostaElencoCdf {
  pratiche: PraticaCdfRiepilogo[];
  kpi: KpiDashboardCdf;
}

/**
 * Trasforma le righe della RPC `rpc_cdf_elenco_pratiche` nella risposta della
 * dashboard CDF, esponendo esclusivamente metadati non riservati (RF_GCDF_01).
 */
export function creaRispostaElencoCdf(
  righe: RigaPraticaRpc[],
  annoCorrente = new Date().getUTCFullYear(),
): RispostaElencoCdf {
  const pratiche: PraticaCdfRiepilogo[] = righe.map((r) => ({
    id: r.id,
    codicePratica: r.codice_pratica,
    tipologia: r.tipologia,
    dataRicezione: r.data_ricezione,
    statoCorrente: r.stato_corrente,
    keyVersionId: r.key_version_id,
    numeroEventiAllegati: r.numero_eventi_allegati,
  }));

  const kpi: KpiDashboardCdf = {
    nuoveDaPrendereInCarico: righe.filter((p) => p.stato_corrente === 'INVIATA').length,
    inLavorazione: righe.filter(
      (p) => p.stato_corrente === 'PRESA_IN_CARICO' || p.stato_corrente === 'IN_LAVORAZIONE',
    ).length,
    inAttesaIntegrazioni: righe.filter(
      (p) => p.stato_corrente === 'IN_ATTESA_INTEGRAZIONI',
    ).length,
    chiuseAnnoCorrente: righe.filter(
      (p) =>
        p.stato_corrente === 'CHIUSA' &&
        new Date(p.data_ricezione).getUTCFullYear() === annoCorrente,
    ).length,
  };

  return { pratiche, kpi };
}
