import {
  EventoTransizioneInvio,
  GestoreStatoSegnalazione,
} from '../domain/GestoreStatoSegnalazione';
import {
  validaComposizioneSegnalazione,
  validaTipologia,
} from '../domain/ValidatoreSegnalazione';
import { GestoreCifraturaClient } from '../security/GestoreCifraturaClient';
import { ArchivioOfflineLocale } from '../storage/ArchivioOfflineLocale';
import {
  CodiceErroreInvio,
  StatoPratica,
  StatoSegnalazione,
  err,
  ok,
  type Allegato,
  type Base64String,
  type BozzaSegnalazioneLocale,
  type ComponenteAccademica,
  type DatiComposizioneSegnalazione,
  type ErroreInvio,
  type EventoDiarioLocale,
  type MetadatoStatistico,
  type PayloadSegnalazioneCifrata,
  type Result,
  type RichiestaInviaSegnalazioneDTO,
  type RispostaInviaSegnalazioneDTO,
  type Segnalazione,
  type TipologiaSegnalazione,
  type UUID,
} from '../types/segnalazione';

export interface ChiavePubblicaCdfDTO {
  readonly chiavePubblicaSpkiB64: Base64String;
  readonly keyVersionId: string;
}

export interface RichiestaPreparaUploadDTO {
  readonly dimensioneCifrataBytes: number;
  readonly mimeTypeOriginale: string;
}

export interface RispostaPreparaUploadDTO {
  readonly storageObjectId: UUID;
  readonly signedUploadUrl: string;
}

/**
 * Porta verso il livello Edge Functions / Storage di Supabase (`allegati-prepara-upload`, `segnalazione-invia`).
 */
export interface ITrasportoInvioBackend {
  ottieniChiavePubblicaCdf(): Promise<ChiavePubblicaCdfDTO>;
  preparaUploadAllegato(
    richiesta: RichiestaPreparaUploadDTO,
  ): Promise<RispostaPreparaUploadDTO>;
  caricaBlobCifratoSuStorage(
    signedUploadUrl: string,
    blobCifrato: ArrayBuffer,
  ): Promise<void>;
  inviaSegnalazioneCifrata(
    richiesta: RichiestaInviaSegnalazioneDTO,
  ): Promise<RispostaInviaSegnalazioneDTO>;
}

/**
 * Contesto di composizione lato client (`ArchivioOfflineLocale`), non passato
 * come argomento a `inviaSegnalazione(datiCifrati, metadati, allegati)`.
 */
export interface ContestoComposizioneLocale {
  readonly eventiIds: readonly UUID[];
  readonly bozzaId?: UUID;
  readonly bozzaEmergenza?: {
    readonly tipologia: TipologiaSegnalazione | null;
    readonly descrizione: string;
  };
}

export interface RiepilogoSegnalazionePronto {
  readonly tipologia: TipologiaSegnalazione;
  readonly descrizioneNormalizzata: string;
  readonly eventiSelezionati: readonly EventoDiarioLocale[];
  readonly totaleAllegati: number;
  readonly componenteAccademica: ComponenteAccademica;
  readonly bozzaId?: UUID;
  readonly informativaRiservatezza: string;
}

export interface DipendenzeGestoreSegnalazione {
  readonly cifratura: GestoreCifraturaClient;
  readonly archivioLocale: ArchivioOfflineLocale;
  readonly trasportoBackend: ITrasportoInvioBackend;
  readonly statoFlusso?: GestoreStatoSegnalazione;
  readonly ottieniChiavePubblicaUtente: () => Promise<CryptoKey>;
  readonly ottieniComponenteAccademicaUtente?: () => ComponenteAccademica;
}

export class ErroreBackendInvio extends Error {
  public readonly statusCode: number;
  public readonly codiceServer?: string;

  public constructor(
    messaggio: string,
    statusCode: number,
    codiceServer?: string,
  ) {
    super(messaggio);
    this.name = 'ErroreBackendInvio';
    this.statusCode = statusCode;
    this.codiceServer = codiceServer;
  }
}

export const INFORMATIVA_RISERVATEZZA_SEGNALAZIONE =
  'I tuoi dati anagrafici restano strettamente separati dal contenuto della segnalazione. Il testo e gli allegati vengono cifrati End-to-End sul tuo dispositivo e saranno leggibili esclusivamente dal Consigliere di Fiducia.';

