export type StatoPraticaIntegrazione =
  | 'INVIATA'
  | 'PRESA_IN_CARICO'
  | 'IN_LAVORAZIONE'
  | 'IN_ATTESA_DI_INTEGRAZIONI'
  | 'ARCHIVIATA'
  | 'CHIUSA';

export interface RichiestaIntegrazioneCdf {
  idPratica: string;
  codicePratica: string;
  statoCorrente: StatoPraticaIntegrazione;
  messaggioCdf: string;
  dataRichiesta: string; // ISO TIMESTAMPTZ
}

export interface EventoDiarioSelezionabile {
  id: string;
  dataEvento: string;
  titolo: string;
  numeroAllegati: number;
}

export interface ContenutoIntegrazioneInChiaro {
  notaEsplicativa: string;
  eventiDiarioIds: string[];
  nuoviAllegati: File[];
}

export interface InvioIntegrazioneInput {
  idPratica: string;
  statoCorrente: StatoPraticaIntegrazione;
  contenuto: ContenutoIntegrazioneInChiaro;
}

export interface RisultatoInvioIntegrazione {
  idPratica: string;
  statoCorrente: 'IN_LAVORAZIONE';
  dataInvio: string;
  notificaCdfInviata: boolean;
}

export interface RisultatoValidazioneIntegrazione {
  valido: boolean;
  errore?: string;
}