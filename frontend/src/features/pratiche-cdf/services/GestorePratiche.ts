import { getSupabaseClient } from '../../../core/supabase/client';
import { SubjectOperazioniPratica } from '../domain/PraticaAuditObserver';
import { servizioHsmPredefinito } from './ServizioHSMKeystoreLocale';
import type {
  AllegatoDecifrato,
  ElencoSegnalazioniCdfRisposta,
  EventoDiarioDecifrato,
  IServizioHSM,
  PraticaCifrataDto,
  PraticaDecifrata,
} from '../types/pratica';

export interface ClientEdgeCdf {
  invocaGet<T>(nomeFunzione: string, query?: Record<string, string>): Promise<T>;
}

/**
 * Invoca una Supabase Edge Function in GET tramite il client condiviso (`getSupabaseClient`).
 */
export async function invocaEdgeFunctionGet<T>(
  nomeFunzione: string,
  query?: Record<string, string>,
): Promise<T> {
  const queryString = query ? `?${new URLSearchParams(query).toString()}` : '';
  const { data, error } = await getSupabaseClient().functions.invoke<T>(
    `${nomeFunzione}${queryString}`,
    { method: 'GET' },
  );
  if (error) throw error;
  if (data === null) throw new Error(`Risposta vuota dall'Edge Function ${nomeFunzione}.`);
  return data;
}

interface PayloadSegnalazioneInChiaro {
  descrizione: string;
  triageIa?: string | null;
}

interface PayloadEventoInChiaro {
  luogo: string;
  descrizione: string;
}

interface PayloadMetadatiAllegatoInChiaro {
  nomeFile: string;
  formato: string;
}

const clientEdgePredefinito: ClientEdgeCdf = {
  invocaGet: invocaEdgeFunctionGet,
};

/**
 * Control del sottosistema Gestione CDF (MO_GCDF) — SDD_Pharos / RAD §5.3.2.
 * Coordina recupero metadati, consultazione auditata, decifratura client-side
 * tramite IServizioHSM e ordinamento cronologico delle evidenze (RF_GCDF_01, RF_GCDF_03).
 */
export class GestorePratiche extends SubjectOperazioniPratica {
  constructor(
    private readonly edgeClient: ClientEdgeCdf = clientEdgePredefinito,
    private readonly servizioHsm: IServizioHSM = servizioHsmPredefinito,
  ) {
    super();
  }

  public async ottieniElencoSegnalazioni(): Promise<ElencoSegnalazioniCdfRisposta> {
    let risposta: ElencoSegnalazioniCdfRisposta;
    try {
      risposta = await this.edgeClient.invocaGet<ElencoSegnalazioniCdfRisposta>(
        'pratiche-cdf-lista',
      );
    } catch (errore) {
      await this.notificaOsservatori({
        azione: 'CONSULTAZIONE_ELENCO',
        timestampIso: new Date().toISOString(),
        esito: 'ERRORE',
      });
      throw errore;
    }

    const pratiche = Array.isArray(risposta.pratiche) ? risposta.pratiche : [];
    const praticheOrdinate = [...pratiche].sort((a, b) => {
      if (a.statoCorrente === 'INVIATA' && b.statoCorrente !== 'INVIATA') return -1;
      if (a.statoCorrente !== 'INVIATA' && b.statoCorrente === 'INVIATA') return 1;
      return new Date(b.dataRicezione).getTime() - new Date(a.dataRicezione).getTime();
    });

    await this.notificaOsservatori({
      azione: 'CONSULTAZIONE_ELENCO',
      timestampIso: new Date().toISOString(),
      esito: 'SUCCESSO',
    });

    return {
      pratiche: praticheOrdinate,
      kpi: risposta.kpi,
    };
  }

  public async ottieniDettPratica(idPratica: string): Promise<PraticaDecifrata> {
    if (!idPratica) {
      throw new Error('Identificativo della pratica mancante.');
    }

    const dto = await this.edgeClient.invocaGet<PraticaCifrataDto>('pratiche-cdf-dettaglio', {
      idPratica,
    });

    try {
      const risultato = await this.decifraPratica(dto);
      await this.notificaConsultazione(dto, 'SUCCESSO');
      return risultato;
    } catch (errore) {
      await this.notificaConsultazione(dto, 'ERRORE');
      throw errore;
    }
  }

