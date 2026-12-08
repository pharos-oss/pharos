import { getSupabaseClient } from '../../../core/supabase/client';
import { SubjectOperazioniPratica } from '../domain/PraticaAuditObserver';
import { etichettaTipologia } from '../domain/etichetteTipologia';
import { servizioHsmPredefinito } from './ServizioHSMKeystoreLocale';
import { decifraNoteCdf } from './noteCdf';
import { ErrorePresaInCarico } from '../types/pratica';
import { ErroreChiusuraPratica, ErrorePresaInCarico } from '../types/pratica';
import { ottieniStatoPratica } from '../domain/StatoPraticaState';
import { richiedeNotaConclusivaObbligatoria } from '../domain/esitoPratica';
import type {
  AllegatoDecifrato,
  CodiceErroreChiusuraPratica,
  CodiceErrorePresaInCarico,
  ElencoSegnalazioniCdfRisposta,
  EsitoPraticaDecifrato,
  EventoDiarioDecifrato,
  IServizioHSM,
  PraticaCifrataDto,
  PraticaDecifrata,
  RichiestaChiusuraPratica,
  RispostaChiusuraPraticaDTO,
  RispostaPresaInCaricoDTO,
  StatoPraticaCodice,
} from '../types/pratica';

export interface ClientEdgeCdf {
  invocaGet<T>(nomeFunzione: string, query?: Record<string, string>): Promise<T>;
  invocaPost<T>(nomeFunzione: string, body: unknown): Promise<T>;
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

const CODICI_ERRORE_SERVER_NOTI: ReadonlySet<CodiceErrorePresaInCarico> = new Set([
  'PRATICA_GIA_PRESA_IN_CARICO',
  'PRATICA_SOLA_LETTURA',
  'TRANSIZIONE_NON_VALIDA',
  'PAYLOAD_NON_VALIDO',
  'ID_PRATICA_NON_VALIDO',
  'TOKEN_MANCANTE',
  'SESSIONE_NON_VALIDA',
  'RUOLO_NON_AUTORIZZATO',
  'MFA_RICHIESTA',
  'PRATICA_NON_TROVATA',
  'METODO_NON_CONSENTITO',
  'ERRORE_AUDIT_O_PERSISTENZA',
  'ERRORE_INTERNO',
]);

function isCodiceErroreNoto(valore: string | undefined): valore is CodiceErrorePresaInCarico {
  return typeof valore === 'string' && CODICI_ERRORE_SERVER_NOTI.has(valore as CodiceErrorePresaInCarico);
}

const CODICI_ERRORE_CHIUSURA_NOTI: ReadonlySet<CodiceErroreChiusuraPratica> = new Set([
  'ESITO_NON_SELEZIONATO',
  'ESITO_NON_VALIDO',
  'NOTA_OBBLIGATORIA_NON_PROCEDIBILE',
  'PAYLOAD_NOTA_NON_VALIDO',
  'PRATICA_SOLA_LETTURA',
  'PRATICA_NON_PRESA_IN_CARICO',
  'PRATICA_ASSEGNATA_ALTRO_CDF',
  'CHIAVE_PRATICA_NON_DISPONIBILE',
  'PAYLOAD_NON_VALIDO',
  'ID_PRATICA_NON_VALIDO',
  'TOKEN_MANCANTE',
  'SESSIONE_NON_VALIDA',
  'RUOLO_NON_AUTORIZZATO',
  'MFA_RICHIESTA',
  'PRATICA_NON_TROVATA',
  'METODO_NON_CONSENTITO',
  'ERRORE_AUDIT_O_PERSISTENZA',
  'ERRORE_INTERNO',
]);

function isCodiceErroreChiusuraNoto(valore: string | undefined): valore is CodiceErroreChiusuraPratica {
  return (
    typeof valore === 'string' &&
    CODICI_ERRORE_CHIUSURA_NOTI.has(valore as CodiceErroreChiusuraPratica)
  );
}

export async function invocaEdgeFunctionPost<T>(
  nomeFunzione: string,
  body: unknown,
): Promise<T> {
  const { data, error } = await getSupabaseClient().functions.invoke<T>(nomeFunzione, {
    method: 'POST',
    body: body as Record<string, unknown>,
  });

  if (error) {
    const risposta = (error as { context?: Response }).context;
    if (risposta && typeof risposta.json === 'function') {
      const payload = (await risposta.json().catch(() => null)) as {
        codice?: string;
        messaggio?: string;
      } | null;

      if (payload && (payload.codice || payload.messaggio)) {
        if (nomeFunzione === 'pratica-chiudi') {
          const codice: CodiceErroreChiusuraPratica = isCodiceErroreChiusuraNoto(payload.codice)
            ? payload.codice
            : 'ERRORE_INTERNO';
          throw new ErroreChiusuraPratica({
            codice,
            messaggio: payload.messaggio ?? 'Impossibile completare la chiusura della pratica.',
            status: risposta.status,
            cause: error,
          });
        }
        const codice: CodiceErrorePresaInCarico = isCodiceErroreNoto(payload.codice)
          ? payload.codice
          : 'ERRORE_INTERNO';
        throw new ErrorePresaInCarico({
          codice,
          messaggio: payload.messaggio ?? 'Impossibile completare l’operazione richiesta.',
          status: risposta.status,
          cause: error,
        });
      }
    }
    throw error;
  }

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

interface PayloadIntegrazioneInChiaro {
  notaEsplicativa: string;
  eventiDiario: EventoDiarioInChiaro[];
  nuoviAllegati: AllegatoInChiaro[];
}

const clientEdgePredefinito: ClientEdgeCdf = {
  invocaGet: invocaEdgeFunctionGet,
  invocaPost: invocaEdgeFunctionPost,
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
/** Errori HSM per cui il fascicolo già scaricato può essere decifrato dopo uno sblocco. */
const CODICI_DECIFRATURA_RIPROVABILE = new Set(['KEYSTORE_NON_SBLOCCATO', 'VERSIONE_CHIAVE_NON_DISPONIBILE']);

export class GestorePratiche extends SubjectOperazioniPratica {
  /**
   * Fascicoli cifrati già scaricati (e quindi già registrati nell'Audit Log) in attesa che il CDF
   * sblocchi la chiave: evita una seconda consultazione auditata alla stessa apertura.
   */
  private readonly fascicoliInAttesaDiSblocco = new Map<string, PraticaCifrataDto>();
  /**
   * Metadati di wrapping della DEK_Pratica già cifrati per le pratiche aperte:
   * consente di decifrare on-demand la DEK tramite IServizioHSM per cifrare la nota conclusiva
   * senza mai trattenere chiavi simmetriche in chiaro fuori dal modulo HSM.
   */
  private readonly chiaviPratiche = new Map<string, { dekCifrataBase64: string; keyVersionId: string }>();

  constructor(
    private readonly edgeClient: ClientEdgeCdf = clientEdgePredefinito,
    private readonly servizioHsm: IServizioHSM = servizioHsmPredefinito,
  ) {
    super();
  }

  public async prendiInCarico(
    idPratica: string,
    statoAttuale?: StatoPraticaCodice,
  ): Promise<RispostaPresaInCaricoDTO> {
    if (!idPratica) {
      throw new ErrorePresaInCarico({
        codice: 'TRANSIZIONE_NON_VALIDA',
        messaggio: 'Identificativo della pratica mancante.',
      });
    }

    if (statoAttuale && !ottieniStatoPratica(statoAttuale).puoTransitareVerso('PRESA_IN_CARICO')) {
      throw new ErrorePresaInCarico({
        codice: ottieniStatoPratica(statoAttuale).isSolaLettura
          ? 'PRATICA_SOLA_LETTURA'
          : 'PRATICA_GIA_PRESA_IN_CARICO',
        messaggio: ottieniStatoPratica(statoAttuale).isSolaLettura
          ? 'Operazione non consentita: la pratica è chiusa o archiviata (sola lettura).'
          : 'Operazione non consentita: la pratica non è più nello stato Inviata.',
      });
    }

    try {
      const risposta = await this.edgeClient.invocaPost<RispostaPresaInCaricoDTO>(
        'pratica-prendi-in-carico',
        { idPratica },
      );

      await this.notificaOsservatori({
        idPratica: risposta.idPratica,
        codicePratica: risposta.codicePratica,
        azione: 'PRESA_IN_CARICO',
        statoCorrente: risposta.statoCorrente,
        auditIdServer: risposta.auditId,
        timestampIso: risposta.dataTransizione,
        esito: 'SUCCESSO',
      });

      return risposta;
    } catch (errore) {
      await this.notificaOsservatori({
        idPratica,
        azione: 'PRESA_IN_CARICO',
        statoCorrente: statoAttuale,
        timestampIso: new Date().toISOString(),
        esito: 'ERRORE',
      });
      throw errore;
    }
  }

  public async chiudiPratica(
    richiesta: RichiestaChiusuraPratica,
  ): Promise<RispostaChiusuraPraticaDTO> {
    const { idPratica, esito, statoAttuale } = richiesta;
    if (!idPratica) {
      throw new ErroreChiusuraPratica({
        codice: 'ID_PRATICA_NON_VALIDO',
        messaggio: 'Identificativo della pratica mancante.',
      });
    }

    if (statoAttuale && !ottieniStatoPratica(statoAttuale).puoTransitareVerso('CHIUSA')) {
      const solaLettura = ottieniStatoPratica(statoAttuale).isSolaLettura;
      throw new ErroreChiusuraPratica({
        codice: solaLettura ? 'PRATICA_SOLA_LETTURA' : 'PRATICA_NON_PRESA_IN_CARICO',
        messaggio: solaLettura
          ? 'Operazione non consentita: la pratica è già chiusa o archiviata (sola lettura).'
          : 'Operazione non consentita: la pratica deve essere presa in carico prima della chiusura.',
      });
    }

    if (!esito) {
      throw new ErroreChiusuraPratica({
        codice: 'ESITO_NON_SELEZIONATO',
        messaggio: 'Selezionare un esito finale prima di chiudere la pratica.',
      });
    }

    const notaPulita = richiesta.notaConclusiva?.trim() ?? '';
    if (richiedeNotaConclusivaObbligatoria(esito) && !notaPulita) {
      throw new ErroreChiusuraPratica({
        codice: 'NOTA_OBBLIGATORIA_NON_PROCEDIBILE',
        messaggio: 'Per l’esito "Non procedibile" è obbligatorio inserire una nota conclusiva motivata.',
      });
    }

    let notaConclusivaCifrata: string | null = null;
    let iv: string | null = null;
    let versioneAlgoritmo: string | undefined;

    if (notaPulita.length > 0) {
      const chiavePratica = this.chiaviPratiche.get(idPratica);
      if (!chiavePratica) {
        throw new ErroreChiusuraPratica({
          codice: 'CHIAVE_PRATICA_NON_DISPONIBILE',
          messaggio: 'Chiave crittografica della pratica non disponibile: ricarica il fascicolo e riprova.',
        });
      }

      const dekPratica = await this.servizioHsm.unwrapDekPratica(chiavePratica);
      const cifrata = await this.servizioHsm.cifraPayloadJson({
        payload: { testo: notaPulita },
        dekPratica,
      });
      notaConclusivaCifrata = cifrata.payloadCifratoBase64;
      iv = cifrata.ivBase64;
      versioneAlgoritmo = cifrata.versioneAlgoritmo;
    }

    try {
      const risposta = await this.edgeClient.invocaPost<RispostaChiusuraPraticaDTO>(
        'pratica-chiudi',
        {
          idPratica,
          esito,
          ...(notaConclusivaCifrata !== null ? { notaConclusivaCifrata, iv, versioneAlgoritmo } : {}),
        },
      );

      await this.notificaOsservatori({
        idPratica: risposta.idPratica,
        codicePratica: risposta.codicePratica,
        azione: 'CHIUSURA_PRATICA',
        statoCorrente: risposta.statoCorrente,
        auditIdServer: risposta.auditId,
        timestampIso: risposta.dataChiusura,
        esito: 'SUCCESSO',
      });

      return risposta;
    } catch (errore) {
      await this.notificaOsservatori({
        idPratica,
        azione: 'CHIUSURA_PRATICA',
        statoCorrente: statoAttuale,
        timestampIso: new Date().toISOString(),
        esito: 'ERRORE',
      });
      throw errore;
    }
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

    this.fascicoliInAttesaDiSblocco.delete(idPratica);
    const dto = await this.edgeClient.invocaGet<PraticaCifrataDto>('pratiche-cdf-dettaglio', {
      idPratica,
    });

    return this.decifraEdAudita(dto);
  }

  /**
   * Riprova la decifratura dopo lo sblocco del keystore riutilizzando il fascicolo già scaricato:
   * non richiama l'Edge Function, quindi l'apertura produce una sola voce di Audit Log.
   * Se non c'è un fascicolo in attesa, equivale a una nuova apertura.
   */
  public async riprovaDecifratura(idPratica: string): Promise<PraticaDecifrata> {
    const dto = this.fascicoliInAttesaDiSblocco.get(idPratica);
    if (!dto) {
      return this.ottieniDettPratica(idPratica);
    }
    return this.decifraEdAudita(dto);
  }

  private async decifraEdAudita(dto: PraticaCifrataDto): Promise<PraticaDecifrata> {
    try {
      const risultato = await this.decifraPratica(dto);
      this.fascicoliInAttesaDiSblocco.delete(dto.id);
      await this.notificaConsultazione(dto, 'SUCCESSO');
      return risultato;
    } catch (errore) {
      if (this.isDecifraturaRiprovabile(errore)) {
        this.fascicoliInAttesaDiSblocco.set(dto.id, dto);
      } else {
        this.fascicoliInAttesaDiSblocco.delete(dto.id);
      }
      await this.notificaConsultazione(dto, 'ERRORE');
      throw errore;
    }
  }

  private isDecifraturaRiprovabile(errore: unknown): boolean {
    const codice = (errore as { codice?: string } | null)?.codice;
    return typeof codice === 'string' && CODICI_DECIFRATURA_RIPROVABILE.has(codice);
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

    this.chiaviPratiche.set(dto.id, {
      dekCifrataBase64: dto.dek_cifrata_cdf,
      keyVersionId: dto.key_version_id,
    });

    const contenuto = await this.servizioHsm.decifraPayloadJson<PayloadSegnalazioneInChiaro>({
      payloadCifratoBase64: dto.segnalazione.payload_cifrato,
      ivBase64: dto.segnalazione.iv,
      dekPratica,
    });

    let esitoPratica: EsitoPraticaDecifrato | null = null;
    if (dto.esito_pratica) {
      let notaConclusiva: string | null = null;
      if (dto.esito_pratica.nota_conclusiva_cifrata && dto.esito_pratica.iv) {
        const notaDecifrata = await this.servizioHsm.decifraPayloadJson<{ testo?: string }>({
          payloadCifratoBase64: dto.esito_pratica.nota_conclusiva_cifrata,
          ivBase64: dto.esito_pratica.iv,
          dekPratica,
        });
        notaConclusiva = typeof notaDecifrata.testo === 'string' ? notaDecifrata.testo : null;
      }
      esitoPratica = {
        id: dto.esito_pratica.id,
        esito: dto.esito_pratica.esito,
        notaConclusiva,
        dataChiusura: dto.esito_pratica.data_chiusura,
      };
    }

    const eventiAllegati = ordinaCronologicamente((contenuto.eventiDiario ?? []).map(mappaEvento));
    const allegati: AllegatoDecifrato[] = [
      ...eventiAllegati.flatMap((e) => e.allegati),
      ...(contenuto.allegatiAggiuntivi ?? []).map((a) => mappaAllegato(a, null)),
    ];
    const integrazioni = await Promise.all(
      dto.integrazioni.map(async (integrazione) => {
        const dekIntegrazione = await this.servizioHsm.unwrapDekPratica({
          dekCifrataBase64: integrazione.dek_cifrata_cdf,
          keyVersionId: integrazione.key_version_id,
        });
        const contenutoIntegrazione = await this.servizioHsm.decifraPayloadJson<PayloadIntegrazioneInChiaro>({
          payloadCifratoBase64: integrazione.payload_cifrato,
          ivBase64: integrazione.iv,
          dekPratica: dekIntegrazione,
        });
        const eventi = (contenutoIntegrazione.eventiDiario ?? []).map(mappaEvento);
        return {
          id: integrazione.id,
          dataInvio: integrazione.data_invio,
          notaEsplicativa: contenutoIntegrazione.notaEsplicativa,
          eventiDiario: ordinaCronologicamente(eventi),
          allegati: (contenutoIntegrazione.nuoviAllegati ?? []).map((allegato) =>
            mappaAllegato(allegato, null),
          ),
        };
      }),
    );

    return {
      auditId: dto.audit_id,
      id: dto.id,
      codicePratica: dto.codice_pratica,
      tipologia: etichettaTipologia(dto.tipologia),
      dataRicezione: dto.data_ricezione,
      dataInvio: dto.segnalazione.data_invio,
      statoCorrente: dto.stato_corrente,
      solaLettura: dto.sola_lettura ?? ottieniStatoPratica(dto.stato_corrente).isSolaLettura,
      descrizione: contenuto.descrizione,
      triageIa: contenuto.triageIa ?? null,
      eventiAllegati,
      allegati,
      integrazioni,
      cronologiaStati: dto.cronologia_stati.map((s) => ({
        id: s.id,
        stato: s.stato,
        dataTransizione: s.data_transizione,
      })),
      noteCdf: await decifraNoteCdf(this.servizioHsm, dekPratica, dto.note_cdf ?? []),
      dekCifrataCdf: dto.dek_cifrata_cdf,
      keyVersionId: dto.key_version_id,
      esitoPratica,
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
