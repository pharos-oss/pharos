/** Contenuti cifrati fittizi ma sintatticamente validi (base64 + IV a 96 bit in base64 = 16 caratteri). */
export const NOTA_CIFRATA = {
  payloadCifrato: 'Y2lmcmF0by1kaS10ZXN0LTEyMzQ1Njc4OTA=',
  iv: 'AAAAAAAAAAAAAAAA',
};

/** Testo in chiaro: contiene spazi e punteggiatura, quindi non è base64 valido. */
export const TESTO_IN_CHIARO = 'Testo in chiaro con spazi e punteggiatura!';
