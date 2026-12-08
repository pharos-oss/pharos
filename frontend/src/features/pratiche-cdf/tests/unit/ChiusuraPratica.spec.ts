import { describe, expect, it, vi } from 'vitest';
import {
  PBKDF2_MIN_ITERATIONS,
  bytesToBase64,
} from '../../../../core/crypto/gestoreCifraturaClient';

vi.mock('../../../../core/supabase/client', () => ({
  getSupabaseClient: vi.fn(),
  supabase: null,
}));
import {
  etichettaEsitoPratica,
  richiedeNotaConclusivaObbligatoria,
} from '../../domain/esitoPratica';
import type { EventoOperativoPratica } from '../../domain/PraticaAuditObserver';
import { GestorePratiche, type ClientEdgeCdf } from '../../services/GestorePratiche';
import {
  ServizioHSMKeystoreLocale,
  VERSIONE_ALGORITMO_E2EE_PRATICA,
} from '../../services/ServizioHSMKeystoreLocale';
import {
  ErroreChiusuraPratica,
  type KeystoreCifratoCdfDto,
  type PraticaCifrataDto,
  type RispostaChiusuraPraticaDTO,
} from '../../types/pratica';

const PASSPHRASE_VALIDA = 'passphrase-cdf-molto-robusta-2026-test';
const KEY_VERSION = 'cdf-key-2026-v1';

async function preparaAmbienteCrittograficoCdf(): Promise<{
  hsm: ServizioHSMKeystoreLocale;
  dtoPratica: PraticaCifrataDto;
  dekPratica: CryptoKey;
}> {
  const subtle = globalThis.crypto.subtle;
  const rsa = await subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['wrapKey', 'unwrapKey'],
  );

  // Cifra la chiave privata RSA nel formato keystore CDF (PBKDF2 + AES-GCM)
  const pkcs8 = new Uint8Array(await subtle.exportKey('pkcs8', rsa.privateKey));
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const ivKeystore = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const baseKey = await subtle.importKey(
    'raw',
    new TextEncoder().encode(PASSPHRASE_VALIDA),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const kek = await subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_MIN_ITERATIONS, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  const keystoreCifrato = new Uint8Array(
    await subtle.encrypt({ name: 'AES-GCM', iv: ivKeystore }, kek, pkcs8),
  );

  const keystoreDto: KeystoreCifratoCdfDto = {
    keyVersionId: KEY_VERSION,
    chiavePrivataCifrataBase64: bytesToBase64(keystoreCifrato),
    saltBase64: bytesToBase64(salt),
    ivBase64: bytesToBase64(ivKeystore),
    iterazioniPbkdf2: PBKDF2_MIN_ITERATIONS,
  };

  const hsm = new ServizioHSMKeystoreLocale();
  await hsm.sbloccaConPassphrase(keystoreDto, PASSPHRASE_VALIDA);

  // Crea DEK_Pratica e payload cifrato della segnalazione
  const dekPratica = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
  const dekWrappata = new Uint8Array(
    await subtle.wrapKey('raw', dekPratica, rsa.publicKey, { name: 'RSA-OAEP' }),
  );
  const ivSegnalazione = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const payloadSegnalazione = new Uint8Array(
    await subtle.encrypt(
      { name: 'AES-GCM', iv: ivSegnalazione },
      dekPratica,
      new TextEncoder().encode(JSON.stringify({ descrizione: 'Segnalazione cifrata di test.' })),
    ),
  );

  const dtoPratica: PraticaCifrataDto = {
    audit_id: 10,
    id: '11111111-1111-4111-8111-000000000001',
    codice_pratica: 'PH-2026-CHI001',
    tipologia: 'MOLESTIE_MORALI_MOBBING',
    data_ricezione: '2026-12-08T10:00:00.000Z',
    stato_corrente: 'IN_LAVORAZIONE',
    sola_lettura: false,
    dek_cifrata_cdf: bytesToBase64(dekWrappata),
    key_version_id: KEY_VERSION,
    segnalazione: {
      id: '22222222-2222-4222-8222-000000000001',
      payload_cifrato: bytesToBase64(payloadSegnalazione),
      iv: bytesToBase64(ivSegnalazione),
      versione_algoritmo: VERSIONE_ALGORITMO_E2EE_PRATICA,
      data_invio: '2026-12-08T10:00:00.000Z',
    },
    integrazioni: [],
    cronologia_stati: [],
    esito_pratica: null,
  };

  return { hsm, dtoPratica, dekPratica };
}