/**
 * Sottosistema Gestione Utente (`MO_GU`) — Caso d'uso UC_03 / Requisito RF_GU_05.
 * Implementa la firma SDD:
 * `inviaSegnalazione(datiCifrati: Uint8Array, metadati: MetadatoStatistico, allegati: readonly Allegato[])`
 */
export class GestoreSegnalazione {
  private readonly cifratura: GestoreCifraturaClient;
  private readonly archivioLocale: ArchivioOfflineLocale;
  private readonly trasportoBackend: ITrasportoInvioBackend;
  private readonly statoFlusso: GestoreStatoSegnalazione;
  private readonly ottieniChiavePubblicaUtente: () => Promise<CryptoKey>;
  private readonly ottieniComponenteAccademicaUtente: () => ComponenteAccademica;

  private contestoLocaleCorrente: ContestoComposizioneLocale;

  public constructor(dipendenze: DipendenzeGestoreSegnalazione) {
    this.cifratura = dipendenze.cifratura;
    this.archivioLocale = dipendenze.archivioLocale;
    this.trasportoBackend = dipendenze.trasportoBackend;
    this.statoFlusso =
      dipendenze.statoFlusso ?? new GestoreStatoSegnalazione();
    this.ottieniChiavePubblicaUtente = dipendenze.ottieniChiavePubblicaUtente;
    this.ottieniComponenteAccademicaUtente =
      dipendenze.ottieniComponenteAccademicaUtente ?? (() => 'STUDENTE');
    this.contestoLocaleCorrente = { eventiIds: [] };
  }

  public get statechart(): GestoreStatoSegnalazione {
    return this.statoFlusso;
  }

  /**
   * Imposta il contesto di composizione locale (`eventiIds`, `bozzaId`) usato
   * da `ArchivioOfflineLocale` durante la finalizzazione post-invio.
   */
  public impostaContestoComposizione(
    contesto: ContestoComposizioneLocale,
  ): void {
    this.contestoLocaleCorrente = {
      eventiIds: [...contesto.eventiIds],
      bozzaId: contesto.bozzaId,
      bozzaEmergenza: contesto.bozzaEmergenza,
    };
  }

  /**
   * Valida i dati del modulo MU_04, controlla l'integrità degli eventi nel diario
   * locale e porta `STD_01` nello stato `RIEPILOGO_INFORMATIVA`.
   */
  public async preparaRiepilogo(
    dati: DatiComposizioneSegnalazione,
  ): Promise<Result<RiepilogoSegnalazionePronto, ErroreInvio>> {
    this.impostaContestoComposizione({
      eventiIds: dati.eventiIds,
      bozzaId: dati.bozzaId,
      bozzaEmergenza: {
        tipologia: dati.tipologia,
        descrizione: dati.descrizione,
      },
    });

    if (
      this.statoFlusso.puoTransitare(EventoTransizioneInvio.AVVIA_VALIDAZIONE)
    ) {
      this.statoFlusso.transita(EventoTransizioneInvio.AVVIA_VALIDAZIONE);
    }

    const esitoEventi =
      await this.archivioLocale.verificaERecuperaEventiSelezionati(
        dati.eventiIds,
      );

    if (!esitoEventi.ok) {
      this.statoFlusso.fallisciERipristinaComposizione(esitoEventi.error);
      return esitoEventi;
    }

    const esitoValidazione = validaComposizioneSegnalazione(
      dati,
      esitoEventi.value,
    );

    if (!esitoValidazione.ok) {
      this.statoFlusso.fallisciERipristinaComposizione(esitoValidazione.error);
      return esitoValidazione;
    }

    const totaleAllegati = esitoEventi.value.reduce(
      (acc, evento) => acc + evento.allegati.length,
      0,
    );

    if (
      this.statoFlusso.puoTransitare(EventoTransizioneInvio.MOSTRA_RIEPILOGO)
    ) {
      this.statoFlusso.transita(EventoTransizioneInvio.MOSTRA_RIEPILOGO);
    }

    return ok({
      tipologia: esitoValidazione.value.tipologia,
      descrizioneNormalizzata: esitoValidazione.value.descrizioneNormalizzata,
      eventiSelezionati: esitoEventi.value,
      totaleAllegati,
      componenteAccademica: dati.componenteAccademica,
      bozzaId: dati.bozzaId,
      informativaRiservatezza: INFORMATIVA_RISERVATEZZA_SEGNALAZIONE,
    });
  }

