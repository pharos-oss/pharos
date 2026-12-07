import { getSupabaseClient } from '../../../core/supabase/client';
import { SubjectOperazioniPratica } from '../domain/PraticaAuditObserver';
import { etichettaTipologia } from '../domain/etichetteTipologia';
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

interface AllegatoInChiaro {
  id: string;
  nomeFile: string;
  mimeType: string;
  dimensioneBytes: number;
}

interface EventoDiarioInChiaro {
  id: string;
  dataEvento: string;
  oraEvento?: string | null;
  titolo?: string;
  luogo: string;
  descrizione: string;
  allegati?: AllegatoInChiaro[];
}

/**
 * Contenuto in chiaro della segnalazione cifrata E2EE dal client utente
 * (`ContenutoSegnalazioneE2EEInChiaro` della feature Segnalazione).
 */
interface PayloadSegnalazioneInChiaro {
  titolo?: string;
  descrizione: string;
  triageIa?: string | null;
  eventiDiario?: EventoDiarioInChiaro[];
  allegatiAggiuntivi?: AllegatoInChiaro[];
}

const clientEdgePredefinito: ClientEdgeCdf = {
  invocaGet: invocaEdgeFunctionGet,
};

function mappaAllegato(
  allegato: AllegatoInChiaro,
  eventoDiarioId: string | null,
): AllegatoDecifrato {
  return {
    id: allegato.id,
    eventoDiarioId,
    nomeFile: allegato.nomeFile,
    formato: allegato.mimeType,
    dimensioneByte: allegato.dimensioneBytes,
  };
}

function mappaEvento(evento: EventoDiarioInChiaro): EventoDiarioDecifrato {
  return {
    id: evento.id,
    dataEvento: evento.dataEvento,
    oraEvento: evento.oraEvento ?? null,
    titolo: evento.titolo ?? null,
    luogo: evento.luogo,
    descrizione: evento.descrizione,
    allegati: (evento.allegati ?? []).map((a) => mappaAllegato(a, evento.id)),
  };
}

function ordinaCronologicamente(eventi: EventoDiarioDecifrato[]): EventoDiarioDecifrato[] {
  const chiave = (e: EventoDiarioDecifrato) => `${e.dataEvento}T${e.oraEvento ?? '00:00'}`;
  return [...eventi].sort((a, b) => chiave(a).localeCompare(chiave(b)) || a.id.localeCompare(b.id));
}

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
    const praticheOrdinate = pratiche
      .map((p) => ({ ...p, tipologia: etichettaTipologia(p.tipologia) }))
      .sort((a, b) => {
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

  /**
   * Il server restituisce un solo payload E2EE: descrizione, eventi del diario inclusi e
   * metadati degli allegati si leggono esclusivamente dopo la decifratura lato CDF.
   */
  private async decifraPratica(dto: PraticaCifrataDto): Promise<PraticaDecifrata> {
    const dekPratica = await this.servizioHsm.unwrapDekPratica({
      dekCifrataBase64: dto.dek_cifrata_cdf,
      keyVersionId: dto.key_version_id,
    });

    const contenuto = await this.servizioHsm.decifraPayloadJson<PayloadSegnalazioneInChiaro>({
      payloadCifratoBase64: dto.segnalazione.payload_cifrato,
      ivBase64: dto.segnalazione.iv,
      dekPratica,
    });

    const eventiAllegati = ordinaCronologicamente((contenuto.eventiDiario ?? []).map(mappaEvento));
    const allegati: AllegatoDecifrato[] = [
      ...eventiAllegati.flatMap((e) => e.allegati),
      ...(contenuto.allegatiAggiuntivi ?? []).map((a) => mappaAllegato(a, null)),
    ];

    return {
      auditId: dto.audit_id,
      id: dto.id,
      codicePratica: dto.codice_pratica,
      tipologia: etichettaTipologia(dto.tipologia),
      dataRicezione: dto.data_ricezione,
      dataInvio: dto.segnalazione.data_invio,
      statoCorrente: dto.stato_corrente,
      descrizione: contenuto.descrizione,
      triageIa: contenuto.triageIa ?? null,
      eventiAllegati,
      allegati,
      cronologiaStati: dto.cronologia_stati.map((s) => ({
        id: s.id,
        stato: s.stato,
        dataTransizione: s.data_transizione,
      })),
    };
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
