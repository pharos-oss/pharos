import { createPinia, setActivePinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computed } from 'vue';
import {
  AES_GCM_IV_BYTES,
  PBKDF2_MIN_ITERATIONS,
  PBKDF2_SALT_BYTES,
  VERSIONE_ALGORITMO_DIARIO,
  VERSIONE_ALGORITMO_E2EE,
  bytesToBase64,
} from '../../../../core/crypto/gestoreCifraturaClient';
import { getSupabaseClient } from '../../../../core/supabase/client';
import { useSessioneStore } from '../../../../core/stores/sessione';
import type { PraticaObserver } from '../../domain/PraticaAuditObserver';
import { ottieniStatoPratica } from '../../domain/StatoPraticaState';
import {
  GestorePratiche,
  invocaEdgeFunctionPost,
  type ClientEdgeCdf,
} from '../../services/GestorePratiche';
import {
  ErroreCrittografiaHsm,
  ServizioHSMKeystoreLocale,
  TIMEOUT_INATTIVITA_HSM_MS,
} from '../../services/ServizioHSMKeystoreLocale';
import {
  ErrorePresaInCarico,
  type PraticaCifrataDto,
  type RispostaPresaInCaricoDTO,
} from '../../types/pratica';

// happy-dom non espone WebSocket: si isola il client Supabase reale nei test.
vi.mock('../../../../core/supabase/client', () => ({
  getSupabaseClient: vi.fn(),
  supabase: null,
}));


function generaChiaveCasuale(): string {
  const casuali = crypto.getRandomValues(new Uint8Array(16));
  return `${Array.from(casuali, (b) => b.toString(16).padStart(2, '0')).join('')}-cdf`;
}

// Frase di sblocco di prova generata a runtime (>= 20 caratteri): nessun valore fisso nel repository.
const FRASE_SBLOCCO_TEST_CDF = generaChiaveCasuale();

function arrayBufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return bytesToBase64(bytes);
}

async function cifraJsonAesGcm(obj: unknown, dek: CryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(AES_GCM_IV_BYTES));
  const encoded = new TextEncoder().encode(JSON.stringify(obj));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, dek, encoded);
  return {
    payload_cifrato: arrayBufferToBase64(ct),
    iv: arrayBufferToBase64(iv),
  };
}

async function creaKeystoreRsaTest(passphrase: string, keyVersionId: string) {
  const rsaKeyPair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['wrapKey', 'unwrapKey'],
  );
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', rsaKeyPair.privateKey);
  const salt = crypto.getRandomValues(new Uint8Array(PBKDF2_SALT_BYTES));
  const ivKs = crypto.getRandomValues(new Uint8Array(AES_GCM_IV_BYTES));
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const kek = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_MIN_ITERATIONS, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  const chiavePrivataCifrata = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ivKs }, kek, pkcs8);

  return {
    publicKey: rsaKeyPair.publicKey,
    keystore: {
      keyVersionId,
      chiavePrivataCifrataBase64: arrayBufferToBase64(chiavePrivataCifrata),
      saltBase64: arrayBufferToBase64(salt),
      ivBase64: arrayBufferToBase64(ivKs),
      iterazioniPbkdf2: PBKDF2_MIN_ITERATIONS,
    },
  };
}

function creaEdgeClientMock(override: Partial<ClientEdgeCdf> = {}): ClientEdgeCdf {
  return {
    invocaGet: vi.fn(),
    invocaPost: vi.fn(),
    ...override,
  };
}

function creaDtoPraticaBase(overrides: Partial<PraticaCifrataDto> = {}): PraticaCifrataDto {
  return {
    audit_id: 901,
    id: '11111111-1111-4111-8111-111111111111',
    codice_pratica: '#SGN-2026-0048',
    tipologia: 'MOLESTIE_MORALI_MOBBING',
    data_ricezione: '2026-11-16T10:00:00Z',
    stato_corrente: 'INVIATA',
    dek_cifrata_cdf: 'dGVzdA==',
    key_version_id: 'cdf-key-v1',
    segnalazione: {
      id: '22222222-2222-4222-8222-222222222222',
      payload_cifrato: 'dGVzdA==',
      iv: 'AAAAAAAAAAAAAAAA',
      versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
      data_invio: '2026-11-16T10:00:00Z',
    },
    integrazioni: [],
    cronologia_stati: [],
    ...overrides,
  };
}