  /**
   * Consente all'utente di tornare dal riepilogo alla modifica del modulo (MU_04).
   */
  public tornaAModifica(): void {
    if (
      this.statoFlusso.puoTransitare(EventoTransizioneInvio.TORNA_A_MODIFICA)
    ) {
      this.statoFlusso.transita(EventoTransizioneInvio.TORNA_A_MODIFICA);
    }
  }

  /**
   * Salva esplicitamente la segnalazione in bozza locale (SC_U_06 / RF_GU_04).
   */
  public async salvaBozzaCorrente(
    dati: DatiComposizioneSegnalazione,
  ): Promise<BozzaSegnalazioneLocale> {
    const bozza = await this.archivioLocale.salvaBozzaLocale({
      id: dati.bozzaId,
      tipologia: dati.tipologia,
      descrizione: dati.descrizione,
      eventiIds: dati.eventiIds,
    });

    this.impostaContestoComposizione({
      eventiIds: dati.eventiIds,
      bozzaId: bozza.id,
      bozzaEmergenza: {
        tipologia: dati.tipologia,
        descrizione: dati.descrizione,
      },
    });

    return bozza;
  }

  /**
   * Orchestratore UI di alto livello:
   * 1. Valida composizione ed eventi in `ArchivioOfflineLocale`;
   * 2. Invoca `GestoreCifraturaClient.cifraE2EE` ottenendo `datiCifrati: Uint8Array`;
   * 3. Carica gli allegati cifrati su Storage privato costruendo `allegati: Allegato[]`;
   * 4. Costruisce `metadati: MetadatoStatistico`;
   * 5. Delega l'inoltro al metodo SDD `inviaSegnalazione(datiCifrati, metadati, allegati)`.
   */
  public async inoltraSegnalazione(
    dati: DatiComposizioneSegnalazione,
  ): Promise<Result<Segnalazione, ErroreInvio>> {
    this.impostaContestoComposizione({
      eventiIds: dati.eventiIds,
      bozzaId: dati.bozzaId,
      bozzaEmergenza: {
        tipologia: dati.tipologia,
        descrizione: dati.descrizione,
      },
    });

    if (this.statoFlusso.stato !== 'RIEPILOGO_INFORMATIVA') {
      const esitoRiepilogo = await this.preparaRiepilogo(dati);
      if (!esitoRiepilogo.ok) {
        return esitoRiepilogo;
      }
    }

    const esitoEventi =
      await this.archivioLocale.verificaERecuperaEventiSelezionati(
        dati.eventiIds,
      );

    if (!esitoEventi.ok) {
      if (
        this.statoFlusso.puoTransitare(EventoTransizioneInvio.TORNA_A_MODIFICA)
      ) {
        this.statoFlusso.transita(EventoTransizioneInvio.TORNA_A_MODIFICA);
      }
      this.statoFlusso.fallisciERipristinaComposizione(esitoEventi.error);
      return esitoEventi;
    }

    const esitoValidazione = validaComposizioneSegnalazione(
      dati,
      esitoEventi.value,
    );

    if (!esitoValidazione.ok) {
      if (
        this.statoFlusso.puoTransitare(EventoTransizioneInvio.TORNA_A_MODIFICA)
      ) {
        this.statoFlusso.transita(EventoTransizioneInvio.TORNA_A_MODIFICA);
      }
      this.statoFlusso.fallisciERipristinaComposizione(esitoValidazione.error);
      return esitoValidazione;
    }

    this.statoFlusso.transita(EventoTransizioneInvio.CONFERMA_E_CIFRA);

    try {
      const [infoChiaveCdf, chiavePubblicaUtente] = await Promise.all([
        this.trasportoBackend.ottieniChiavePubblicaCdf(),
        this.ottieniChiavePubblicaUtente(),
      ]);

      const chiavePubblicaCdf =
        await this.cifratura.importaChiavePubblicaRsaOaep(
          infoChiaveCdf.chiavePubblicaSpkiB64,
        );

      const esitoCifratura = await this.cifratura.cifraE2EE({
        descrizione: esitoValidazione.value.descrizioneNormalizzata,
        eventi: esitoEventi.value,
        chiavePubblicaCdf,
        chiavePubblicaUtente,
        keyVersionId: infoChiaveCdf.keyVersionId,
      });

      if (!esitoCifratura.ok) {
        this.statoFlusso.fallisciERipristinaComposizione(esitoCifratura.error);
        return esitoCifratura;
      }

      const mappaMimeOriginali = this.costruisciMappaMimeAllegati(
        esitoEventi.value,
      );
      const allegatiCaricati: Allegato[] = [];

      for (const allegatoCifrato of esitoCifratura.value.allegatiDaCaricare) {
        const preparazione = await this.trasportoBackend.preparaUploadAllegato({
          dimensioneCifrataBytes: allegatoCifrato.dimensioneCifrataBytes,
          mimeTypeOriginale:
            mappaMimeOriginali.get(allegatoCifrato.allegatoLocaleId) ??
            'application/octet-stream',
        });

        await this.trasportoBackend.caricaBlobCifratoSuStorage(
          preparazione.signedUploadUrl,
          allegatoCifrato.blobCifrato,
        );

        allegatiCaricati.push({
          id: allegatoCifrato.allegatoLocaleId,
          storageObjectId: preparazione.storageObjectId,
          eventoId: allegatoCifrato.eventoId,
          ivB64: allegatoCifrato.ivB64,
          metadatiCifrati: allegatoCifrato.metadatiCifrati,
          dimensioneCifrataBytes: allegatoCifrato.dimensioneCifrataBytes,
        });
      }

      const metadati: MetadatoStatistico = {
        tipologia: esitoValidazione.value.tipologia,
        componenteAccademica:
          dati.componenteAccademica ?? this.ottieniComponenteAccademicaUtente(),
        annoMese: new Date().toISOString().slice(0, 7),
      };

      return this.inviaSegnalazione(
        esitoCifratura.value.datiCifrati,
        metadati,
        allegatiCaricati,
      );
    } catch (cause) {
      await this.salvaBozzaDiEmergenza();
      const errore: ErroreInvio = {
        codice: CodiceErroreInvio.ERRORE_UPLOAD_ALLEGATO,
        messaggio:
          cause instanceof Error
            ? `Errore durante la cifratura o il caricamento degli allegati: ${cause.message}`
            : 'Errore imprevisto durante la cifratura o il caricamento degli allegati.',
        dettagli: {
          bozzaLocaleSalvata: true,
        },
      };
      this.statoFlusso.fallisciERipristinaComposizione(errore);
      return err(errore);
    }
  }

