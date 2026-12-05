import { describe, expect, it } from 'vitest';
import { GestoreCifraturaClient } from '../../src/security/GestoreCifraturaClient';
import type { EventoDiarioLocale } from '../../src/types/segnalazione';

async function generaCoppiaRsaOaep(): Promise<{
  publicKey: CryptoKey;
  privateKey: CryptoKey;
  spkiB64: string;
}> {
  const coppia = await globalThis.crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey'],
  );

  const spki = await globalThis.crypto.subtle.exportKey('spki', coppia.publicKey);
  const helper = new GestoreCifraturaClient();

  return {
    publicKey: coppia.publicKey,
    privateKey: coppia.privateKey,
    spkiB64: helper.arrayBufferToBase64(spki),
  };
}

describe('GestoreCifraturaClient (RNF_A_01)', () => {
  const cifratura = new GestoreCifraturaClient();

  it('cifra e decifra testo UTF-8 con AES-256-GCM generando IV distinti a ogni chiamata', async () => {
    const dek = await cifratura.generaDekPratica();
    const testoOriginale =
      'Descrizione riservata: episodi ripetuti in laboratorio.';

    const c1 = await cifratura.cifraTesto(dek, testoOriginale);
    const c2 = await cifratura.cifraTesto(dek, testoOriginale);

    expect(c1.ivB64).not.toBe(c2.ivB64);
    expect(c1.ciphertextB64).not.toBe(c2.ciphertextB64);
    expect(cifratura.base64ToArrayBuffer(c1.ivB64).byteLength).toBe(12);

    const decifrato = await cifratura.decifraTesto(dek, c1);
    expect(decifrato).toBe(testoOriginale);
  });

  it('fallisce la decifratura se il ciphertext viene manomesso o se si usa una DEK errata', async () => {
    const dekCorretta = await cifratura.generaDekPratica();
    const dekErrata = await cifratura.generaDekPratica();

    const cifrato = await cifratura.cifraTesto(
      dekCorretta,
      'Contenuto autenticato',
    );

    await expect(cifratura.decifraTesto(dekErrata, cifrato)).rejects.toThrow();

    const bytes = new Uint8Array(
      cifratura.base64ToArrayBuffer(cifrato.ciphertextB64),
    );
    bytes[0] = (bytes[0] ?? 0) ^ 0xff;
    const manomesso = {
      ...cifrato,
      ciphertextB64: cifratura.arrayBufferToBase64(bytes.buffer),
    };

    await expect(
      cifratura.decifraTesto(dekCorretta, manomesso),
    ).rejects.toThrow();
  });

  it('esegue cifraE2EE producendo datiCifrati (Uint8Array) decifrabili da CDF e Utente', async () => {
    const cdfKeys = await generaCoppiaRsaOaep();
    const utenteKeys = await generaCoppiaRsaOaep();
    const chiavePubblicaCdfImportata =
      await cifratura.importaChiavePubblicaRsaOaep(cdfKeys.spkiB64);

    const allegatoBinario = new TextEncoder().encode('%PDF-1.7-evidenza').buffer;
    const descrizioneInChiaro = 'Segnalazione formale di molestia morale';
    const eventi: readonly EventoDiarioLocale[] = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        dataOraEvento: '2026-11-10T10:30:00.000Z',
        luogo: 'Dipartimento di Informatica',
        descrizione: 'Messaggio intimidatorio ricevuto via chat',
        giaSegnalato: false,
        aggiornatoIl: '2026-11-10T11:00:00.000Z',
        allegati: [
          {
            id: '22222222-2222-4222-8222-222222222222',
            nomeFile: 'chat.pdf',
            mimeType: 'application/pdf',
            dimensioneBytes: allegatoBinario.byteLength,
            contenutoBinario: allegatoBinario,
          },
        ],
      },
    ];

    const esito = await cifratura.cifraE2EE({
      descrizione: descrizioneInChiaro,
      eventi,
      chiavePubblicaCdf: chiavePubblicaCdfImportata,
      chiavePubblicaUtente: utenteKeys.publicKey,
      keyVersionId: 'cdf-key-v1',
    });

    expect(esito.ok).toBe(true);
    if (!esito.ok) return;

    // Verifica output binario `datiCifrati: Uint8Array` (`Byte[]`)
    expect(esito.value.datiCifrati).toBeInstanceOf(Uint8Array);
    expect(esito.value.datiCifrati.byteLength).toBeGreaterThan(0);

    const testoSerializzato = new TextDecoder().decode(esito.value.datiCifrati);
    expect(testoSerializzato).not.toContain(descrizioneInChiaro);
    expect(testoSerializzato).not.toContain(
      'Messaggio intimidatorio ricevuto via chat',
    );

    const payloadRicostruito = cifratura.deserializzaPayloadDaBytes(
      esito.value.datiCifrati,
    );

    // Unwrap DEK lato CDF e decifratura dei contenuti
    const dekUnwrappedCdf = await globalThis.crypto.subtle.unwrapKey(
      'raw',
      cifratura.base64ToArrayBuffer(
        payloadRicostruito.wrappedDek.dekCifrataCdfB64,
      ),
      cdfKeys.privateKey,
      { name: 'RSA-OAEP' },
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    );

    const descrizioneDecifrata = await cifratura.decifraTesto(
      dekUnwrappedCdf,
      payloadRicostruito.descrizioneCifrata,
    );
    expect(descrizioneDecifrata).toBe(descrizioneInChiaro);

    const allegatoCifrato = esito.value.allegatiDaCaricare[0]!;
    const blobDecifrato = await cifratura.decifraBinario(
      dekUnwrappedCdf,
      allegatoCifrato.blobCifrato,
      allegatoCifrato.ivB64,
    );
    expect(new TextDecoder().decode(blobDecifrato)).toBe('%PDF-1.7-evidenza');

    // Unwrap DEK lato Utente
    const dekUnwrappedUtente = await globalThis.crypto.subtle.unwrapKey(
      'raw',
      cifratura.base64ToArrayBuffer(
        payloadRicostruito.wrappedDek.dekCifrataUtenteB64,
      ),
      utenteKeys.privateKey,
      { name: 'RSA-OAEP' },
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    );
    expect(
      await cifratura.decifraTesto(
        dekUnwrappedUtente,
        payloadRicostruito.eventiCifrati[0]!.contenutoCifrato,
      ),
    ).toContain('Messaggio intimidatorio ricevuto via chat');
  });

  it('rifiuta la deserializzazione di byte in chiaro o con struttura E2EE incompleta', () => {
    const bytesInChiaro = new TextEncoder().encode(
      '{"descrizione":"testo non cifrato"}',
    );
    expect(() => cifratura.deserializzaPayloadDaBytes(bytesInChiaro)).toThrow();
  });
});