import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GestoreStatoSegnalazione } from '../../src/domain/GestoreStatoSegnalazione';
import { GestoreCifraturaClient } from '../../src/security/GestoreCifraturaClient';
import {
  ErroreBackendInvio,
  GestoreSegnalazione,
  type ChiavePubblicaCdfDTO,
  type ITrasportoInvioBackend,
  type RichiestaPreparaUploadDTO,
  type RispostaPreparaUploadDTO,
} from '../../src/services/GestoreSegnalazione';
import { ArchivioOfflineLocale } from '../../src/storage/ArchivioOfflineLocale';
import {
  CodiceErroreInvio,
  DIMENSIONE_MAX_ALLEGATO_BYTES,
  StatoFlussoInvio,
  StatoPratica,
  StatoSegnalazione,
  TipologiaSegnalazione,
  type EventoDiarioLocale,
  type RichiestaInviaSegnalazioneDTO,
  type RispostaInviaSegnalazioneDTO,
} from '../../src/types/segnalazione';

/**
 * Simulatore di ApplicationServer + PersistenceServer + Storage privato
 * che applica anche `verificaTransitoCifrato` (TF_INV_15 / TC-SYS-108).
 */
class BackendPharosInMemory implements ITrasportoInvioBackend {
  public readonly praticheCreate: {
    readonly codicePratica: string;
    readonly stato: typeof StatoPratica.INVIATA;
    readonly richiesta: RichiestaInviaSegnalazioneDTO;
  }[] = [];

  public readonly metadatiStatisticiCreati: RichiestaInviaSegnalazioneDTO['metadatiStatistici'][] =
    [];

  public readonly storageOggettiCaricati = new Map<string, ArrayBuffer>();
  public readonly notificheCiecheCdf: { readonly codicePratica: string }[] = [];
  public readonly eventiAssociatiGlobali = new Set<string>();

  public simulaErrore5xx = false;
  private readonly cdfKeyInfo: ChiavePubblicaCdfDTO;

  public constructor(cdfKeyInfo: ChiavePubblicaCdfDTO) {
    this.cdfKeyInfo = cdfKeyInfo;
  }

  public async ottieniChiavePubblicaCdf(): Promise<ChiavePubblicaCdfDTO> {
    return this.cdfKeyInfo;
  }

  public async preparaUploadAllegato(
    _richiesta: RichiestaPreparaUploadDTO,
  ): Promise<RispostaPreparaUploadDTO> {
    const storageObjectId = globalThis.crypto.randomUUID();
    return {
      storageObjectId,
      signedUploadUrl: `https://storage.pharos.local/private/${storageObjectId}.enc`,
    };
  }

  public async caricaBlobCifratoSuStorage(
    signedUploadUrl: string,
    blobCifrato: ArrayBuffer,
  ): Promise<void> {
    const objectId = signedUploadUrl.split('/').pop()!.replace('.enc', '');
    this.storageOggettiCaricati.set(objectId, blobCifrato);
  }

  public async inviaSegnalazioneCifrata(
    richiesta: RichiestaInviaSegnalazioneDTO,
  ): Promise<RispostaInviaSegnalazioneDTO> {
    if (this.simulaErrore5xx) {
      throw new ErroreBackendInvio(
        'Database temporaneamente non disponibile',
        503,
      );
    }

    // Controllo `verificaTransitoCifrato` (TF_INV_15 / TC-SYS-108)
    this.verificaTransitoCifrato(richiesta);

    for (const evId of richiesta.eventiIds) {
      if (this.eventiAssociatiGlobali.has(evId)) {
        throw new ErroreBackendInvio(
          'Evento già associato',
          409,
          CodiceErroreInvio.EVENTO_GIA_ASSOCIATO,
        );
      }
    }

    const codicePratica = `PHR-2026-${String(this.praticheCreate.length + 1).padStart(5, '0')}`;
    const dataInvio = new Date().toISOString();

    richiesta.eventiIds.forEach((id) => this.eventiAssociatiGlobali.add(id));

    this.praticheCreate.push({
      codicePratica,
      stato: StatoPratica.INVIATA,
      richiesta,
    });

    // Record statistico anonimo privo di chiavi esterne verso utente o pratica
    this.metadatiStatisticiCreati.push({ ...richiesta.metadatiStatistici });

    // Notifica cieca verso il CDF
    this.notificheCiecheCdf.push({ codicePratica });

    return {
      codicePratica,
      stato: StatoPratica.INVIATA,
      dataInvio,
    };
  }