/** Contenuto in chiaro della segnalazione, come composto dal client utente (E2EE). */
function creaContenutoSegnalazioneTest() {
  return {
    descrizione: 'Testo riservato segnalazione',
    eventiDiario: [
      {
        id: 'ev-2',
        dataEvento: '2026-10-22',
        oraEvento: '14:00',
        titolo: 'Esclusione dalle attività',
        luogo: 'Aula A3',
        descrizione: 'Secondo episodio',
        allegati: [
          { id: 'all-1', nomeFile: 'email.pdf', mimeType: 'application/pdf', dimensioneBytes: 2048 },
        ],
      },
      {
        id: 'ev-1',
        dataEvento: '2026-10-15',
        oraEvento: '10:30',
        luogo: 'Laboratorio',
        descrizione: 'Primo episodio',
        allegati: [],
      },
    ],
    allegatiAggiuntivi: [
      { id: 'all-2', nomeFile: 'chat.png', mimeType: 'image/png', dimensioneBytes: 4096 },
    ],
  };
}

async function creaDtoPraticaCifrataTest(
  publicKey: CryptoKey,
  keyVersionId: string,
  contenuto: object = creaContenutoSegnalazioneTest(),
): Promise<PraticaCifrataDto> {
  const dekPratica = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
  const wrappedDek = await crypto.subtle.wrapKey('raw', dekPratica, publicKey, { name: 'RSA-OAEP' });
  const segCifrata = await cifraJsonAesGcm(contenuto, dekPratica);

  return creaDtoPraticaBase({
    dek_cifrata_cdf: arrayBufferToBase64(wrappedDek),
    key_version_id: keyVersionId,
    segnalazione: {
      id: '22222222-2222-4222-8222-222222222222',
      ...segCifrata,
      versione_algoritmo: VERSIONE_ALGORITMO_E2EE,
      data_invio: '2026-11-16T10:00:00Z',
    },
  });
}

