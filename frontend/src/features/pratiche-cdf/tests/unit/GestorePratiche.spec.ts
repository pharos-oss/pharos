import { describe, expect, it, vi } from 'vitest';
import {
  AES_GCM_IV_BYTES,
  PBKDF2_MIN_ITERATIONS,
  PBKDF2_SALT_BYTES,
  VERSIONE_ALGORITMO_DIARIO,
  VERSIONE_ALGORITMO_E2EE,
  bytesToBase64,
} from '../../../../core/crypto/gestoreCifraturaClient';
import type { PraticaObserver } from '../../domain/PraticaAuditObserver';
import { ottieniStatoPratica } from '../../domain/StatoPraticaState';
import { GestorePratiche, type ClientEdgeCdf } from '../../services/GestorePratiche';
import { ServizioHSMKeystoreLocale } from '../../services/ServizioHSMKeystoreLocale';
import type { PraticaCifrataDto } from '../../types/pratica';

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

function creaDtoPraticaBase(overrides: Partial<PraticaCifrataDto> = {}): PraticaCifrataDto {
  return {
    audit_id: 901,
    id: '11111111-1111-4111-8111-111111111111',
    codice_pratica: '#SGN-2026-0048',
    tipologia: 'Molestia morale',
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
    eventi_allegati: [],
    allegati: [],
    cronologia_stati: [],
    ...overrides,
  };
}

async function creaDtoPraticaCifrataTest(
  publicKey: CryptoKey,
  keyVersionId: string,
): Promise<PraticaCifrataDto> {
  const dekPratica = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
  const wrappedDek = await crypto.subtle.wrapKey('raw', dekPratica, publicKey, { name: 'RSA-OAEP' });
  const segCifrata = await cifraJsonAesGcm({ descrizione: 'Testo riservato segnalazione' }, dekPratica);
  const ev2Cifrato = await cifraJsonAesGcm({ luogo: 'Aula A3', descrizione: 'Secondo episodio' }, dekPratica);
  const ev1Cifrato = await cifraJsonAesGcm({ luogo: 'Laboratorio', descrizione: 'Primo episodio' }, dekPratica);

  return creaDtoPraticaBase({
    dek_cifrata_cdf: arrayBufferToBase64(wrappedDek),
    key_version_id: keyVersionId,
    segnalazione: {
      id: '22222222-2222-4222-8222-222222222222',
      ...segCifrata,
      versione_algoritmo: VERSIONE_ALGORITMO_E2EE,
      data_invio: '2026-11-16T10:00:00Z',
    },
    eventi_allegati: [
      {
        id: 'ev-2',
        data_evento: '2026-10-22',
        ora_evento: '14:00:00',
        data_inserimento: '2026-10-22T18:00:00Z',
        ...ev2Cifrato,
        versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
      },
      {
        id: 'ev-1',
        data_evento: '2026-10-15',
        ora_evento: '10:30:00',
        data_inserimento: '2026-10-15T12:00:00Z',
        ...ev1Cifrato,
        versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
      },
    ],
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
    const passphrase = 'passphrase-cdf-molto-robusta-2026!';
    const keyVersionId = 'cdf-key-v1';

    const { publicKey, keystore } = await creaKeystoreRsaTest(passphrase, keyVersionId);
    const dtoMock = await creaDtoPraticaCifrataTest(publicKey, keyVersionId);
    const edgeClient: ClientEdgeCdf = { invocaGet: vi.fn().mockResolvedValue(dtoMock) };

    const hsm = new ServizioHSMKeystoreLocale();
    await hsm.sbloccaConPassphrase(keystore, passphrase);

    const observer: PraticaObserver = { aggiorna: vi.fn() };
    const gestore = new GestorePratiche(edgeClient, hsm);
    gestore.registraOsservatore(observer);

    const pratica = await gestore.ottieniDettPratica(dtoMock.id);

    expect(pratica.descrizione).toBe('Testo riservato segnalazione');
    expect(pratica.eventiAllegati.map((e) => e.id)).toEqual(['ev-1', 'ev-2']);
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
    const edgeClient: ClientEdgeCdf = {
      invocaGet: vi.fn().mockResolvedValue(creaDtoPraticaBase({ audit_id: 902 })),
    };

    const gestore = new GestorePratiche(edgeClient, hsmBloccato);
    await expect(
      gestore.ottieniDettPratica('11111111-1111-4111-8111-111111111111'),
    ).rejects.toThrow(/non sbloccata/i);
  });
});
