import { createHmac } from 'node:crypto';

const ALFABETO_BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodificaBase32(testo: string): Buffer {
  const pulito = testo.replace(/=+$/u, '').replace(/\s+/gu, '').toUpperCase();
  let bit = '';
  for (const carattere of pulito) {
    const indice = ALFABETO_BASE32.indexOf(carattere);
    if (indice < 0) throw new Error('Segreto TOTP non valido (base32).');
    bit += indice.toString(2).padStart(5, '0');
  }
  const byte: number[] = [];
  for (let i = 0; i + 8 <= bit.length; i += 8) {
    byte.push(Number.parseInt(bit.slice(i, i + 8), 2));
  }
  return Buffer.from(byte);
}

/** Codice TOTP a 6 cifre (RFC 6238, HMAC-SHA1, passo 30 s). */
export function codiceTotp(segretoBase32: string, istanteMs: number = Date.now()): string {
  const contatore = Math.floor(istanteMs / 1000 / 30);
  const messaggio = Buffer.alloc(8);
  messaggio.writeBigUInt64BE(BigInt(contatore));
  const hmac = createHmac('sha1', decodificaBase32(segretoBase32)).update(messaggio).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const numero =
    ((hmac[offset] & 0x7f) << 24) |
    (hmac[offset + 1] << 16) |
    (hmac[offset + 2] << 8) |
    hmac[offset + 3];
  return String(numero % 1_000_000).padStart(6, '0');
}