describe('GestorePratiche e Domain (RF_GCDF_01 / RF_GCDF_03)', () => {
  it('applica correttamente il pattern State distinguendo Inviata e stati terminali in sola lettura', () => {
    const inviata = ottieniStatoPratica('INVIATA');
    expect(inviata.isNuovaDaPrendereInCarico).toBe(true);
    expect(inviata.isSolaLettura).toBe(false);
    expect(inviata.puoTransitareVerso('PRESA_IN_CARICO')).toBe(true);

    const chiusa = ottieniStatoPratica('CHIUSA');
    const archiviata = ottieniStatoPratica('ARCHIVIATA');
    expect(chiusa.isSolaLettura).toBe(true);
    expect(archiviata.isSolaLettura).toBe(true);
    expect(chiusa.puoTransitareVerso('IN_LAVORAZIONE')).toBe(false);
  });

  it('decifra la pratica con chiave HSM/KMS, ordina cronologicamente gli eventi e notifica l’Observer senza dati in chiaro', async () => {
    const passphrase = FRASE_SBLOCCO_TEST_CDF;
    const keyVersionId = 'cdf-key-v1';

    const { publicKey, keystore } = await creaKeystoreRsaTest(passphrase, keyVersionId);
    const dtoMock = await creaDtoPraticaCifrataTest(publicKey, keyVersionId);
    const edgeClient = creaEdgeClientMock({ invocaGet: vi.fn().mockResolvedValue(dtoMock) });

    const hsm = new ServizioHSMKeystoreLocale();
    await hsm.sbloccaConPassphrase(keystore, passphrase);

    const observer: PraticaObserver = { aggiorna: vi.fn() };
    const gestore = new GestorePratiche(edgeClient, hsm);
    gestore.registraOsservatore(observer);

    const pratica = await gestore.ottieniDettPratica(dtoMock.id);

    expect(pratica.descrizione).toBe('Testo riservato segnalazione');
    expect(pratica.tipologia).toBe('Molestie morali / Mobbing');
    expect(pratica.eventiAllegati.map((e) => e.id)).toEqual(['ev-1', 'ev-2']);
    expect(pratica.eventiAllegati[1].titolo).toBe('Esclusione dalle attività');
    expect(pratica.allegati.map((a) => a.id)).toEqual(['all-1', 'all-2']);
    expect(pratica.allegati[0].eventoDiarioId).toBe('ev-2');
    expect(pratica.allegati[1].eventoDiarioId).toBeNull();
    expect(observer.aggiorna).toHaveBeenCalledWith(
      expect.objectContaining({
        idPratica: dtoMock.id,
        azione: 'CONSULTAZIONE_PRATICA',
        auditIdServer: 901,
        esito: 'SUCCESSO',
      }),
    );
    const eventoNotificato = JSON.stringify(vi.mocked(observer.aggiorna).mock.calls[0][0]);
    expect(eventoNotificato).not.toContain('Testo riservato segnalazione');
  });

  it('rifiuta la decifratura se il keystore HSM/KMS non è sbloccato', async () => {
    const hsmBloccato = new ServizioHSMKeystoreLocale();
    const edgeClient = creaEdgeClientMock({
      invocaGet: vi.fn().mockResolvedValue(creaDtoPraticaBase({ audit_id: 902 })),
    });

    const gestore = new GestorePratiche(edgeClient, hsmBloccato);
    await expect(
      gestore.ottieniDettPratica('11111111-1111-4111-8111-111111111111'),
    ).rejects.toThrow(/non sbloccata/i);
  });

  it('ordina l’elenco per nuove segnalazioni e data, notificando CONSULTAZIONE_ELENCO senza contenuti riservati', async () => {
    const edgeClient = creaEdgeClientMock({
      invocaGet: vi.fn().mockResolvedValue({
        pratiche: [
          {
            id: 'p-3',
            codicePratica: '#SGN-2026-0003',
            tipologia: 'Mobbing',
            dataRicezione: '2026-11-20T10:00:00Z',
            statoCorrente: 'IN_LAVORAZIONE',
            keyVersionId: 'v1',
            numeroEventiAllegati: 0,
          },
          {
            id: 'p-1',
            codicePratica: '#SGN-2026-0001',
            tipologia: 'Stalking',
            dataRicezione: '2026-11-01T10:00:00Z',
            statoCorrente: 'INVIATA',
            keyVersionId: 'v1',
            numeroEventiAllegati: 1,
          },
          {
            id: 'p-2',
            codicePratica: '#SGN-2026-0002',
            tipologia: 'Molestia morale',
            dataRicezione: '2026-11-15T10:00:00Z',
            statoCorrente: 'INVIATA',
            keyVersionId: 'v1',
            numeroEventiAllegati: 2,
          },
        ],
        kpi: {
          nuoveDaPrendereInCarico: 2,
          inLavorazione: 1,
          inAttesaIntegrazioni: 0,
          chiuseAnnoCorrente: 0,
        },
      }),
    });

    const observer: PraticaObserver = { aggiorna: vi.fn() };
    const gestore = new GestorePratiche(edgeClient, new ServizioHSMKeystoreLocale());
    gestore.registraOsservatore(observer);

    const risultato = await gestore.ottieniElencoSegnalazioni();

    expect(risultato.pratiche.map((p) => p.id)).toEqual(['p-2', 'p-1', 'p-3']);
    expect(observer.aggiorna).toHaveBeenCalledWith(
      expect.objectContaining({ azione: 'CONSULTAZIONE_ELENCO', esito: 'SUCCESSO' }),
    );
    const eventoNotificato = JSON.stringify(vi.mocked(observer.aggiorna).mock.calls[0][0]);
    expect(eventoNotificato).not.toContain('Stalking');
    expect(eventoNotificato).not.toContain('Molestia morale');
  });

  it('gestisce l’elenco vuoto restituendo pratiche assenti e KPI a zero', async () => {
    const edgeClient = creaEdgeClientMock({
      invocaGet: vi.fn().mockResolvedValue({
        pratiche: [],
        kpi: {
          nuoveDaPrendereInCarico: 0,
          inLavorazione: 0,
          inAttesaIntegrazioni: 0,
          chiuseAnnoCorrente: 0,
        },
      }),
    });
    const observer: PraticaObserver = { aggiorna: vi.fn() };
    const gestore = new GestorePratiche(edgeClient, new ServizioHSMKeystoreLocale());
    gestore.registraOsservatore(observer);

    const risultato = await gestore.ottieniElencoSegnalazioni();

    expect(risultato.pratiche).toEqual([]);
    expect(risultato.kpi.nuoveDaPrendereInCarico).toBe(0);
    expect(observer.aggiorna).toHaveBeenCalledWith(
      expect.objectContaining({ azione: 'CONSULTAZIONE_ELENCO', esito: 'SUCCESSO' }),
    );
  });

  it('notifica l’esito ERRORE quando il caricamento dell’elenco fallisce', async () => {
    const edgeClient = creaEdgeClientMock({
      invocaGet: vi.fn().mockRejectedValue(new Error('rete non disponibile')),
    });
    const observer: PraticaObserver = { aggiorna: vi.fn() };
    const gestore = new GestorePratiche(edgeClient, new ServizioHSMKeystoreLocale());
    gestore.registraOsservatore(observer);

    await expect(gestore.ottieniElencoSegnalazioni()).rejects.toThrow(/rete non disponibile/i);
    expect(observer.aggiorna).toHaveBeenCalledWith(
      expect.objectContaining({ azione: 'CONSULTAZIONE_ELENCO', esito: 'ERRORE' }),
    );
  });

  it('restituisce un dettaglio decifrato anche senza eventi del diario e allegati', async () => {
    const passphrase = FRASE_SBLOCCO_TEST_CDF;
    const keyVersionId = 'cdf-key-v1';
    const { publicKey, keystore } = await creaKeystoreRsaTest(passphrase, keyVersionId);
    const dto = await creaDtoPraticaCifrataTest(publicKey, keyVersionId, {
      descrizione: 'Testo riservato segnalazione',
    });

    const hsm = new ServizioHSMKeystoreLocale();
    await hsm.sbloccaConPassphrase(keystore, passphrase);
    const gestore = new GestorePratiche(
      creaEdgeClientMock({ invocaGet: vi.fn().mockResolvedValue(dto) }),
      hsm,
    );

    const pratica = await gestore.ottieniDettPratica(dto.id);

    expect(pratica.descrizione).toBe('Testo riservato segnalazione');
    expect(pratica.eventiAllegati).toEqual([]);
    expect(pratica.allegati).toEqual([]);
  });

  it('TC-UNIT-590 — decifra e restituisce le integrazioni cifrate associate alla pratica', async () => {
    const passphrase = FRASE_SBLOCCO_TEST_CDF;
    const keyVersionId = 'cdf-key-v1';
    const { publicKey, keystore } = await creaKeystoreRsaTest(passphrase, keyVersionId);
    const dto = await creaDtoPraticaCifrataTest(publicKey, keyVersionId, {
      descrizione: 'Segnalazione iniziale.',
    });
    const dekIntegrazione = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt'],
    );
    const wrappedDek = await crypto.subtle.wrapKey(
      'raw',
      dekIntegrazione,
      publicKey,
      { name: 'RSA-OAEP' },
    );
    const payload = await cifraJsonAesGcm(
      {
        notaEsplicativa: 'Documento aggiuntivo richiesto.',
        eventiDiario: [],
        nuoviAllegati: [
          {
            id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
            nomeFile: 'documento.pdf',
            mimeType: 'application/pdf',
            dimensioneBytes: 1200,
          },
        ],
      },
      dekIntegrazione,
    );
    dto.integrazioni = [
      {
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        ...payload,
        versione_algoritmo: VERSIONE_ALGORITMO_E2EE,
        dek_cifrata_cdf: arrayBufferToBase64(wrappedDek),
        key_version_id: keyVersionId,
        data_invio: '2026-12-09T10:00:00Z',
      },
    ];

    const hsm = new ServizioHSMKeystoreLocale();
    await hsm.sbloccaConPassphrase(keystore, passphrase);
    const gestore = new GestorePratiche(
      creaEdgeClientMock({ invocaGet: vi.fn().mockResolvedValue(dto) }),
      hsm,
    );

    const pratica = await gestore.ottieniDettPratica(dto.id);

    expect(pratica.integrazioni).toHaveLength(1);
    expect(pratica.integrazioni[0].notaEsplicativa).toBe('Documento aggiuntivo richiesto.');
    expect(pratica.integrazioni[0].allegati[0].nomeFile).toBe('documento.pdf');
  });

  it('rifiuta la decifratura se la versione della chiave non è presente nel keystore sbloccato', async () => {
    const passphrase = FRASE_SBLOCCO_TEST_CDF;
    const { publicKey, keystore } = await creaKeystoreRsaTest(passphrase, 'cdf-key-v1');
    const dto = await creaDtoPraticaCifrataTest(publicKey, 'cdf-key-v2');

    const hsm = new ServizioHSMKeystoreLocale();
    await hsm.sbloccaConPassphrase(keystore, passphrase);
    const gestore = new GestorePratiche(
      creaEdgeClientMock({ invocaGet: vi.fn().mockResolvedValue(dto) }),
      hsm,
    );

    await expect(gestore.ottieniDettPratica(dto.id)).rejects.toMatchObject({
      codice: 'VERSIONE_CHIAVE_NON_DISPONIBILE',
      keyVersionId: 'cdf-key-v2',
    });
  });

  it('valida passphrase e iterazioni PBKDF2 minime del keystore CDF', async () => {
    const passphrase = FRASE_SBLOCCO_TEST_CDF;
    const { keystore } = await creaKeystoreRsaTest(passphrase, 'cdf-key-v1');
    const hsm = new ServizioHSMKeystoreLocale();

    await expect(hsm.sbloccaConPassphrase(keystore, 'corta')).rejects.toMatchObject({
      codice: 'PASSPHRASE_NON_VALIDA',
    });
    await expect(
      hsm.sbloccaConPassphrase({ ...keystore, iterazioniPbkdf2: 1000 }, passphrase),
    ).rejects.toMatchObject({ codice: 'PASSPHRASE_NON_VALIDA' });
  });

  it('segnala DECIFRATURA_FALLITA quando il payload cifrato della segnalazione è corrotto', async () => {
    const passphrase = FRASE_SBLOCCO_TEST_CDF;
    const keyVersionId = 'cdf-key-v1';
    const { publicKey, keystore } = await creaKeystoreRsaTest(passphrase, keyVersionId);
    const dto = await creaDtoPraticaCifrataTest(publicKey, keyVersionId);
    dto.segnalazione.payload_cifrato = bytesToBase64(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    dto.segnalazione.iv = bytesToBase64(
      crypto.getRandomValues(new Uint8Array(AES_GCM_IV_BYTES)),
    );

    const hsm = new ServizioHSMKeystoreLocale();
    await hsm.sbloccaConPassphrase(keystore, passphrase);
    const gestore = new GestorePratiche(
      creaEdgeClientMock({ invocaGet: vi.fn().mockResolvedValue(dto) }),
      hsm,
    );

    const errore = await gestore.ottieniDettPratica(dto.id).catch((e: unknown) => e);

    expect(errore).toBeInstanceOf(ErroreCrittografiaHsm);
    expect((errore as ErroreCrittografiaHsm).codice).toBe('DECIFRATURA_FALLITA');
  });

  it('rifiuta un identificativo pratica mancante senza invocare la rete', async () => {
    const edgeClient = creaEdgeClientMock();
    const gestore = new GestorePratiche(edgeClient, new ServizioHSMKeystoreLocale());

    await expect(gestore.ottieniDettPratica('')).rejects.toThrow(/mancante/i);
    expect(edgeClient.invocaGet).not.toHaveBeenCalled();
  });

  it('mostra come testo la tipologia sconosciuta senza interrompere l\'elenco', async () => {
    const edgeClient = creaEdgeClientMock({
      invocaGet: vi.fn().mockResolvedValue({
        pratiche: [
          {
            id: 'p-1',
            codicePratica: '#SGN-2026-0001',
            tipologia: 'STALKING',
            dataRicezione: '2026-11-01T10:00:00Z',
            statoCorrente: 'INVIATA',
            keyVersionId: 'v1',
            numeroEventiAllegati: 0,
          },
          {
            id: 'p-2',
            codicePratica: '#SGN-2026-0002',
            tipologia: 'NUOVO_CODICE',
            dataRicezione: '2026-11-02T10:00:00Z',
            statoCorrente: 'CHIUSA',
            keyVersionId: 'v1',
            numeroEventiAllegati: 0,
          },
        ],
        kpi: {
          nuoveDaPrendereInCarico: 1,
          inLavorazione: 0,
          inAttesaIntegrazioni: 0,
          chiuseAnnoCorrente: 1,
        },
      }),
    });
    const gestore = new GestorePratiche(edgeClient, new ServizioHSMKeystoreLocale());

    const risultato = await gestore.ottieniElencoSegnalazioni();

    expect(risultato.pratiche.map((p) => p.tipologia)).toEqual(['Stalking', 'NUOVO_CODICE']);
  });
});

