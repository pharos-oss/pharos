import {
  AES_GCM_IV_BYTES,
  PBKDF2_MIN_ITERATIONS,
  base64ToBytes,
} from '../../../core/crypto/gestoreCifraturaClient';
import type {
  IServizioHSM,
  KeystoreCifratoCdfDto,
  RichiestaDecifraturaPayloadHsm,
  RichiestaUnwrapDekPratica,
} from '../types/pratica';

export type CodiceErroreHsm =
  | 'WEB_CRYPTO_NON_DISPONIBILE'
  | 'KEYSTORE_NON_SBLOCCATO'
  | 'VERSIONE_CHIAVE_NON_DISPONIBILE'
  | 'PASSPHRASE_NON_VALIDA'
  | 'DECIFRATURA_FALLITA';

export interface ParametriErroreHsm {
  codice: CodiceErroreHsm;
  messaggio: string;
  cause?: unknown;
}

interface ParametriOperazioneHsm<T> {
  messaggioErrore: string;
  azione: () => Promise<T>;
}

interface CredenzialiKeystoreCdf {
  keystore: KeystoreCifratoCdfDto;
  passphrase: string;
}

interface ParametriDerivazioneKekHsm {
  subtle: SubtleCrypto;
  keystore: KeystoreCifratoCdfDto;
  passphrase: string;
}

export class ErroreCrittografiaHsm extends Error {
  public readonly codice: CodiceErroreHsm;

  constructor(parametri: ParametriErroreHsm) {
    super(parametri.messaggio, { cause: parametri.cause });
    this.name = 'ErroreCrittografiaHsm';
    this.codice = parametri.codice;
  }
}

const MIN_PASSPHRASE_CDF_LENGTH = 20;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function ottieniSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new ErroreCrittografiaHsm({
      codice: 'WEB_CRYPTO_NON_DISPONIBILE',
      messaggio: 'Web Crypto API non disponibile in questo contesto.',
    });
  }
  return globalThis.crypto.subtle;
}

function decodificaIvValido(sorgente: { ivBase64: string }): Uint8Array<ArrayBuffer> {
  const iv = base64ToBytes(sorgente.ivBase64);
  if (iv.byteLength !== AES_GCM_IV_BYTES) {
    throw new ErroreCrittografiaHsm({
      codice: 'DECIFRATURA_FALLITA',
      messaggio: 'Lunghezza IV non valida (attesi 96 bit).',
    });
  }
  return iv;
}

async function eseguiOperazioneHsm<T>(parametri: ParametriOperazioneHsm<T>): Promise<T> {
  try {
    return await parametri.azione();
  } catch (errore) {
    if (errore instanceof ErroreCrittografiaHsm) throw errore;
    throw new ErroreCrittografiaHsm({
      codice: 'DECIFRATURA_FALLITA',
      messaggio: parametri.messaggioErrore,
      cause: errore,
    });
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
    this.validaParametriSblocco({ keystore, passphrase });
    const subtle = ottieniSubtleCrypto();

    await eseguiOperazioneHsm({
      messaggioErrore: 'Passphrase errata o keystore CDF corrotto.',
      azione: async () => {
        const kek = await this.derivaKekKeystore({ subtle, keystore, passphrase });
        const iv = decodificaIvValido({ ivBase64: keystore.ivBase64 });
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
      },
    });
  }

  public async unwrapDekPratica(richiesta: RichiestaUnwrapDekPratica): Promise<CryptoKey> {
    if (!this.isSbloccato()) {
      throw new ErroreCrittografiaHsm({
        codice: 'KEYSTORE_NON_SBLOCCATO',
        messaggio: 'Chiave privata HSM/KMS non sbloccata in sessione.',
      });
    }

    const privateKey = this.chiaviPrivate.get(richiesta.keyVersionId);
    if (!privateKey) {
      throw new ErroreCrittografiaHsm({
        codice: 'VERSIONE_CHIAVE_NON_DISPONIBILE',
        messaggio: `Versione chiave ${richiesta.keyVersionId} non disponibile nel keystore sbloccato.`,
      });
    }

    const subtle = ottieniSubtleCrypto();
    return eseguiOperazioneHsm({
      messaggioErrore: 'Impossibile decifrare la chiave della pratica.',
      azione: () =>
        subtle.unwrapKey(
          'raw',
          base64ToBytes(richiesta.dekCifrataBase64),
          privateKey,
          { name: 'RSA-OAEP' },
          { name: 'AES-GCM', length: 256 },
          false,
          ['decrypt'],
        ),
    });
  }

  public async decifraPayloadJson<T>(
    richiesta: RichiestaDecifraturaPayloadHsm,
  ): Promise<T> {
    const subtle = ottieniSubtleCrypto();
    return eseguiOperazioneHsm({
      messaggioErrore: 'Decifratura del contenuto cifrato fallita.',
      azione: async () => {
        const iv = decodificaIvValido({ ivBase64: richiesta.ivBase64 });
        const plaintext = await subtle.decrypt(
          { name: 'AES-GCM', iv },
          richiesta.dekPratica,
          base64ToBytes(richiesta.payloadCifratoBase64),
        );
        return JSON.parse(textDecoder.decode(plaintext)) as T;
      },
    });
  }

  private validaParametriSblocco(credenziali: CredenzialiKeystoreCdf): void {
    const { keystore, passphrase } = credenziali;
    if (!passphrase || passphrase.trim().length < MIN_PASSPHRASE_CDF_LENGTH) {
      throw new ErroreCrittografiaHsm({
        codice: 'PASSPHRASE_NON_VALIDA',
        messaggio: `La passphrase del keystore CDF deve contenere almeno ${MIN_PASSPHRASE_CDF_LENGTH} caratteri.`,
      });
    }
    if (keystore.iterazioniPbkdf2 < PBKDF2_MIN_ITERATIONS) {
      throw new ErroreCrittografiaHsm({
        codice: 'PASSPHRASE_NON_VALIDA',
        messaggio: `Iterazioni PBKDF2 insufficienti (minimo ${PBKDF2_MIN_ITERATIONS}).`,
      });
    }
  }

  private async derivaKekKeystore(parametri: ParametriDerivazioneKekHsm): Promise<CryptoKey> {
    const { subtle, keystore, passphrase } = parametri;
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
