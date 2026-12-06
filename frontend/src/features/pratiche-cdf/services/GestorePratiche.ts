import type { IServizioHSM } from '../../../core/crypto/IServizioHSM';
import { servizioHsmPredefinito } from '../../../core/crypto/ServizioHSMKeystoreLocale';
import { invocaEdgeFunctionGet } from '../../../core/supabase/client';
import { SubjectOperazioniPratica } from '../domain/PraticaAuditObserver';
import type {
  AllegatoDecifrato,
  ElencoSegnalazioniCdfRisposta,
  EventoDiarioDecifrato,
  PraticaCifrataDto,
  PraticaDecifrata,
} from '../types/pratica';

export interface ClientEdgeCdf {
  invocaGet<T>(nomeFunzione: string, query?: Record<string, string>): Promise<T>;
}

interface PayloadSegnalazioneInChiaro {
  descrizione: string;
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
    const risposta = await this.edgeClient.invocaGet<ElencoSegnalazioniCdfRisposta>(
      'pratiche-cdf-lista',
    );

    const praticheOrdinate = [...risposta.pratiche].sort((a, b) => {
      if (a.statoCorrente === 'INVIATA' && b.statoCorrente !== 'INVIATA') return -1;
      if (a.statoCorrente !== 'INVIATA' && b.statoCorrente === 'INVIATA') return 1;
      return new Date(b.dataRicezione).getTime() - new Date(a.dataRicezione).getTime();
    });

    return {
      pratiche: praticheOrdinate,
      kpi: risposta.kpi,
    };
  }

  public async ottieniDettPratica(idPratica: string): Promise<PraticaDecifrata> {
    const dto = await this.edgeClient.invocaGet<PraticaCifrataDto>('pratiche-cdf-dettaglio', {
      idPratica,
    });

    try {
      const dekPratica = await this.servizioHsm.unwrapDekPratica(
        dto.dek_cifrata_cdf,
        dto.key_version_id,
      );

      const segnalazioneChiaro =
        await this.servizioHsm.decifraPayloadJson<PayloadSegnalazioneInChiaro>(
          dto.segnalazione.payload_cifrato,
          dto.segnalazione.iv,
          dekPratica,
        );

      const eventiDecifrati: EventoDiarioDecifrato[] = await Promise.all(
        dto.eventi_allegati.map(async (ev) => {
          const contenuto = await this.servizioHsm.decifraPayloadJson<PayloadEventoInChiaro>(
            ev.payload_cifrato,
            ev.iv,
            dekPratica,
          );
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

      eventiDecifrati.sort((a, b) => {
        const tsA = `${a.dataEvento}T${a.oraEvento ?? '00:00:00'}`;
        const tsB = `${b.dataEvento}T${b.oraEvento ?? '00:00:00'}`;
        if (tsA !== tsB) return tsA.localeCompare(tsB);
        return a.dataInserimento.localeCompare(b.dataInserimento);
      });

      const allegatiDecifrati: AllegatoDecifrato[] = await Promise.all(
        dto.allegati.map(async (all) => {
          const meta =
            await this.servizioHsm.decifraPayloadJson<PayloadMetadatiAllegatoInChiaro>(
              all.metadati_cifrati,
              all.iv,
              dekPratica,
            );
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

      const risultato: PraticaDecifrata = {
        auditId: dto.audit_id,
        id: dto.id,
        codicePratica: dto.codice_pratica,
        tipologia: dto.tipologia,
        dataRicezione: dto.data_ricezione,
        dataInvio: dto.segnalazione.data_invio,
        statoCorrente: dto.stato_corrente,
        descrizione: segnalazioneChiaro.descrizione,
        eventiAllegati: eventiDecifrati,
        allegati: allegatiDecifrati,
        cronologiaStati: dto.cronologia_stati.map((s) => ({
          id: s.id,
          stato: s.stato,
          dataTransizione: s.data_transizione,
        })),
      };

      await this.notificaOsservatori({
        idPratica: dto.id,
        codicePratica: dto.codice_pratica,
        azione: 'CONSULTAZIONE_PRATICA',
        statoCorrente: dto.stato_corrente,
        auditIdServer: dto.audit_id,
        timestampIso: new Date().toISOString(),
        esito: 'SUCCESSO',
      });

      return risultato;
    } catch (errore) {
      await this.notificaOsservatori({
        idPratica: dto.id,
        codicePratica: dto.codice_pratica,
        azione: 'CONSULTAZIONE_PRATICA',
        statoCorrente: dto.stato_corrente,
        auditIdServer: dto.audit_id,
        timestampIso: new Date().toISOString(),
        esito: 'ERRORE',
      });
      throw errore;
    }
  }
}

export const gestorePratichePredefinito = new GestorePratiche();
