/**
 * Conversione della riga `keystore_cdf` nel DTO atteso dal client CDF.
 * La versione dell'algoritmo incorpora le iterazioni PBKDF2 (es. `...-600K`) e deve
 * corrispondere esattamente al formato supportato dal client (AES-256-GCM + PBKDF2-SHA256):
 * algoritmi o formati diversi vengono rifiutati prima di creare il DTO.
 */
export const PBKDF2_ITERAZIONI_MINIME = 600_000;

const FORMATO_ALGORITMO_KEYSTORE = /^AES-256-GCM\+PBKDF2-SHA256-(\d+)(K?)$/;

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

/**
 * Restituisce le iterazioni PBKDF2 dichiarate, oppure 0 se la versione non è nel formato
 * supportato `AES-256-GCM+PBKDF2-SHA256-<n>[K]`.
 */
export function estraiIterazioniPbkdf2(versioneAlgoritmo: string): number {
  const corrispondenza = FORMATO_ALGORITMO_KEYSTORE.exec(versioneAlgoritmo);
  if (!corrispondenza) {
    return 0;
  }

  const valore = Number.parseInt(corrispondenza[1], 10);
  return corrispondenza[2] === 'K' ? valore * 1000 : valore;
}

export function mappaKeystoreDto(riga: RigaKeystoreRpc): KeystoreCifratoCdfDto {
  if (!FORMATO_ALGORITMO_KEYSTORE.test(riga.versione_algoritmo)) {
    throw new Error(
      `Keystore CDF non conforme: algoritmo "${riga.versione_algoritmo}" non supportato.`,
    );
  }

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
