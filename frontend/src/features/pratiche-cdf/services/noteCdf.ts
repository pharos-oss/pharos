import { AES_GCM_IV_BYTES, bytesToBase64 } from '../../../core/crypto/gestoreCifraturaClient';
import type { IServizioHSM, NotaCdfCifrataDto, NotaCdfDecifrata } from '../types/pratica';

export interface NotaCifrata {
  payloadCifrato: string;
  iv: string;
}

/**
 * Cifra il testo della nota con la DEK_Pratica (AES-256-GCM, IV casuale a 96 bit).
 * Il contenuto è `{"testo": "…"}`: lo stesso formato che l'utente decifra con la propria copia
 * della DEK (RF_GU_06). Il server riceve solo il payload cifrato.
 */
export async function cifraNotaCdf(dekPratica: CryptoKey, testo: string): Promise<NotaCifrata> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(AES_GCM_IV_BYTES));
  const cifrato = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    dekPratica,
    new TextEncoder().encode(JSON.stringify({ testo })),
  );
  return { payloadCifrato: bytesToBase64(new Uint8Array(cifrato)), iv: bytesToBase64(iv) };
}

/** Decifra le note della pratica; una nota illeggibile non impedisce di vedere le altre. */
export async function decifraNoteCdf(
  servizioHsm: IServizioHSM,
  dekPratica: CryptoKey,
  note: readonly NotaCdfCifrataDto[],
): Promise<NotaCdfDecifrata[]> {
  return Promise.all(
    note.map(async (nota): Promise<NotaCdfDecifrata> => {
      const base = {
        id: nota.id,
        visibileUtente: nota.visibile_utente,
        dataInserimento: nota.data_inserimento,
      };
      try {
        const contenuto = await servizioHsm.decifraPayloadJson<{ testo?: unknown }>({
          payloadCifratoBase64: nota.payload_cifrato,
          ivBase64: nota.iv,
          dekPratica,
        });
        return typeof contenuto.testo === 'string'
          ? { ...base, testo: contenuto.testo }
          : { ...base, testo: null };
      } catch {
        return { ...base, testo: null };
      }
    }),
  );
}