  private verificaTransitoCifrato(richiesta: RichiestaInviaSegnalazioneDTO): void {
    const { descrizioneCifrata, wrappedDek } = richiesta.payloadCifrato;
    const base64Regex = /^[A-Za-z0-9+/]+={0,2}$/;

    if (
      !descrizioneCifrata.ciphertextB64 ||
      !descrizioneCifrata.ivB64 ||
      !base64Regex.test(descrizioneCifrata.ciphertextB64) ||
      !base64Regex.test(descrizioneCifrata.ivB64) ||
      !wrappedDek.dekCifrataCdfB64 ||
      !wrappedDek.dekCifrataUtenteB64
    ) {
      throw new ErroreBackendInvio(
        'Payload in chiaro o non conforme a RNF_A_01',
        400,
        'PAYLOAD_NON_CIFRATO',
      );
    }
  }
}

function creaEventoConAllegati(
  id: string,
  dataOraEvento: string,
  conAllegati: boolean,
): EventoDiarioLocale {
  const bytes = new TextEncoder().encode(`Evidenza cifrabile per ${id}`).buffer;
  return {
    id,
    dataOraEvento,
    luogo: 'Dipartimento di Scienze',
    descrizione: `Descrizione privata dell'evento ${id}`,
    giaSegnalato: false,
    aggiornatoIl: dataOraEvento,
    allegati: conAllegati
      ? [
          {
            id: globalThis.crypto.randomUUID(),
            nomeFile: `documento_${id.slice(0, 4)}.pdf`,
            mimeType: 'application/pdf',
            dimensioneBytes: bytes.byteLength,
            contenutoBinario: bytes,
          },
        ]
      : [],
  };
}

