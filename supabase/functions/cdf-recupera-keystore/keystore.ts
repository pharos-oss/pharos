/**
 * Conversione della riga `keystore_cdf` nel DTO atteso dal client CDF.
 * La versione dell'algoritmo incorpora le iterazioni PBKDF2 (es. `...-600K`):
 * il client rifiuta comunque valori inferiori alla soglia minima di sicurezza.
 */
export const PBKDF2_ITERAZIONI_MINIME = 600_000;

export interface RigaKeystoreRpc {
  key_version_id: string;
  keystore_cifrato: string;
  iv: string;
  salt_kdf: string;
  versione_algoritmo: string;
}

export interface KeystoreCifratoCdfDto {
  keyVersionId: string;
  chiavePrivataCifrataBase64: string;
  saltBase64: string;
  ivBase64: string;
  iterazioniPbkdf2: number;
}

export function estraiIterazioniPbkdf2(versioneAlgoritmo: string): number {
  const suffissoK = /(\d+)\s*K(?:\b|$)/i.exec(versioneAlgoritmo);
  if (suffissoK) {
    return Number.parseInt(suffissoK[1], 10) * 1000;
  }

  const numeriLunghi = versioneAlgoritmo.match(/\d{4,}/g);
  if (numeriLunghi && numeriLunghi.length > 0) {
    return Number.parseInt(numeriLunghi[numeriLunghi.length - 1], 10);
  }

  return 0;
}

export function mappaKeystoreDto(riga: RigaKeystoreRpc): KeystoreCifratoCdfDto {
  const iterazioniPbkdf2 = estraiIterazioniPbkdf2(riga.versione_algoritmo);
  if (iterazioniPbkdf2 < PBKDF2_ITERAZIONI_MINIME) {
    throw new Error(
      `Keystore CDF non conforme: iterazioni PBKDF2 ${iterazioniPbkdf2} inferiori a ${PBKDF2_ITERAZIONI_MINIME}.`,
    );
  }

  return {
    keyVersionId: riga.key_version_id,
    chiavePrivataCifrataBase64: riga.keystore_cifrato,
    saltBase64: riga.salt_kdf,
    ivBase64: riga.iv,
    iterazioniPbkdf2,
  };
}