  /**
   * Firma esatta del documento (`SDD_Pharos` V1.0 / `cp_invio_segnalazione.typ`):
   * ```ts
   * inviaSegnalazione(
   *   datiCifrati: Byte[],
   *   metadati: MetadatoStatistico,
   *   allegati: List<Allegato>
   * ): Segnalazione
   * ```
   */
  public async inviaSegnalazione(
    datiCifrati: Uint8Array,
    metadati: MetadatoStatistico,
    allegati: readonly Allegato[] = [],
  ): Promise<Result<Segnalazione, ErroreInvio>> {
    // 1. Validazione tipologia presente in `metadati` (TF_INV_11)
    const esitoTipologia = validaTipologia(metadati?.tipologia);
    if (!esitoTipologia.ok) {
      this.statoFlusso.fallisciERipristinaComposizione(esitoTipologia.error);
      return esitoTipologia;
    }

    // 2. Verifica conformità del payload binario `datiCifrati` (`verificaTransitoCifrato`, TF_INV_15)
    let payloadCifrato: PayloadSegnalazioneCifrata;
    try {
      if (!(datiCifrati instanceof Uint8Array) || datiCifrati.byteLength === 0) {
        throw new Error('Payload binario vuoto o non valido.');
      }
      payloadCifrato = this.cifratura.deserializzaPayloadDaBytes(
        datiCifrati,
        allegati,
      );
    } catch {
      const errorePayload: ErroreInvio = {
        codice: CodiceErroreInvio.ERRORE_CIFRATURA,
        messaggio:
          'Payload in chiaro o non conforme al formato cifrato End-to-End (RNF_A_01).',
      };
      this.statoFlusso.fallisciERipristinaComposizione(errorePayload);
      return err(errorePayload);
    }

    // 3. Controllo contesto locale (`ArchivioOfflineLocale`: eventi validi e non già associati, TF_INV_13)
    const eventiIdsContesto = this.contestoLocaleCorrente.eventiIds;
    const bozzaIdContesto = this.contestoLocaleCorrente.bozzaId;

    if (eventiIdsContesto.length > 0) {
      const esitoEventi =
        await this.archivioLocale.verificaERecuperaEventiSelezionati(
          eventiIdsContesto,
        );
      if (!esitoEventi.ok) {
        this.statoFlusso.fallisciERipristinaComposizione(esitoEventi.error);
        return esitoEventi;
      }
    }

    // Avanza lo statechart in INVIO_BACKEND se non già in fase di cifratura
    if (
      this.statoFlusso.puoTransitare(EventoTransizioneInvio.AVVIA_VALIDAZIONE)
    ) {
      this.statoFlusso.transita(EventoTransizioneInvio.AVVIA_VALIDAZIONE);
      this.statoFlusso.transita(EventoTransizioneInvio.MOSTRA_RIEPILOGO);
      this.statoFlusso.transita(EventoTransizioneInvio.CONFERMA_E_CIFRA);
    }
    if (
      this.statoFlusso.puoTransitare(EventoTransizioneInvio.AVVIA_INVIO_BACKEND)
    ) {
      this.statoFlusso.transita(EventoTransizioneInvio.AVVIA_INVIO_BACKEND);
    }

    const richiesta: RichiestaInviaSegnalazioneDTO = {
      payloadCifrato,
      metadatiStatistici: {
        tipologia: esitoTipologia.value,
        componenteAccademica: metadati.componenteAccademica,
        annoMese: metadati.annoMese,
      },
      eventiIds: [...eventiIdsContesto],
      bozzaId: bozzaIdContesto,
    };

    try {
      const risposta =
        await this.trasportoBackend.inviaSegnalazioneCifrata(richiesta);

      await this.archivioLocale.finalizzaInvioLocale(
        eventiIdsContesto,
        bozzaIdContesto,
      );

      this.contestoLocaleCorrente = { eventiIds: [] };
      this.statoFlusso.completaConSuccesso(risposta.codicePratica);

      const segnalazioneCreata: Segnalazione = {
        id: globalThis.crypto.randomUUID(),
        codicePratica: risposta.codicePratica,
        stato: StatoSegnalazione.INVIATA,
        statoPratica: StatoPratica.INVIATA,
        dataInvio: risposta.dataInvio,
        datiCifrati,
        allegati: [...allegati],
      };

      return ok(segnalazioneCreata);
    } catch (cause) {
      if (
        cause instanceof ErroreBackendInvio &&
        cause.codiceServer === CodiceErroreInvio.EVENTO_GIA_ASSOCIATO
      ) {
        const erroreConflitto: ErroreInvio = {
          codice: CodiceErroreInvio.EVENTO_GIA_ASSOCIATO,
          messaggio:
            'Almeno uno degli eventi selezionati risulta già associato a una pratica precedente.',
        };
        this.statoFlusso.fallisciERipristinaComposizione(erroreConflitto);
        return err(erroreConflitto);
      }

      if (
        cause instanceof ErroreBackendInvio &&
        cause.codiceServer === 'PAYLOAD_NON_CIFRATO'
      ) {
        const erroreCifratura: ErroreInvio = {
          codice: CodiceErroreInvio.ERRORE_CIFRATURA,
          messaggio:
            'Payload rifiutato dal server: i dati sensibili devono transitare cifrati End-to-End.',
        };
        this.statoFlusso.fallisciERipristinaComposizione(erroreCifratura);
        return err(erroreCifratura);
      }

      // TF_INV_14: su errore di rete/5xx preserva i dati in bozza locale su IndexedDB
      await this.salvaBozzaDiEmergenza();

      const erroreRete: ErroreInvio = {
        codice: CodiceErroreInvio.ERRORE_RETE_O_SERVER,
        messaggio:
          'Si è verificato un errore durante l’invio della segnalazione. Nessuna pratica è stata creata e i tuoi dati sono stati salvati in bozza locale.',
        dettagli: {
          bozzaLocaleSalvata: true,
        },
      };

      this.statoFlusso.fallisciERipristinaComposizione(erroreRete);
      return err(erroreRete);
    }
  }

  private async salvaBozzaDiEmergenza(): Promise<void> {
    const bozzaEmergenza = this.contestoLocaleCorrente.bozzaEmergenza;
    if (!bozzaEmergenza) {
      return;
    }

    await this.archivioLocale.salvaBozzaLocale({
      id: this.contestoLocaleCorrente.bozzaId,
      tipologia: bozzaEmergenza.tipologia,
      descrizione: bozzaEmergenza.descrizione,
      eventiIds: this.contestoLocaleCorrente.eventiIds,
    });
  }

  private costruisciMappaMimeAllegati(
    eventi: readonly EventoDiarioLocale[],
  ): ReadonlyMap<UUID, string> {
    const mappa = new Map<UUID, string>();
    for (const evento of eventi) {
      for (const allegato of evento.allegati) {
        mappa.set(allegato.id, allegato.mimeType);
      }
    }
    return mappa;
  }
}