describe('Suite di Integrazione Invio Segnalazione (TF_INV_01 – TF_INV_15)', () => {
  let archivio: ArchivioOfflineLocale;
  let cifratura: GestoreCifraturaClient;
  let backend: BackendPharosInMemory;
  let gestore: GestoreSegnalazione;
  let statoFlusso: GestoreStatoSegnalazione;
  let coppiaCdf: CryptoKeyPair;
  let coppiaUtente: CryptoKeyPair;

  beforeEach(async () => {
    cifratura = new GestoreCifraturaClient();
    archivio = new ArchivioOfflineLocale(
      `pharos-int-${globalThis.crypto.randomUUID()}`,
    );

    coppiaCdf = await globalThis.crypto.subtle.generateKey(
      {
        name: 'RSA-OAEP',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey'],
    );

    coppiaUtente = await globalThis.crypto.subtle.generateKey(
      {
        name: 'RSA-OAEP',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey'],
    );

    const spkiCdf = await globalThis.crypto.subtle.exportKey(
      'spki',
      coppiaCdf.publicKey,
    );

    backend = new BackendPharosInMemory({
      chiavePubblicaSpkiB64: cifratura.arrayBufferToBase64(spkiCdf),
      keyVersionId: 'cdf-v1',
    });

    statoFlusso = new GestoreStatoSegnalazione();
    gestore = new GestoreSegnalazione({
      cifratura,
      archivioLocale: archivio,
      trasportoBackend: backend,
      statoFlusso,
      ottieniChiavePubblicaUtente: async () => coppiaUtente.publicKey,
      ottieniComponenteAccademicaUtente: () => 'STUDENTE',
    });
  });

  afterEach(async () => {
    await archivio.chiudi();
  });

  it('TC-SYS-100 (TF_INV_01): invio nuova segnalazione con 0 eventi, stato INVIATA, metadati anonimi e notifica cieca', async () => {
    const testoInChiaro = 'Segnalazione diretta senza eventi dal diario';

    const riepilogo = await gestore.preparaRiepilogo({
      tipologia: TipologiaSegnalazione.MOLESTIA_MORALE,
      descrizione: testoInChiaro,
      eventiIds: [],
      componenteAccademica: 'STUDENTE',
    });

    expect(riepilogo.ok).toBe(true);
    expect(statoFlusso.stato).toBe(StatoFlussoInvio.RIEPILOGO_INFORMATIVA);

    const esito = await gestore.inoltraSegnalazione({
      tipologia: TipologiaSegnalazione.MOLESTIA_MORALE,
      descrizione: testoInChiaro,
      eventiIds: [],
      componenteAccademica: 'STUDENTE',
    });

    expect(esito.ok).toBe(true);
    if (!esito.ok) return;

    // Verifica oggetto `Segnalazione` restituito dalla firma SDD
    expect(esito.value.codicePratica).toBe('PHR-2026-00001');
    expect(esito.value.stato).toBe(StatoSegnalazione.INVIATA);
    expect(esito.value.statoPratica).toBe(StatoPratica.INVIATA);
    expect(esito.value.datiCifrati).toBeInstanceOf(Uint8Array);
    expect(esito.value.allegati).toHaveLength(0);

    expect(statoFlusso.stato).toBe(StatoFlussoInvio.INVIATA);
    expect(backend.praticheCreate).toHaveLength(1);
    expect(backend.praticheCreate[0]!.stato).toBe(StatoPratica.INVIATA);
    expect(
      backend.praticheCreate[0]!.richiesta.payloadCifrato.descrizioneCifrata
        .ciphertextB64,
    ).not.toContain(testoInChiaro);
    expect(backend.metadatiStatisticiCreati[0]).toMatchObject({
      tipologia: TipologiaSegnalazione.MOLESTIA_MORALE,
      componenteAccademica: 'STUDENTE',
    });
    expect(backend.notificheCiecheCdf).toHaveLength(1);
  });

  it('TC-SYS-101 (TF_INV_03, TF_INV_05): invio con 1 evento e allegato cifrato su Storage con UUID opaco', async () => {
    const ev1 = creaEventoConAllegati(
      '11111111-1111-4111-8111-111111111111',
      '2026-11-15T14:00:00.000Z',
      true,
    );
    await archivio.inserisciEventoDiarioPerTest(ev1);

    const esito = await gestore.inoltraSegnalazione({
      tipologia: TipologiaSegnalazione.STALKING,
      descrizione: 'Episodio documentato con allegato PDF',
      eventiIds: [ev1.id],
      componenteAccademica: 'STUDENTE',
    });

    expect(esito.ok).toBe(true);
    if (!esito.ok) return;

    expect(esito.value.allegati).toHaveLength(1);
    expect(backend.storageOggettiCaricati.size).toBe(1);

    const [storageId] = Array.from(backend.storageOggettiCaricati.keys());
    expect(storageId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(storageId).not.toContain('documento_');
  });

  it('TC-SYS-102 (TF_INV_07, TF_INV_09): invio con più eventi (>1) e allegati multipli cifrati', async () => {
    const ev1 = creaEventoConAllegati(
      '11111111-1111-4111-8111-111111111111',
      '2026-11-10T09:00:00.000Z',
      true,
    );
    const ev2 = creaEventoConAllegati(
      '22222222-2222-4222-8222-222222222222',
      '2026-11-12T16:30:00.000Z',
      true,
    );
    await archivio.inserisciEventoDiarioPerTest(ev1);
    await archivio.inserisciEventoDiarioPerTest(ev2);

    const esito = await gestore.inoltraSegnalazione({
      tipologia: TipologiaSegnalazione.MOBBING,
      descrizione: 'Condotte vessatorie reiterate nel mese di novembre',
      eventiIds: [ev2.id, ev1.id],
      componenteAccademica: 'PERSONALE_TA',
    });

    expect(esito.ok).toBe(true);
    if (!esito.ok) return;

    expect(esito.value.allegati).toHaveLength(2);
    expect(backend.storageOggettiCaricati.size).toBe(2);
    expect(
      backend.praticheCreate[0]!.richiesta.payloadCifrato.eventiCifrati,
    ).toHaveLength(2);
  });

  it('TC-SYS-103 (TF_INV_02, TF_INV_04, TF_INV_06, TF_INV_08, TF_INV_10): invio da bozza elimina la bozza dopo la conferma', async () => {
    const ev1 = creaEventoConAllegati(
      '11111111-1111-4111-8111-111111111111',
      '2026-11-18T11:00:00.000Z',
      true,
    );
    await archivio.inserisciEventoDiarioPerTest(ev1);

    const bozza = await gestore.salvaBozzaCorrente({
      tipologia: TipologiaSegnalazione.DISCRIMINAZIONE,
      descrizione: 'Bozza ripresa il giorno seguente (SC_U_06)',
      eventiIds: [ev1.id],
      componenteAccademica: 'STUDENTE',
    });

    expect(await archivio.ottieniBozza(bozza.id)).toBeDefined();

    const esito = await gestore.inoltraSegnalazione({
      tipologia: TipologiaSegnalazione.DISCRIMINAZIONE,
      descrizione: 'Bozza ripresa il giorno seguente (SC_U_06)',
      eventiIds: [ev1.id],
      bozzaId: bozza.id,
      componenteAccademica: 'STUDENTE',
    });

    expect(esito.ok).toBe(true);
    expect(await archivio.ottieniBozza(bozza.id)).toBeUndefined();
    expect(await archivio.elencaBozze()).toHaveLength(0);
  });

  it('TC-SYS-104 (TF_INV_11): blocca invio con tipologia non selezionata senza creare righe su DB', async () => {
    const esito = await gestore.inoltraSegnalazione({
      tipologia: null,
      descrizione: 'Descrizione compilata',
      eventiIds: [],
      componenteAccademica: 'STUDENTE',
    });

    expect(esito.ok).toBe(false);
    if (!esito.ok) {
      expect(esito.error.codice).toBe(CodiceErroreInvio.TIPOLOGIA_MANCANTE);
    }
    expect(backend.praticheCreate).toHaveLength(0);
    expect(statoFlusso.stato).toBe(StatoFlussoInvio.COMPOSIZIONE);
  });

  it('TC-SYS-105 (TF_INV_12): blocca invio con descrizione vuota senza creare righe su DB', async () => {
    const esito = await gestore.inoltraSegnalazione({
      tipologia: TipologiaSegnalazione.ALTRO,
      descrizione: '    ',
      eventiIds: [],
      componenteAccademica: 'STUDENTE',
    });

    expect(esito.ok).toBe(false);
    if (!esito.ok) {
      expect(esito.error.codice).toBe(CodiceErroreInvio.DESCRIZIONE_VUOTA);
    }
    expect(backend.praticheCreate).toHaveLength(0);
    expect(statoFlusso.stato).toBe(StatoFlussoInvio.COMPOSIZIONE);
  });

  it('TC-SYS-106 (TF_INV_13): rifiuta un evento già associato a un’altra segnalazione', async () => {
    const ev1 = creaEventoConAllegati(
      '11111111-1111-4111-8111-111111111111',
      '2026-11-20T10:00:00.000Z',
      false,
    );
    await archivio.inserisciEventoDiarioPerTest(ev1);

    const primoInvio = await gestore.inoltraSegnalazione({
      tipologia: TipologiaSegnalazione.ABUSO,
      descrizione: 'Prima segnalazione',
      eventiIds: [ev1.id],
      componenteAccademica: 'STUDENTE',
    });
    expect(primoInvio.ok).toBe(true);

    const secondoGestore = new GestoreSegnalazione({
      cifratura,
      archivioLocale: archivio,
      trasportoBackend: backend,
      ottieniChiavePubblicaUtente: async () => coppiaUtente.publicKey,
    });

    const secondoInvio = await secondoGestore.inoltraSegnalazione({
      tipologia: TipologiaSegnalazione.ABUSO,
      descrizione: 'Seconda segnalazione con stesso evento',
      eventiIds: [ev1.id],
      componenteAccademica: 'STUDENTE',
    });

    expect(secondoInvio.ok).toBe(false);
    if (!secondoInvio.ok) {
      expect(secondoInvio.error.codice).toBe(
        CodiceErroreInvio.EVENTO_GIA_ASSOCIATO,
      );
    }
    expect(backend.praticheCreate).toHaveLength(1);
  });

  it('TC-SYS-107 (TF_INV_14): su errore server 5xx non crea pratica, non notifica il CDF e preserva i dati in bozza locale', async () => {
    backend.simulaErrore5xx = true;

    const esito = await gestore.inoltraSegnalazione({
      tipologia: TipologiaSegnalazione.VIOLENZA_GENERE,
      descrizione: 'Contenuto da non perdere in caso di errore 503',
      eventiIds: [],
      componenteAccademica: 'STUDENTE',
    });

    expect(esito.ok).toBe(false);
    if (!esito.ok) {
      expect(esito.error.codice).toBe(CodiceErroreInvio.ERRORE_RETE_O_SERVER);
      expect(esito.error.dettagli?.bozzaLocaleSalvata).toBe(true);
    }

    expect(backend.praticheCreate).toHaveLength(0);
    expect(backend.notificheCiecheCdf).toHaveLength(0);
    expect(statoFlusso.stato).toBe(StatoFlussoInvio.COMPOSIZIONE);

    const bozzeSalvate = await archivio.elencaBozze();
    expect(bozzeSalvate).toHaveLength(1);
    expect(bozzeSalvate[0]!.descrizione).toBe(
      'Contenuto da non perdere in caso di errore 503',
    );
  });

  it('TC-SYS-108 (TF_INV_15): verificaTransitoCifrato rifiuta payload in chiaro senza creare pratiche, metadati o notifiche', async () => {
    const payloadInChiaroBytes = new TextEncoder().encode(
      'TESTO IN CHIARO NON CIFRATO!',
    );

    const esitoClient = await gestore.inviaSegnalazione(
      payloadInChiaroBytes,
      {
        tipologia: TipologiaSegnalazione.MOLESTIA_SESSUALE,
        componenteAccademica: 'STUDENTE',
        annoMese: '2026-12',
      },
      [],
    );

    expect(esitoClient.ok).toBe(false);
    if (!esitoClient.ok) {
      expect(esitoClient.error.codice).toBe(CodiceErroreInvio.ERRORE_CIFRATURA);
    }

    // Verifica anche il rifiuto diretto a livello server (`verificaTransitoCifrato`)
    await expect(
      backend.inviaSegnalazioneCifrata({
        payloadCifrato: {
          descrizioneCifrata: {
            ciphertextB64: 'TESTO IN CHIARO NON CIFRATO!',
            ivB64: '',
          },
          eventiCifrati: [],
          wrappedDek: {
            dekCifrataCdfB64: '',
            dekCifrataUtenteB64: '',
            keyVersionId: 'cdf-v1',
          },
        },
        metadatiStatistici: {
          tipologia: TipologiaSegnalazione.MOLESTIA_SESSUALE,
          componenteAccademica: 'STUDENTE',
          annoMese: '2026-12',
        },
        eventiIds: [],
      }),
    ).rejects.toThrow(ErroreBackendInvio);

    expect(backend.praticheCreate).toHaveLength(0);
    expect(backend.metadatiStatisticiCreati).toHaveLength(0);
    expect(backend.notificheCiecheCdf).toHaveLength(0);
  });

  it('inviaSegnalazione(datiCifrati, metadati, allegati): invocazione diretta della firma SDD con contesto locale', async () => {
    const ev1 = creaEventoConAllegati(
      '66666666-6666-4666-8666-666666666666',
      '2026-12-01T10:00:00.000Z',
      false,
    );
    await archivio.inserisciEventoDiarioPerTest(ev1);

    const bozza = await gestore.salvaBozzaCorrente({
      tipologia: TipologiaSegnalazione.MOLESTIA_MORALE,
      descrizione: 'Invio diretto tramite firma SDD',
      eventiIds: [ev1.id],
      componenteAccademica: 'DOCENTE',
    });

    const cifraRes = await cifratura.cifraE2EE({
      descrizione: 'Invio diretto tramite firma SDD',
      eventi: [ev1],
      chiavePubblicaCdf: coppiaCdf.publicKey,
      chiavePubblicaUtente: coppiaUtente.publicKey,
      keyVersionId: 'cdf-v1',
    });
    expect(cifraRes.ok).toBe(true);
    if (!cifraRes.ok) return;

    const esito = await gestore.inviaSegnalazione(
      cifraRes.value.datiCifrati,
      {
        tipologia: TipologiaSegnalazione.MOLESTIA_MORALE,
        componenteAccademica: 'DOCENTE',
        annoMese: '2026-12',
      },
      [],
    );

    expect(esito.ok).toBe(true);
    if (!esito.ok) return;

    expect(esito.value.codicePratica).toBe('PHR-2026-00001');
    expect(await archivio.ottieniBozza(bozza.id)).toBeUndefined();
  });

  it('Edge case DoD: allegato non conforme (> 50 MB) ed evento rimosso dal diario dopo la selezione', async () => {
    const eventoAllegatoGrande: EventoDiarioLocale = {
      id: '33333333-3333-4333-8333-333333333333',
      dataOraEvento: '2026-11-22T12:00:00.000Z',
      luogo: 'Campus',
      descrizione: 'Evento con file fuori limite',
      giaSegnalato: false,
      aggiornatoIl: '2026-11-22T12:05:00.000Z',
      allegati: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          nomeFile: 'registrazione_pesante.mp4',
          mimeType: 'video/mp4',
          dimensioneBytes: DIMENSIONE_MAX_ALLEGATO_BYTES + 1024,
          contenutoBinario: new ArrayBuffer(8),
        },
      ],
    };

    await archivio.inserisciEventoDiarioPerTest(eventoAllegatoGrande);

    const esitoAllegato = await gestore.preparaRiepilogo({
      tipologia: TipologiaSegnalazione.STRAINING,
      descrizione: 'Dati compilati che devono restare intatti',
      eventiIds: [eventoAllegatoGrande.id],
      componenteAccademica: 'DOCENTE',
    });

    expect(esitoAllegato.ok).toBe(false);
    if (!esitoAllegato.ok) {
      expect(esitoAllegato.error.codice).toBe(
        CodiceErroreInvio.ALLEGATO_NON_CONFORME,
      );
      expect(esitoAllegato.error.messaggio).toContain('50 MB');
    }

    const eventoTemporaneo = creaEventoConAllegati(
      '55555555-5555-4555-8555-555555555555',
      '2026-11-23T15:00:00.000Z',
      false,
    );
    await archivio.inserisciEventoDiarioPerTest(eventoTemporaneo);

    const riepilogoOk = await gestore.preparaRiepilogo({
      tipologia: TipologiaSegnalazione.STRAINING,
      descrizione: 'Dati compilati che devono restare intatti',
      eventiIds: [eventoTemporaneo.id],
      componenteAccademica: 'DOCENTE',
    });
    expect(riepilogoOk.ok).toBe(true);

    await archivio.rimuoviEventoDiarioPerTest(eventoTemporaneo.id);

    const esitoDopoRimozione = await gestore.inoltraSegnalazione({
      tipologia: TipologiaSegnalazione.STRAINING,
      descrizione: 'Dati compilati che devono restare intatti',
      eventiIds: [eventoTemporaneo.id],
      componenteAccademica: 'DOCENTE',
    });

    expect(esitoDopoRimozione.ok).toBe(false);
    if (!esitoDopoRimozione.ok) {
      expect(esitoDopoRimozione.error.codice).toBe(
        CodiceErroreInvio.EVENTO_RIMOSSO_DAL_DIARIO,
      );
    }
    expect(backend.praticheCreate).toHaveLength(0);
  });
});