import {
  CodiceErroreInvio,
  err,
  ok,
  type Allegato,
  type Base64String,
  type Ciphertext,
  type ErroreInvio,
  type EventoDiarioLocale,
  type EventoSegnalazioneCifrato,
  type PayloadSegnalazioneCifrata,
  type Result,
  type UUID,
  type WrappedDek,
} from '../types/segnalazione';

const LUNGHEZZA_IV_GCM_BYTES = 12; // 96 bit raccomandati per AES-GCM
const LUNGHEZZA_CHIAVE_AES_BITS = 256;
const CHUNK_BASE64 = 0x8000; // 32 KB per evitare stack overflow su allegati grandi

export interface AllegatoCifratoProntoUpload {
  readonly allegatoLocaleId: UUID;
  readonly eventoId: UUID;
  readonly blobCifrato: ArrayBuffer;
  readonly ivB64: Base64String;
  readonly metadatiCifrati: Ciphertext;
  readonly dimensioneCifrataBytes: number;
}

export interface RisultatoCifraturaE2EE {
  /** Payload binario opaco `Byte[]` pronto per `GestoreSegnalazione.inviaSegnalazione` */
  readonly datiCifrati: Uint8Array;
  /** Rappresentazione strutturata equivalente per ispezione o decifratura client-side */
  readonly payloadStrutturato: PayloadSegnalazioneCifrata;
  /** Allegati cifrati con la stessa `DEK_Pratica` da caricare su Storage privato */
  readonly allegatiDaCaricare: readonly AllegatoCifratoProntoUpload[];
}

export interface ParametriCifraturaE2EE {
  readonly descrizione: string;
  readonly eventi: readonly EventoDiarioLocale[];
  readonly chiavePubblicaCdf: CryptoKey;
  readonly chiavePubblicaUtente: CryptoKey;
  readonly keyVersionId: string;
}

/**
 * Gestore crittografico client-side per RF_GU_05 (RNF_A_01).
 * Implementa `GestoreCifraturaClient.cifraE2EE` tramite Web Crypto API (AES-256-GCM + RSA-OAEP).
 */
export class GestoreCifraturaClient {
  private readonly subtle: SubtleCrypto;

  public constructor(cryptoProvider: Crypto = globalThis.crypto) {
    if (!cryptoProvider?.subtle) {
      throw new Error('Web Crypto API non disponibile nel contesto corrente.');
    }
    this.subtle = cryptoProvider.subtle;
  }

  /**
   * Genera una chiave simmetrica effimera `DEK_Pratica` (AES-256-GCM).
   */
  public async generaDekPratica(): Promise<CryptoKey> {
    return this.subtle.generateKey(
      {
        name: 'AES-GCM',
        length: LUNGHEZZA_CHIAVE_AES_BITS,
      },
      true,
      ['encrypt', 'decrypt'],
    );
  }

  /**
   * Importa una chiave pubblica RSA-OAEP (SHA-256) codificata in formato SPKI Base64.
   */
  public async importaChiavePubblicaRsaOaep(
    spkiBase64: Base64String,
  ): Promise<CryptoKey> {
    const spkiBytes = this.base64ToArrayBuffer(spkiBase64);
    return this.subtle.importKey(
      'spki',
      spkiBytes,
      {
        name: 'RSA-OAEP',
        hash: 'SHA-256',
      },
      false,
      ['encrypt', 'wrapKey'],
    );
  }