  private async decifraPratica(dto: PraticaCifrataDto): Promise<PraticaDecifrata> {
    const dekPratica = await this.servizioHsm.unwrapDekPratica({
      dekCifrataBase64: dto.dek_cifrata_cdf,
      keyVersionId: dto.key_version_id,
    });

    const [segnalazioneChiaro, eventiAllegati, allegati] = await Promise.all([
      this.servizioHsm.decifraPayloadJson<PayloadSegnalazioneInChiaro>({
        payloadCifratoBase64: dto.segnalazione.payload_cifrato,
        ivBase64: dto.segnalazione.iv,
        dekPratica,
      }),
      this.decifraEOrdinaEventi(dto.eventi_allegati, dekPratica),
      this.decifraAllegati(dto.allegati, dekPratica),
    ]);

    return {
      auditId: dto.audit_id,
      id: dto.id,
      codicePratica: dto.codice_pratica,
      tipologia: dto.tipologia,
      dataRicezione: dto.data_ricezione,
      dataInvio: dto.segnalazione.data_invio,
      statoCorrente: dto.stato_corrente,
      descrizione: segnalazioneChiaro.descrizione,
      triageIa: segnalazioneChiaro.triageIa ?? null,
      eventiAllegati,
      allegati,
      cronologiaStati: dto.cronologia_stati.map((s) => ({
        id: s.id,
        stato: s.stato,
        dataTransizione: s.data_transizione,
      })),
    };
  }

  private async decifraEOrdinaEventi(
    eventi: PraticaCifrataDto['eventi_allegati'],
    dekPratica: CryptoKey,
  ): Promise<EventoDiarioDecifrato[]> {
    const eventiDecifrati = await Promise.all(
      eventi.map(async (ev) => {
        const contenuto = await this.servizioHsm.decifraPayloadJson<PayloadEventoInChiaro>({
          payloadCifratoBase64: ev.payload_cifrato,
          ivBase64: ev.iv,
          dekPratica,
        });
        return {
          id: ev.id,
          dataEvento: ev.data_evento,
          oraEvento: ev.ora_evento,
          dataInserimento: ev.data_inserimento,
          luogo: contenuto.luogo,
          descrizione: contenuto.descrizione,
        };
      }),
    );

    return eventiDecifrati.sort((a, b) => {
      const tsA = `${a.dataEvento}T${a.oraEvento ?? '00:00:00'}`;
      const tsB = `${b.dataEvento}T${b.oraEvento ?? '00:00:00'}`;
      if (tsA !== tsB) return tsA.localeCompare(tsB);
      return a.dataInserimento.localeCompare(b.dataInserimento);
    });
  }

  private async decifraAllegati(
    allegati: PraticaCifrataDto['allegati'],
    dekPratica: CryptoKey,
  ): Promise<AllegatoDecifrato[]> {
    return Promise.all(
      allegati.map(async (all) => {
        const meta = await this.servizioHsm.decifraPayloadJson<PayloadMetadatiAllegatoInChiaro>({
          payloadCifratoBase64: all.metadati_cifrati,
          ivBase64: all.iv,
          dekPratica,
        });
        return {
          id: all.id,
          eventoDiarioId: all.evento_diario_id,
          storageObjectKey: all.storage_object_key,
          nomeFile: meta.nomeFile,
          formato: meta.formato,
          dimensioneByte: all.dimensione_byte,
          creatoIl: all.creato_il,
        };
      }),
    );
  }

  private notificaConsultazione(
    dto: PraticaCifrataDto,
    esito: 'SUCCESSO' | 'ERRORE',
  ): Promise<void> {
    return this.notificaOsservatori({
      idPratica: dto.id,
      codicePratica: dto.codice_pratica,
      azione: 'CONSULTAZIONE_PRATICA',
      statoCorrente: dto.stato_corrente,
      auditIdServer: dto.audit_id,
      timestampIso: new Date().toISOString(),
      esito,
    });
  }
}

export const gestorePratichePredefinito = new GestorePratiche();