describe('ServizioHSMKeystoreLocale: ciclo di vita della chiave privata CDF', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('azzera la chiave privata quando la sessione viene azzerata (logout)', async () => {
    setActivePinia(createPinia());
    const { keystore } = await creaKeystoreRsaTest(FRASE_SBLOCCO_TEST_CDF, 'cdf-key-v1');
    const hsm = new ServizioHSMKeystoreLocale();
    await hsm.sbloccaConPassphrase(keystore, FRASE_SBLOCCO_TEST_CDF);
    expect(hsm.isSbloccato()).toBe(true);

    useSessioneStore().azzeraSessione();

    expect(hsm.isSbloccato()).toBe(false);
  });

  it('azzera la chiave privata dopo il timeout di inattività', async () => {
    vi.useFakeTimers();
    const { keystore } = await creaKeystoreRsaTest(FRASE_SBLOCCO_TEST_CDF, 'cdf-key-v1');
    const hsm = new ServizioHSMKeystoreLocale();
    await hsm.sbloccaConPassphrase(keystore, FRASE_SBLOCCO_TEST_CDF);
    expect(hsm.isSbloccato()).toBe(true);

    vi.advanceTimersByTime(TIMEOUT_INATTIVITA_HSM_MS + 1);

    expect(hsm.isSbloccato()).toBe(false);
  });

  it('segnala la versione di chiave richiesta anche quando il keystore è bloccato', async () => {
    const hsm = new ServizioHSMKeystoreLocale();

    await expect(
      hsm.unwrapDekPratica({ dekCifrataBase64: 'dGVzdA==', keyVersionId: 'cdf-key-2025-v1' }),
    ).rejects.toMatchObject({
      codice: 'KEYSTORE_NON_SBLOCCATO',
      keyVersionId: 'cdf-key-2025-v1',
    });
  });

  it('espone lo stato di sblocco in modo reattivo (sblocco e blocco manuale)', async () => {
    const { keystore } = await creaKeystoreRsaTest(FRASE_SBLOCCO_TEST_CDF, 'cdf-key-v1');
    const hsm = new ServizioHSMKeystoreLocale();
    const sbloccato = computed(() => hsm.isSbloccato());
    expect(sbloccato.value).toBe(false);

    await hsm.sbloccaConPassphrase(keystore, FRASE_SBLOCCO_TEST_CDF);
    expect(sbloccato.value).toBe(true);

    hsm.blocca();
    expect(sbloccato.value).toBe(false);
  });
});

