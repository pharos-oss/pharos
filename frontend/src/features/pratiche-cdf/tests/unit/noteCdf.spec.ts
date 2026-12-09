import { describe, expect, it } from 'vitest';
import { AES_GCM_IV_BYTES, base64ToBytes } from '../../../../core/crypto/gestoreCifraturaClient';
import { cifraNotaCdf, decifraNoteCdf } from '../../services/noteCdf';
import type {
  IServizioHSM,
  NotaCdfCifrataDto,
  RichiestaDecifraturaPayloadHsm,
} from '../../types/pratica';

async function nuovaDek(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** HSM finto: decifra con la DEK ricevuta, come `ServizioHSMKeystoreLocale.decifraPayloadJson`. */
const hsmFinto = {
  decifraPayloadJson: async ({ payloadCifratoBase64, ivBase64, dekPratica }: RichiestaDecifraturaPayloadHsm) => {
    const chiaro = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(ivBase64) },
      dekPratica,
      base64ToBytes(payloadCifratoBase64),
    );
    return JSON.parse(new TextDecoder().decode(chiaro));
  },
} as unknown as IServizioHSM;

describe('note cifrate del CDF (RF_GCDF_04)', () => {
  it('TC-UNIT-508.18 — cifra la nota in AES-GCM con IV a 96 bit nel formato letto dall’utente', async () => {
    const dek = await nuovaDek();
    const { payloadCifrato, iv } = await cifraNotaCdf(dek, 'Colloquio fissato per il 20/11');

    expect(base64ToBytes(iv).byteLength).toBe(AES_GCM_IV_BYTES);
    expect(iv).toHaveLength(16);
    expect(payloadCifrato).not.toContain('Colloquio');

    const chiaro = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(iv) },
      dek,
      base64ToBytes(payloadCifrato),
    );
    expect(JSON.parse(new TextDecoder().decode(chiaro))).toEqual({ testo: 'Colloquio fissato per il 20/11' });
  });

  it('TC-UNIT-508.19 — lo stesso testo produce ogni volta IV e cifrato diversi', async () => {
    const dek = await nuovaDek();
    const a = await cifraNotaCdf(dek, 'uguale');
    const b = await cifraNotaCdf(dek, 'uguale');
    expect(a.iv).not.toBe(b.iv);
    expect(a.payloadCifrato).not.toBe(b.payloadCifrato);
  });

  it('TC-UNIT-508.20 — decifra le note e segnala come illeggibile quella con una chiave diversa', async () => {
    const dek = await nuovaDek();
    const altra = await cifraNotaCdf(await nuovaDek(), 'altra chiave');
    const buona = await cifraNotaCdf(dek, 'leggibile');
    const note: NotaCdfCifrataDto[] = [
      { id: 'n1', payload_cifrato: buona.payloadCifrato, iv: buona.iv, visibile_utente: true, data_inserimento: '2026-12-11T10:00:00Z' },
      { id: 'n2', payload_cifrato: altra.payloadCifrato, iv: altra.iv, visibile_utente: false, data_inserimento: '2026-12-11T11:00:00Z' },
    ];

    expect(await decifraNoteCdf(hsmFinto, dek, note)).toEqual([
      { id: 'n1', testo: 'leggibile', visibileUtente: true, dataInserimento: '2026-12-11T10:00:00Z' },
      { id: 'n2', testo: null, visibileUtente: false, dataInserimento: '2026-12-11T11:00:00Z' },
    ]);
  });
});