describe('RF_GCDF_06 — Chiusura formale della pratica (Unit)', () => {
  it('mappa le etichette degli esiti e la regola di obbligatorietà per NON_PROCEDIBILE', () => {
    expect(etichettaEsitoPratica('RISOLTA_PROCEDURA_INFORMALE')).toBe(
      'Risolta con procedura informale',
    );
    expect(etichettaEsitoPratica('AVVIATA_PROCEDURA_FORMALE')).toBe('Avviata procedura formale');
    expect(etichettaEsitoPratica('NON_PROCEDIBILE')).toBe('Non procedibile');

    expect(richiedeNotaConclusivaObbligatoria('NON_PROCEDIBILE')).toBe(true);
    expect(richiedeNotaConclusivaObbligatoria('RISOLTA_PROCEDURA_INFORMALE')).toBe(false);
    expect(richiedeNotaConclusivaObbligatoria('AVVIATA_PROCEDURA_FORMALE')).toBe(false);
    expect(richiedeNotaConclusivaObbligatoria(null)).toBe(false);
  });

  it('cifra E2EE la nota conclusiva con DEK_Pratica (zero plaintext) e notifica gli osservatori', async () => {
    const { hsm, dtoPratica, dekPratica } = await preparaAmbienteCrittograficoCdf();
    const notaInChiaro = 'Motivazione riservata: segnalazione fuori perimetro di competenza.';

    const rispostaServer: RispostaChiusuraPraticaDTO = {
      idPratica: dtoPratica.id,
      codicePratica: dtoPratica.codice_pratica,
      statoPrecedente: 'IN_LAVORAZIONE',
      statoCorrente: 'CHIUSA',
      solaLettura: true,
      idEsito: '33333333-3333-4333-8333-000000000001',
      esitoPratica: 'NON_PROCEDIBILE',
      dataChiusura: '2026-12-09T11:30:00.000Z',
      idTransizione: '44444444-4444-4444-8444-000000000001',
      auditId: 55,
      notificaInviata: true,
    };

    const invocaPost = vi.fn().mockResolvedValue(rispostaServer);
    const edgeClient: ClientEdgeCdf = {
      invocaGet: vi.fn().mockResolvedValue(dtoPratica),
      invocaPost,
    };

    const gestore = new GestorePratiche(edgeClient, hsm);
    const eventi: EventoOperativoPratica[] = [];
    gestore.registraOsservatore({
      aggiorna: (e) => {
        eventi.push(e);
      },
    });

    await gestore.ottieniDettPratica(dtoPratica.id);
    const esito = await gestore.chiudiPratica({
      idPratica: dtoPratica.id,
      esito: 'NON_PROCEDIBILE',
      notaConclusiva: notaInChiaro,
      statoAttuale: 'IN_LAVORAZIONE',
    });

    expect(esito.statoCorrente).toBe('CHIUSA');
    expect(esito.solaLettura).toBe(true);
    expect(invocaPost).toHaveBeenCalledTimes(1);

    const [endpoint, bodyInviato] = invocaPost.mock.calls[0] as [
      string,
      {
        idPratica: string;
        esito: string;
        notaConclusivaCifrata: string;
        iv: string;
        versioneAlgoritmo: string;
      },
    ];
    expect(endpoint).toBe('pratica-chiudi');
    expect(bodyInviato.esito).toBe('NON_PROCEDIBILE');
    expect(bodyInviato.notaConclusivaCifrata).toBeTruthy();
    expect(bodyInviato.notaConclusivaCifrata).not.toContain(notaInChiaro);
    expect(bodyInviato.iv).toHaveLength(16);

    // Verifica round-trip: la nota cifrata è decifrabile con la stessa DEK_Pratica
    const decifrata = await hsm.decifraPayloadJson<{ testo: string }>({
      payloadCifratoBase64: bodyInviato.notaConclusivaCifrata,
      ivBase64: bodyInviato.iv,
      dekPratica,
    });
    expect(decifrata.testo).toBe(notaInChiaro);

    const eventoChiusura = eventi.find((e) => e.azione === 'CHIUSURA_PRATICA');
    expect(eventoChiusura?.esito).toBe('SUCCESSO');
    expect(eventoChiusura?.auditIdServer).toBe(55);
  });

  it('decifra esito_pratica durante ottieniDettPratica per una pratica già chiusa', async () => {
    const { hsm, dtoPratica, dekPratica } = await preparaAmbienteCrittograficoCdf();
    const notaCifrata = await hsm.cifraPayloadJson({
      payload: { testo: 'Percorso informale concluso con esito positivo.' },
      dekPratica,
    });

    dtoPratica.stato_corrente = 'CHIUSA';
    dtoPratica.sola_lettura = true;
    dtoPratica.esito_pratica = {
      id: '33333333-3333-4333-8333-000000000002',
      esito: 'RISOLTA_PROCEDURA_INFORMALE',
      nota_conclusiva_cifrata: notaCifrata.payloadCifratoBase64,
      iv: notaCifrata.ivBase64,
      versione_algoritmo: notaCifrata.versioneAlgoritmo,
      data_chiusura: '2026-12-09T12:00:00.000Z',
    };

    const gestore = new GestorePratiche(
      {
        invocaGet: vi.fn().mockResolvedValue(dtoPratica),
        invocaPost: vi.fn(),
      },
      hsm,
    );

    const pratica = await gestore.ottieniDettPratica(dtoPratica.id);
    expect(pratica.statoCorrente).toBe('CHIUSA');
    expect(pratica.solaLettura).toBe(true);
    expect(pratica.esitoPratica?.esito).toBe('RISOLTA_PROCEDURA_INFORMALE');
    expect(pratica.esitoPratica?.notaConclusiva).toBe(
      'Percorso informale concluso con esito positivo.',
    );
  });

  it('rifiuta lato client gli edge case: esito mancante, NON_PROCEDIBILE senza nota, stato INVIATA o sola lettura', async () => {
    const { hsm } = await preparaAmbienteCrittograficoCdf();
    const invocaPost = vi.fn();
    const gestore = new GestorePratiche({ invocaGet: vi.fn(), invocaPost }, hsm);

    await expect(
      gestore.chiudiPratica({
        idPratica: 'p-1',
        esito: null,
        statoAttuale: 'PRESA_IN_CARICO',
      }),
    ).rejects.toMatchObject({ codice: 'ESITO_NON_SELEZIONATO' });

    await expect(
      gestore.chiudiPratica({
        idPratica: 'p-1',
        esito: 'NON_PROCEDIBILE',
        notaConclusiva: '   ',
        statoAttuale: 'IN_LAVORAZIONE',
      }),
    ).rejects.toMatchObject({ codice: 'NOTA_OBBLIGATORIA_NON_PROCEDIBILE' });

    await expect(
      gestore.chiudiPratica({
        idPratica: 'p-1',
        esito: 'RISOLTA_PROCEDURA_INFORMALE',
        statoAttuale: 'CHIUSA',
      }),
    ).rejects.toThrow(ErroreChiusuraPratica);

    await expect(
      gestore.chiudiPratica({
        idPratica: 'p-1',
        esito: 'RISOLTA_PROCEDURA_INFORMALE',
        statoAttuale: 'ARCHIVIATA',
      }),
    ).rejects.toMatchObject({ codice: 'PRATICA_SOLA_LETTURA' });

    await expect(
      gestore.chiudiPratica({
        idPratica: 'p-1',
        esito: 'RISOLTA_PROCEDURA_INFORMALE',
        statoAttuale: 'INVIATA',
      }),
    ).rejects.toMatchObject({ codice: 'PRATICA_NON_PRESA_IN_CARICO' });

    expect(invocaPost).not.toHaveBeenCalled();
  });
});
