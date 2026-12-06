import {
  AES_GCM_IV_BYTES,
  PBKDF2_MIN_ITERATIONS,
  base64ToBytes,
} from '../../../core/crypto/gestoreCifraturaClient';
import type { IServizioHSM, KeystoreCifratoCdfDto } from '../types/pratica';

export type CodiceErroreHsm =
  | 'WEB_CRYPTO_NON_DISPONIBILE'
  | 'KEYSTORE_NON_SBLOCCATO'
  | 'VERSIONE_CHIAVE_NON_DISPONIBILE'
  | 'PASSPHRASE_NON_VALIDA'
  | 'DECIFRATURA_FALLITA';

export class ErroreCrittografiaHsm extends Error {
  public readonly codice: CodiceErroreHsm;

  constructor(codice: CodiceErroreHsm, messaggio: string, cause?: unknown) {
    super(messaggio, { cause });
    this.name = 'ErroreCrittografiaHsm';
    this.codice = codice;
  }
}

const MIN_PASSPHRASE_CDF_LENGTH = 20;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function ottieniSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new ErroreCrittografiaHsm(
      'WEB_CRYPTO_NON_DISPONIBILE',
      'Web Crypto API non disponibile in questo contesto.',
    );
  }
  return globalThis.crypto.subtle;
}

function decodificaIvValido(ivBase64: string): Uint8Array<ArrayBuffer> {
  const iv = base64ToBytes(ivBase64);
  if (iv.byteLength !== AES_GCM_IV_BYTES) {
    throw new ErroreCrittografiaHsm(
      'DECIFRATURA_FALLITA',
      'Lunghezza IV non valida (attesi 96 bit).',
    );
  }
  return iv;
}

async function eseguiOperazioneHsm<T>(
  messaggioErrore: string,
  azione: () => Promise<T>,
): Promise<T> {
  try {
    return await azione();
  } catch (errore) {
    if (errore instanceof ErroreCrittografiaHsm) throw errore;
    throw new ErroreCrittografiaHsm('DECIFRATURA_FALLITA', messaggioErrore, errore);
  }
}

/**
 * Implementazione MVP client-side di IServizioHSM (ADR-002 Opzione 1):
 * mantiene in RAM la chiave privata RSA-OAEP del CDF con extractable = false,
 * riutilizzando le primitive e le costanti di sicurezza di `gestoreCifraturaClient`.
 */
export class ServizioHSMKeystoreLocale implements IServizioHSM {
  private readonly chiaviPrivate = new Map<string, CryptoKey>();

  public isSbloccato(): boolean {
    return this.chiaviPrivate.size > 0;
  }

  public blocca(): void {
    this.chiaviPrivate.clear();
  }

  public async sbloccaConPassphrase(
    keystore: KeystoreCifratoCdfDto,
    passphrase: string,
  ): Promise<void> {
    this.validaParametriSblocco(keystore, passphrase);
    const subtle = ottieniSubtleCrypto();

    await eseguiOperazioneHsm('Passphrase errata o keystore CDF corrotto.', async () => {
      const kek = await this.derivaKekKeystore(subtle, keystore, passphrase);
      const iv = decodificaIvValido(keystore.ivBase64);
      const pkcs8 = await subtle.decrypt(
        { name: 'AES-GCM', iv },
        kek,
        base64ToBytes(keystore.chiavePrivataCifrataBase64),
      );
      const privateKey = await subtle.importKey(
        'pkcs8',
        pkcs8,
        { name: 'RSA-OAEP', hash: 'SHA-256' },
        false,
        ['unwrapKey'],
      );
      this.chiaviPrivate.set(keystore.keyVersionId, privateKey);
    });
  }

  public async unwrapDekPratica(
    dekCifrataBase64: string,
    keyVersionId: string,
  ): Promise<CryptoKey> {
    if (!this.isSbloccato()) {
      throw new ErroreCrittografiaHsm(
        'KEYSTORE_NON_SBLOCCATO',
        'Chiave privata HSM/KMS non sbloccata in sessione.',
      );
    }

    const privateKey = this.chiaviPrivate.get(keyVersionId);
    if (!privateKey) {
      throw new ErroreCrittografiaHsm(
        'VERSIONE_CHIAVE_NON_DISPONIBILE',
        `Versione chiave ${keyVersionId} non disponibile nel keystore sbloccato.`,
      );
    }

    const subtle = ottieniSubtleCrypto();
    return eseguiOperazioneHsm('Impossibile decifrare la chiave della pratica.', () =>
      subtle.unwrapKey(
        'raw',
        base64ToBytes(dekCifrataBase64),
        privateKey,
        { name: 'RSA-OAEP' },
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt'],
      ),
    );
  }

  public async decifraPayloadJson<T>(
    payloadCifratoBase64: string,
    ivBase64: string,
    dekPratica: CryptoKey,
  ): Promise<T> {
    const subtle = ottieniSubtleCrypto();
    return eseguiOperazioneHsm('Decifratura del contenuto cifrato fallita.', async () => {
      const iv = decodificaIvValido(ivBase64);
      const plaintext = await subtle.decrypt(
        { name: 'AES-GCM', iv },
        dekPratica,
        base64ToBytes(payloadCifratoBase64),
      );
      return JSON.parse(textDecoder.decode(plaintext)) as T;
    });
  }

  private validaParametriSblocco(keystore: KeystoreCifratoCdfDto, passphrase: string): void {
    if (!passphrase || passphrase.trim().length < MIN_PASSPHRASE_CDF_LENGTH) {
      throw new ErroreCrittografiaHsm(
        'PASSPHRASE_NON_VALIDA',
        `La passphrase del keystore CDF deve contenere almeno ${MIN_PASSPHRASE_CDF_LENGTH} caratteri.`,
      );
    }
    if (keystore.iterazioniPbkdf2 < PBKDF2_MIN_ITERATIONS) {
      throw new ErroreCrittografiaHsm(
        'PASSPHRASE_NON_VALIDA',
        `Iterazioni PBKDF2 insufficienti (minimo ${PBKDF2_MIN_ITERATIONS}).`,
      );
    }
  }

  private async derivaKekKeystore(
    subtle: SubtleCrypto,
    keystore: KeystoreCifratoCdfDto,
    passphrase: string,
  ): Promise<CryptoKey> {
    const baseKey = await subtle.importKey(
      'raw',
      textEncoder.encode(passphrase),
      'PBKDF2',
      false,
      ['deriveKey'],
    );
    return subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: base64ToBytes(keystore.saltBase64),
        iterations: keystore.iterazioniPbkdf2,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    );
  }
}

export const servizioHsmPredefinito = new ServizioHSMKeystoreLocale();