describe('GestorePratiche: sblocco del keystore durante apertura pratica', () => {
  it('riprova la decifratura senza una seconda consultazione auditata sul server', async () => {
    const keyVersionId = 'cdf-key-2025-v1';
    const { publicKey, keystore } = await creaKeystoreRsaTest(FRASE_SBLOCCO_TEST_CDF, keyVersionId);
    const dto = await creaDtoPraticaCifrataTest(publicKey, keyVersionId);
    const invocaGet = vi.fn().mockResolvedValue(dto);
    const hsm = new ServizioHSMKeystoreLocale();
    const gestore = new GestorePratiche(creaEdgeClientMock({ invocaGet }), hsm);

    await expect(gestore.ottieniDettPratica(dto.id)).rejects.toMatchObject({
      codice: 'KEYSTORE_NON_SBLOCCATO',
      keyVersionId,
    });
    await hsm.sbloccaConPassphrase(keystore, FRASE_SBLOCCO_TEST_CDF);
    const pratica = await gestore.riprovaDecifratura(dto.id);

    expect(pratica.descrizione).toBe('Testo riservato segnalazione');
    expect(invocaGet).toHaveBeenCalledTimes(1);
  });

  it('senza fascicolo in attesa riprovaDecifratura equivale a una nuova apertura', async () => {
    const keyVersionId = 'cdf-key-v1';
    const { publicKey, keystore } = await creaKeystoreRsaTest(FRASE_SBLOCCO_TEST_CDF, keyVersionId);
    const dto = await creaDtoPraticaCifrataTest(publicKey, keyVersionId);
    const invocaGet = vi.fn().mockResolvedValue(dto);
    const hsm = new ServizioHSMKeystoreLocale();
    await hsm.sbloccaConPassphrase(keystore, FRASE_SBLOCCO_TEST_CDF);

    await new GestorePratiche(creaEdgeClientMock({ invocaGet }), hsm).riprovaDecifratura(dto.id);

    expect(invocaGet).toHaveBeenCalledTimes(1);
  });

  it('una nuova apertura scarica di nuovo il fascicolo (nuova consultazione auditata)', async () => {
    const dto = creaDtoPraticaBase();
    const invocaGet = vi.fn().mockResolvedValue(dto);
    const gestore = new GestorePratiche(creaEdgeClientMock({ invocaGet }), new ServizioHSMKeystoreLocale());

    await expect(gestore.ottieniDettPratica(dto.id)).rejects.toBeInstanceOf(ErroreCrittografiaHsm);
    await expect(gestore.ottieniDettPratica(dto.id)).rejects.toBeInstanceOf(ErroreCrittografiaHsm);

    expect(invocaGet).toHaveBeenCalledTimes(2);
  });
});

