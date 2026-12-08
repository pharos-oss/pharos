export interface EventoDiarioInChiaro {
  data: string; // YYYY-MM-DD
  ora: string; // HH:mm
  luogo: string;
  descrizione: string;
}

export interface RisultatoValidazione {
  valido: boolean;
  errore?: string;
}

export interface RegistraEventoInput {
  idUtente: string;
  diarioId: string;
  evento: EventoDiarioInChiaro;
  allegati: File[];
}