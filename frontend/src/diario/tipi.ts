// Tipi condivisi del Diario (RF_GU_01, RF_GU_02, RF_GU_03).
// Bozza di struttura: le chiamate reali (persistenza Dexie, sincronizzazione, chiavi
// definitive) verranno agganciate quando saranno completate le task del Diario (#87, #90).

export type IdEvento = string
export type IdAllegato = string

/** Dati testuali di un evento annotato dall'utente (RAD, entità EventoDiario). */
export interface DatiEvento {
  /** Data in formato ISO `AAAA-MM-GG`. */
  data: string
  /** Ora in formato `HH:mm`. */
  ora: string
  luogo: string
  descrizione: string
}

/** Allegato fornito dall'utente prima della cifratura. */
export interface AllegatoInput {
  nomeFile: string
  /** Tipo MIME, ad esempio `image/png`. */
  formato: string
  contenuto: Uint8Array
}

export interface NuovoEvento extends DatiEvento {
  allegati: AllegatoInput[]
}

export interface AllegatoDecifrato {
  id: IdAllegato
  nomeFile: string
  formato: string
  dimensione: number
  contenuto: Uint8Array
}

export interface EventoDiario extends DatiEvento {
  id: IdEvento
  dataCreazione: string
  allegati: AllegatoDecifrato[]
}

/** Risultato di una cifratura AES-256-GCM: IV casuale e testo cifrato con tag di autenticazione. */
export interface BustaCifrata {
  versione: number
  iv: Uint8Array
  testoCifrato: Uint8Array
}

/** Allegato come viene conservato: nome, formato e contenuto sono tutti cifrati. */
export interface AllegatoCifrato {
  id: IdAllegato
  metadatiCifrati: BustaCifrata
  contenutoCifrato: BustaCifrata
}

/** Evento come viene conservato localmente. Solo `id` e `dataCreazione` restano in chiaro. */
export interface EventoCifrato {
  id: IdEvento
  dataCreazione: string
  busta: BustaCifrata
  allegati: AllegatoCifrato[]
}