describe('GestorePratiche: presa in carico della segnalazione (RF_GCDF_03 / UC_CDF_01)', () => {
  const ID_PRATICA = '11111111-1111-4111-8111-000000000001';

  const RISPOSTA_OK: RispostaPresaInCaricoDTO = {
    idPratica: ID_PRATICA,
    codicePratica: 'PH-2026-ABC123',
    statoPrecedente: 'INVIATA',
    statoCorrente: 'PRESA_IN_CARICO',
    idTransizione: '33333333-3333-4333-8333-000000000001',
    auditId: 42,
    dataTransizione: '2026-12-08T11:00:00.000Z',
    notificaInviata: true,
  };

  it('invoca pratica-prendi-in-carico con idPratica, restituisce il DTO e notifica l’Observer con esito SUCCESSO', async () => {
    const invocaPost = vi.fn().mockResolvedValue(RISPOSTA_OK);
    const observer: PraticaObserver = { aggiorna: vi.fn() };
    const gestore = new GestorePratiche(
      creaEdgeClientMock({ invocaPost }),
      new ServizioHSMKeystoreLocale(),
    );
    gestore.registraOsservatore(observer);

    const esito = await gestore.prendiInCarico(ID_PRATICA, 'INVIATA');

    expect(invocaPost).toHaveBeenCalledWith('pratica-prendi-in-carico', { idPratica: ID_PRATICA });
    expect(esito).toEqual(RISPOSTA_OK);
    expect(observer.aggiorna).toHaveBeenCalledWith(
      expect.objectContaining({
        idPratica: ID_PRATICA,
        codicePratica: 'PH-2026-ABC123',
        azione: 'PRESA_IN_CARICO',
        statoCorrente: 'PRESA_IN_CARICO',
        auditIdServer: 42,
        esito: 'SUCCESSO',
      }),
    );
  });

  it('rifiuta localmente pratiche ARCHIVIATA/CHIUSA o già PRESA_IN_CARICO senza chiamare la rete', async () => {
    const invocaPost = vi.fn();
    const gestore = new GestorePratiche(
      creaEdgeClientMock({ invocaPost }),
      new ServizioHSMKeystoreLocale(),
    );

    await expect(gestore.prendiInCarico(ID_PRATICA, 'ARCHIVIATA')).rejects.toMatchObject({
      name: 'ErrorePresaInCarico',
      codice: 'PRATICA_SOLA_LETTURA',
    });
    await expect(gestore.prendiInCarico(ID_PRATICA, 'CHIUSA')).rejects.toMatchObject({
      name: 'ErrorePresaInCarico',
      codice: 'PRATICA_SOLA_LETTURA',
    });
    await expect(gestore.prendiInCarico(ID_PRATICA, 'PRESA_IN_CARICO')).rejects.toMatchObject({
      name: 'ErrorePresaInCarico',
      codice: 'PRATICA_GIA_PRESA_IN_CARICO',
    });
    await expect(gestore.prendiInCarico('')).rejects.toMatchObject({
      name: 'ErrorePresaInCarico',
      codice: 'TRANSIZIONE_NON_VALIDA',
    });

    expect(invocaPost).not.toHaveBeenCalled();
  });

  it('notifica esito ERRORE e propaga ErrorePresaInCarico o errore server su risposta 409/500', async () => {
    const conflitto = new ErrorePresaInCarico({
      codice: 'PRATICA_GIA_PRESA_IN_CARICO',
      messaggio: 'Pratica già presa in carico da un altro CDF.',
      status: 409,
    });
    const invocaPost = vi.fn().mockRejectedValueOnce(conflitto).mockRejectedValueOnce(new Error('Errore 500'));
    const observer: PraticaObserver = { aggiorna: vi.fn() };
    const gestore = new GestorePratiche(
      creaEdgeClientMock({ invocaPost }),
      new ServizioHSMKeystoreLocale(),
    );
    gestore.registraOsservatore(observer);

    await expect(gestore.prendiInCarico(ID_PRATICA, 'INVIATA')).rejects.toBe(conflitto);
    await expect(gestore.prendiInCarico(ID_PRATICA, 'INVIATA')).rejects.toThrow('Errore 500');

    expect(observer.aggiorna).toHaveBeenCalledTimes(2);
    expect(observer.aggiorna).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ idPratica: ID_PRATICA, azione: 'PRESA_IN_CARICO', esito: 'ERRORE' }),
    );
    expect(observer.aggiorna).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ idPratica: ID_PRATICA, azione: 'PRESA_IN_CARICO', esito: 'ERRORE' }),
    );
  });

  it('invocaEdgeFunctionPost converte in ErrorePresaInCarico leggibile anche 403/MFA, 404 e 500 ERRORE_AUDIT_O_PERSISTENZA', async () => {
    const casi = [
      { status: 403, codice: 'MFA_RICHIESTA', messaggio: 'Autenticazione a due fattori (MFA) obbligatoria.' },
      { status: 404, codice: 'PRATICA_NON_TROVATA', messaggio: 'Pratica non trovata.' },
      { status: 409, codice: 'PRATICA_SOLA_LETTURA', messaggio: 'Pratica archiviata in sola lettura.' },
      { status: 500, codice: 'ERRORE_AUDIT_O_PERSISTENZA', messaggio: 'Impossibile completare la presa in carico auditata.' },
    ] as const;

    for (const caso of casi) {
      const invoke = vi.fn().mockResolvedValue({
        data: null,
        error: {
          message: 'Edge Function returned a non-2xx status code',
          context: new Response(JSON.stringify({ codice: caso.codice, messaggio: caso.messaggio }), {
            status: caso.status,
            headers: { 'Content-Type': 'application/json' },
          }),
        },
      });
      vi.mocked(getSupabaseClient).mockReturnValue({ functions: { invoke } } as never);

      await expect(
        invocaEdgeFunctionPost('pratica-prendi-in-carico', { idPratica: ID_PRATICA }),
      ).rejects.toMatchObject({
        name: 'ErrorePresaInCarico',
        codice: caso.codice,
        message: caso.messaggio,
        status: caso.status,
      });
    }
  });
});
