import type { BustaCifrata } from './tipi'

/** Versione dello schema di cifratura, per poterlo far evolvere senza perdere i dati esistenti. */
export const VERSIONE_BUSTA = 1
const LUNGHEZZA_IV_BYTE = 12

export class ErroreDecifratura extends Error {
  constructor(messaggio = 'Decifratura non riuscita: dati alterati o chiave errata.') {
    super(messaggio)
    this.name = 'ErroreDecifratura'
  }
}

/** Chiave AES-256 per il Diario: non esportabile, usabile solo per cifrare e decifrare. */
export function generaChiaveDiario(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

/**
 * Cifra con AES-256-GCM. `contesto` viene autenticato (AAD) ma non cifrato:
 * lega la busta al record a cui appartiene e impedisce di scambiare buste tra record.
 */
export async function cifra(
  chiave: CryptoKey,
  dati: Uint8Array,
  contesto: string,
): Promise<BustaCifrata> {
  const iv = crypto.getRandomValues(new Uint8Array(LUNGHEZZA_IV_BYTE))
  const cifrato = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: codifica(contesto) as BufferSource },
    chiave,
    dati as BufferSource,
  )
  return { versione: VERSIONE_BUSTA, iv, testoCifrato: new Uint8Array(cifrato) }
}

export async function decifra(
  chiave: CryptoKey,
  busta: BustaCifrata,
  contesto: string,
): Promise<Uint8Array> {
  if (busta.versione !== VERSIONE_BUSTA) {
    throw new ErroreDecifratura(`Versione di cifratura non supportata: ${busta.versione}.`)
  }
  try {
    const chiaro = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: busta.iv as BufferSource,
        additionalData: codifica(contesto) as BufferSource,
      },
      chiave,
      busta.testoCifrato as BufferSource,
    )
    return new Uint8Array(chiaro)
  } catch {
    throw new ErroreDecifratura()
  }
}

export function codifica(testo: string): Uint8Array {
  return new TextEncoder().encode(testo)
}

export function decodifica(dati: Uint8Array): string {
  return new TextDecoder().decode(dati)
}
