export type StatoPraticaIntegrazione =
  | 'INVIATA'
  | 'PRESA_IN_CARICO'
  | 'IN_LAVORAZIONE'
  | 'IN_ATTESA_INTEGRAZIONI'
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
  oraEvento: string;
  titolo?: string;
  luogo: string;
  descrizione: string;
  allegati: Array<{
    id: string;
    nomeFile: string;
    mimeType: string;
    dimensioneBytes: number;
    storagePath?: string;
    ivContenuto?: string;
  }>;
}

export interface ContenutoIntegrazioneInChiaro {
  notaEsplicativa: string;
  eventiDiario: Array<{
    id: string;
    dataEvento: string;
    oraEvento: string;
    titolo?: string;
    luogo: string;
    descrizione: string;
    allegati: Array<{
      id: string;
      nomeFile: string;
      mimeType: string;
      dimensioneBytes: number;
      storagePath?: string;
      ivContenuto?: string;
    }>;
  }>;
  nuoviAllegati: File[];
}

export interface InvioIntegrazioneInput {
  idPratica: string;
  idUtente: string;
  statoCorrente: StatoPraticaIntegrazione;
  chiavePubblicaCDF: CryptoKey;
  keyVersionId: string;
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