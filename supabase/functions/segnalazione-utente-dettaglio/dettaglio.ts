export interface DettaglioPraticaUtenteRpc {
  id: string;
  codice_pratica: string;
  tipologia: string;
  stato_corrente: string;
  sola_lettura: boolean;
  data_invio: string;
  numero_allegati: number;
  dek_cifrata_utente: string | null;
  iv_dek_utente: string | null;
  cronologia_stati: Array<{ id: string; stato: string; data_transizione: string }>;
  note_visibili: Array<{
    id: string;
    payload_cifrato: string;
    iv: string;
    versione_algoritmo: string;
    data_inserimento: string;
  }>;
  esito_pratica?: {
    id: string;
    esito: string;
    nota_conclusiva_cifrata: string | null;
    iv: string | null;
    versione_algoritmo: string;
    data_chiusura: string;
  } | null;
}

/** Mappa il JSON della RPC nel contratto camelCase; note ed esito restano cifrati. */
export function creaRispostaDettaglioUtente(d: DettaglioPraticaUtenteRpc) {
  return {
    id: d.id,
    codicePratica: d.codice_pratica,
    tipologia: d.tipologia,
    statoCorrente: d.stato_corrente,
    solaLettura: d.sola_lettura,
    dataInvio: d.data_invio,
    numeroAllegati: d.numero_allegati,
    dekCifrataUtente: d.dek_cifrata_utente,
    ivDekUtente: d.iv_dek_utente,
    cronologiaStati: (d.cronologia_stati ?? []).map((s) => ({
      id: s.id,
      stato: s.stato,
      dataTransizione: s.data_transizione,
    })),
    noteVisibili: (d.note_visibili ?? []).map((n) => ({
      id: n.id,
      payloadCifrato: n.payload_cifrato,
      iv: n.iv,
      versioneAlgoritmo: n.versione_algoritmo,
      dataInserimento: n.data_inserimento,
    })),
    esitoPratica: d.esito_pratica
      ? {
          id: d.esito_pratica.id,
          esito: d.esito_pratica.esito,
          notaConclusivaCifrata: d.esito_pratica.nota_conclusiva_cifrata,
          iv: d.esito_pratica.iv,
          versioneAlgoritmo: d.esito_pratica.versione_algoritmo,
          dataChiusura: d.esito_pratica.data_chiusura,
        }
      : null,
  };
}
