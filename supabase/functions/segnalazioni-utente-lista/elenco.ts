export interface RigaPraticaUtenteRpc {
  id: string;
  codice_pratica: string;
  tipologia: string;
  stato_corrente: string;
  sola_lettura: boolean;
  data_invio: string;
  ultimo_aggiornamento: string;
}

export interface PraticaUtenteElencoDto {
  id: string;
  codicePratica: string;
  tipologia: string;
  statoCorrente: string;
  solaLettura: boolean;
  dataInvio: string;
  ultimoAggiornamento: string;
}

/** Mappa le righe della RPC nel contratto camelCase; espone solo metadati non riservati. */
export function creaRispostaElencoUtente(righe: RigaPraticaUtenteRpc[]): {
  pratiche: PraticaUtenteElencoDto[];
} {
  return {
    pratiche: righe.map((r) => ({
      id: r.id,
      codicePratica: r.codice_pratica,
      tipologia: r.tipologia,
      statoCorrente: r.stato_corrente,
      solaLettura: r.sola_lettura,
      dataInvio: r.data_invio,
      ultimoAggiornamento: r.ultimo_aggiornamento,
    })),
  };
}
