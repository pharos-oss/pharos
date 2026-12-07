export interface BozzaInChiaro {
  tipologia: string;
  descrizione: string;
  eventiDiarioIds: string[];
}

export interface PayloadBozzaCifrato {
  payload_cifrato: string;
  iv: string;
  versione_algoritmo: string;
}

/**
 * Contratto crittografico da collegare al modulo utente della issue #89 (AES-256-GCM).
 * La bozza resta cifrata solo per l'utente e mai leggibile dal CDF.
 */
export interface CryptoBozzaProvider {
  cifraBozza(bozza: BozzaInChiaro, dekUtente: CryptoKey): Promise<PayloadBozzaCifrato>;
  decifraBozza(record: PayloadBozzaCifrato, dekUtente: CryptoKey): Promise<BozzaInChiaro>;
}

export interface RisultatoValidazioneBozza {
  valido: boolean;
  errore?: string;
}

export interface RiepilogoBozza {
  id: string;
  stato: 'BOZZA';
  ultimoSalvataggio: string; // ISO TIMESTAMPTZ
  contenuto: BozzaInChiaro;
}

export interface RisultatoSalvataggioBozza {
  id: string;
  ultimoSalvataggio: string;
}

export interface RisultatoRipresaBozza {
  bozza: RiepilogoBozza;
  eventiRimossiIds: string[];
}

export interface SalvaBozzaInput {
  bozzaId?: string;
  utenteId: string;
  contenuto: BozzaInChiaro;
  dekUtente: CryptoKey;
}

export interface RigaBozzaDb {
  id: string;
  stato: 'BOZZA';
  payload_cifrato: string;
  iv: string;
  versione_algoritmo: string;
  updated_at: string;
}