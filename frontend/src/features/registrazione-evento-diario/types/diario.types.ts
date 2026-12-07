export type StatoEventoDiario = 'REGISTRATO' | 'ALLEGATO_A_SEGNALAZIONE' | 'INVIATO';

export interface EventoDiarioInChiaro {
  data: string; // YYYY-MM-DD
  ora: string;  // HH:mm
  luogo: string;
  descrizione: string;
}

export interface PayloadCifrato {
  payload_cifrato: string;
  iv: string;
  versione_algoritmo: string;
}

export interface AllegatoCifratoOutput {
  blobCifrato: Blob;
  ivFile: string;
  metadatiCifrati: PayloadCifrato;
}

/**
 * Contratto da collegare al modulo di cifratura della issue #89 (AES-256-GCM).
 */
export interface CryptoDiarioProvider {
  cifraEvento(evento: EventoDiarioInChiaro, dekDiario: CryptoKey): Promise<PayloadCifrato>;
  cifraAllegato(file: File, dekDiario: CryptoKey): Promise<AllegatoCifratoOutput>;
}

export interface RisultatoValidazione {
  valido: boolean;
  errore?: string;
}

export interface EventoDiarioLocale {
  id: string;
  diario_id: string;
  stato: StatoEventoDiario;
  payload_cifrato: string;
  iv: string;
  versione_algoritmo: string;
  data_creazione: string;
  sincronizzato: boolean;
}

export interface AllegatoLocale {
  id: string;
  evento_diario_id: string;
  storage_path_uuid: string;
  dimensione_bytes: number;
  metadati_cifrati: string;
  iv: string;
  iv_file: string;
  versione_algoritmo: string;
  blob_cifrato: Blob;
  sincronizzato: boolean;
}

export interface SyncQueueItem {
  queueId?: number;
  tipo: 'UPSERT_EVENTO' | 'UPLOAD_ALLEGATO';
  entityId: string;
  createdAt: string;
  tentativi: number;
}

export interface RegistraEventoInput {
  diarioId: string;
  evento: EventoDiarioInChiaro;
  allegati: File[];
  dekDiario: CryptoKey;
}