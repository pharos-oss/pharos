import { ref } from 'vue';
import { useSessioneStore } from '../../../core/stores/sessione';
import {
  AES_GCM_IV_BYTES,
  PBKDF2_MIN_ITERATIONS,
  base64ToBytes,
  bytesToBase64,
} from '../../../core/crypto/gestoreCifraturaClient';
import type {
  IServizioHSM,
  KeystoreCifratoCdfDto,
  RichiestaCifraturaPayloadHsm,
  RichiestaDecifraturaPayloadHsm,
  RichiestaUnwrapDekPratica,
  RisultatoCifraturaPayloadHsm,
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
  keyVersionId?: string;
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
  /** Versione di chiave mancante nel keystore sbloccato (solo per VERSIONE_CHIAVE_NON_DISPONIBILE). */
  public readonly keyVersionId?: string;

  constructor(parametri: ParametriErroreHsm) {
    super(parametri.messaggio, { cause: parametri.cause });
    this.name = 'ErroreCrittografiaHsm';
    this.codice = parametri.codice;
    this.keyVersionId = parametri.keyVersionId;
  }
}

export const VERSIONE_ALGORITMO_E2EE_PRATICA = 'E2EE-AES256GCM-RSAOAEP-SHA256-v1' as const;

const MIN_PASSPHRASE_CDF_LENGTH = 20;
/** Inattività massima, allineata alla sessione applicativa (15 minuti). */
export const TIMEOUT_INATTIVITA_HSM_MS = 15 * 60 * 1000;
const AZIONI_SESSIONE_CHE_BLOCCANO_HSM = new Set([
  'bloccaDiario',
  'azzeraSessione',
  'attivaPanicButton',
]);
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
  private timerInattivita: ReturnType<typeof setTimeout> | null = null;
  private sessioneCollegata = false;
  /** Stato reattivo: la UI si aggiorna quando la chiave viene bloccata (inattività, logout). */
  private readonly sbloccato = ref(false);

  public isSbloccato(): boolean {
    return this.sbloccato.value;
  }

  /** Azzera le chiavi private in RAM (logout, inattività, Panic Button). */
  public blocca(): void {
    this.annullaTimerInattivita();
    this.chiaviPrivate.clear();
    this.sbloccato.value = false;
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
        this.sbloccato.value = true;
      },
    });

    this.collegaSessione();
    this.riavviaTimerInattivita();
  }

  public async unwrapDekPratica(richiesta: RichiestaUnwrapDekPratica): Promise<CryptoKey> {
    if (!this.isSbloccato()) {
      // La versione richiesta viene comunicata subito: un solo sblocco basta anche per chiavi storiche.
      throw new ErroreCrittografiaHsm({
        codice: 'KEYSTORE_NON_SBLOCCATO',
        messaggio: 'Chiave privata HSM/KMS non sbloccata in sessione.',
        keyVersionId: richiesta.keyVersionId,
      });
    }

    const privateKey = this.chiaviPrivate.get(richiesta.keyVersionId);
    if (!privateKey) {
      throw new ErroreCrittografiaHsm({
        codice: 'VERSIONE_CHIAVE_NON_DISPONIBILE',
        messaggio: `Versione chiave ${richiesta.keyVersionId} non disponibile nel keystore sbloccato.`,
        keyVersionId: richiesta.keyVersionId,
      });
    }

    this.riavviaTimerInattivita();
    const subtle = ottieniSubtleCrypto();
    // La stessa DEK_Pratica serve anche a cifrare le note del CDF (RF_GCDF_04): resta non estraibile.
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
          ['decrypt', 'encrypt'],
        ),
    });
  }

  public async decifraPayloadJson<T>(
    richiesta: RichiestaDecifraturaPayloadHsm,
  ): Promise<T> {
    this.riavviaTimerInattivita();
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

  public async cifraPayloadJson<T>(
    richiesta: RichiestaCifraturaPayloadHsm<T>,
  ): Promise<RisultatoCifraturaPayloadHsm> {
    this.riavviaTimerInattivita();
    const subtle = ottieniSubtleCrypto();
    return eseguiOperazioneHsm({
      messaggioErrore: 'Cifratura E2EE del contenuto fallita.',
      azione: async () => {
        const iv = new Uint8Array(AES_GCM_IV_BYTES);
        globalThis.crypto.getRandomValues(iv);
        const ciphertext = await subtle.encrypt(
          { name: 'AES-GCM', iv },
          richiesta.dekPratica,
          textEncoder.encode(JSON.stringify(richiesta.payload)),
        );
        return {
          payloadCifratoBase64: bytesToBase64(new Uint8Array(ciphertext)),
          ivBase64: bytesToBase64(iv),
          versioneAlgoritmo: VERSIONE_ALGORITMO_E2EE_PRATICA,
        };
      },
    });
  }

  /**
   * Collega l'HSM locale al ciclo di vita della sessione: logout, azzeramento sessione e
   * Panic Button azzerano anche le chiavi CDF, che non devono sopravvivere alla sessione.
   */
  private collegaSessione(): void {
    if (this.sessioneCollegata) return;
    try {
      useSessioneStore().$onAction(({ name }) => {
        if (AZIONI_SESSIONE_CHE_BLOCCANO_HSM.has(name)) this.blocca();
      }, true);
      this.sessioneCollegata = true;
    } catch {
      // Pinia non attivo (contesti isolati): resta comunque attivo il blocco per inattività.
    }
  }

  private riavviaTimerInattivita(): void {
    this.annullaTimerInattivita();
    const timer = setTimeout(() => this.blocca(), TIMEOUT_INATTIVITA_HSM_MS);
    (timer as { unref?: () => void }).unref?.();
    this.timerInattivita = timer;
  }

  private annullaTimerInattivita(): void {
    if (this.timerInattivita !== null) {
      clearTimeout(this.timerInattivita);
      this.timerInattivita = null;
    }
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