  /**
   * Cifra un testo UTF-8 con AES-256-GCM generando un IV casuale a 96 bit.
   */
  public async cifraTesto(
    dek: CryptoKey,
    plaintext: string,
  ): Promise<Ciphertext> {
    const datiUtf8 = new TextEncoder().encode(plaintext);
    const iv = this.generaIvCasuale();

    const bufferCifrato = await this.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv,
      },
      dek,
      datiUtf8,
    );

    return {
      ciphertextB64: this.arrayBufferToBase64(bufferCifrato),
      ivB64: this.arrayBufferToBase64(iv),
    };
  }

  /**
   * Decifra un `Ciphertext` UTF-8 con la `DEK_Pratica` corrispondente.
   */
  public async decifraTesto(
    dek: CryptoKey,
    ciphertext: Ciphertext,
  ): Promise<string> {
    const bufferCifrato = this.base64ToArrayBuffer(ciphertext.ciphertextB64);
    const iv = this.base64ToArrayBuffer(ciphertext.ivB64);

    const bufferChiaro = await this.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
      },
      dek,
      bufferCifrato,
    );

    return new TextDecoder().decode(bufferChiaro);
  }

  /**
   * Cifra un contenuto binario (es. allegato multimediale) con AES-256-GCM e IV dedicato.
   */
  public async cifraBinario(
    dek: CryptoKey,
    contenuto: ArrayBuffer,
  ): Promise<{ readonly blobCifrato: ArrayBuffer; readonly ivB64: Base64String }> {
    const iv = this.generaIvCasuale();
    const blobCifrato = await this.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv,
      },
      dek,
      contenuto,
    );

    return {
      blobCifrato,
      ivB64: this.arrayBufferToBase64(iv),
    };
  }

  /**
   * Decifra un contenuto binario cifrato con AES-256-GCM.
   */
  public async decifraBinario(
    dek: CryptoKey,
    blobCifrato: ArrayBuffer,
    ivB64: Base64String,
  ): Promise<ArrayBuffer> {
    const iv = this.base64ToArrayBuffer(ivB64);
    return this.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
      },
      dek,
      blobCifrato,
    );
  }

  /**
   * Esegue l'Envelope Encryption di `DEK_Pratica` tramite RSA-OAEP (SHA-256)
   * sia per il Consigliere di Fiducia sia per l'Utente mittente.
   */
  public async wrapDekPratica(
    dek: CryptoKey,
    chiavePubblicaCdf: CryptoKey,
    chiavePubblicaUtente: CryptoKey,
    keyVersionId: string,
  ): Promise<WrappedDek> {
    const [dekWrappedCdf, dekWrappedUtente] = await Promise.all([
      this.subtle.wrapKey('raw', dek, chiavePubblicaCdf, { name: 'RSA-OAEP' }),
      this.subtle.wrapKey('raw', dek, chiavePubblicaUtente, { name: 'RSA-OAEP' }),
    ]);

    return {
      dekCifrataCdfB64: this.arrayBufferToBase64(dekWrappedCdf),
      dekCifrataUtenteB64: this.arrayBufferToBase64(dekWrappedUtente),
      keyVersionId,
    };
  }

  /**
   * Metodo allineato alla specifica SDD / TP (`GestoreCifraturaClient.cifraE2EE`):
   * cifra descrizione ed eventi del diario selezionati in `datiCifrati: Uint8Array` (`Byte[]`)
   * e prepara i blob cifrati degli allegati.
   */
  public async cifraE2EE(
    parametri: ParametriCifraturaE2EE,
  ): Promise<Result<RisultatoCifraturaE2EE, ErroreInvio>> {
    try {
      const dekPratica = await this.generaDekPratica();

      const descrizioneCifrata = await this.cifraTesto(
        dekPratica,
        parametri.descrizione,
      );

      const eventiCifrati: EventoSegnalazioneCifrato[] = [];
      const allegatiDaCaricare: AllegatoCifratoProntoUpload[] = [];

      for (const evento of parametri.eventi) {
        const payloadEventoJson = JSON.stringify({
          id: evento.id,
          dataOraEvento: evento.dataOraEvento,
          luogo: evento.luogo,
          descrizione: evento.descrizione,
        });

        const contenutoCifrato = await this.cifraTesto(
          dekPratica,
          payloadEventoJson,
        );

        eventiCifrati.push({
          eventoId: evento.id,
          contenutoCifrato,
          allegati: [],
        });

        for (const allegato of evento.allegati) {
          const { blobCifrato, ivB64 } = await this.cifraBinario(
            dekPratica,
            allegato.contenutoBinario,
          );

          const metadatiCifrati = await this.cifraTesto(
            dekPratica,
            JSON.stringify({
              nomeFile: allegato.nomeFile,
              mimeType: allegato.mimeType,
              dimensioneOriginaleBytes: allegato.dimensioneBytes,
            }),
          );

          allegatiDaCaricare.push({
            allegatoLocaleId: allegato.id,
            eventoId: evento.id,
            blobCifrato,
            ivB64,
            metadatiCifrati,
            dimensioneCifrataBytes: blobCifrato.byteLength,
          });
        }
      }

      const wrappedDek = await this.wrapDekPratica(
        dekPratica,
        parametri.chiavePubblicaCdf,
        parametri.chiavePubblicaUtente,
        parametri.keyVersionId,
      );

      const payloadStrutturato: PayloadSegnalazioneCifrata = {
        descrizioneCifrata,
        eventiCifrati,
        wrappedDek,
      };

      const datiCifrati = this.serializzaPayloadInBytes(payloadStrutturato);

      return ok({
        datiCifrati,
        payloadStrutturato,
        allegatiDaCaricare,
      });
    } catch (cause) {
      return err({
        codice: CodiceErroreInvio.ERRORE_CIFRATURA,
        messaggio:
          cause instanceof Error
            ? `Impossibile cifrare la segnalazione localmente: ${cause.message}`
            : 'Errore imprevisto durante la cifratura End-to-End della segnalazione.',
      });
    }
  }

  /**
   * Serializza il pacchetto crittografico E2EE nel formato binario `Byte[]` (`Uint8Array`).
   */
  public serializzaPayloadInBytes(
    payload: PayloadSegnalazioneCifrata,
  ): Uint8Array {
    return new TextEncoder().encode(JSON.stringify(payload));
  }

  /**
   * Deserializza i byte `datiCifrati` verificandone la struttura E2EE (RNF_A_01).
   */
  public deserializzaPayloadDaBytes(
    datiCifrati: Uint8Array,
    allegatiRemoti: readonly Allegato[] = [],
  ): PayloadSegnalazioneCifrata {
    const testoJson = new TextDecoder('utf-8', { fatal: true }).decode(
      datiCifrati,
    );
    const parsed = JSON.parse(testoJson) as Partial<PayloadSegnalazioneCifrata>;

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.descrizioneCifrata?.ciphertextB64 ||
      !parsed.descrizioneCifrata?.ivB64 ||
      !parsed.wrappedDek?.dekCifrataCdfB64 ||
      !parsed.wrappedDek?.dekCifrataUtenteB64 ||
      !Array.isArray(parsed.eventiCifrati)
    ) {
      throw new Error('Struttura del payload cifrato E2EE non conforme.');
    }

    if (allegatiRemoti.length === 0) {
      return {
        descrizioneCifrata: parsed.descrizioneCifrata,
        eventiCifrati: parsed.eventiCifrati,
        wrappedDek: parsed.wrappedDek,
      };
    }

    const perEvento = new Map<UUID, Allegato[]>();
    for (const all of allegatiRemoti) {
      if (!all.eventoId) continue;
      const lista = perEvento.get(all.eventoId) ?? [];
      lista.push(all);
      perEvento.set(all.eventoId, lista);
    }

    const eventiConAllegati: EventoSegnalazioneCifrato[] =
      parsed.eventiCifrati.map((ev) => ({
        eventoId: ev.eventoId,
        contenutoCifrato: ev.contenutoCifrato,
        allegati: (perEvento.get(ev.eventoId) ?? []).map((a) => ({
          storageObjectId: a.storageObjectId,
          ivB64: a.ivB64,
          metadatiCifrati: a.metadatiCifrati,
          dimensioneCifrataBytes: a.dimensioneCifrataBytes,
        })),
      }));

    return {
      descrizioneCifrata: parsed.descrizioneCifrata,
      eventiCifrati: eventiConAllegati,
      wrappedDek: parsed.wrappedDek,
    };
  }

  private generaIvCasuale(): ArrayBuffer {
    const iv = new Uint8Array(LUNGHEZZA_IV_GCM_BYTES);
    globalThis.crypto.getRandomValues(iv);
    return iv.buffer;
  }

  public arrayBufferToBase64(buffer: ArrayBuffer): Base64String {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i += CHUNK_BASE64) {
      const slice = bytes.subarray(i, i + CHUNK_BASE64);
      binary += String.fromCharCode(...slice);
    }
    return btoa(binary);
  }

  public base64ToArrayBuffer(base64: Base64String): ArrayBuffer {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }
}

export { GestoreCifraturaClient as GestoreCifraturaSegnalazione };