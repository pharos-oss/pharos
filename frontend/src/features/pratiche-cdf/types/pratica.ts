export type StatoPraticaCodice =
  | 'INVIATA'
  | 'PRESA_IN_CARICO'
  | 'IN_LAVORAZIONE'
  | 'IN_ATTESA_INTEGRAZIONI'
  | 'CHIUSA'
  | 'ARCHIVIATA';

/**
 * Metadati non sensibili mostrati nella Dashboard CDF (MU_07)
 * prima dell'apertura della pratica (RF_GCDF_01).
 */
export interface RiepilogoPraticaCdf {
  id: string;
  codicePratica: string;
  tipologia: string;
  dataRicezione: string;
  statoCorrente: StatoPraticaCodice;
  keyVersionId: string;
  numeroEventiAllegati: number;
}

export interface KpiDashboardCdf {
  nuoveDaPrendereInCarico: number;
  inLavorazione: number;
  inAttesaIntegrazioni: number;
  chiuseAnnoCorrente: number;
}

export interface ElencoSegnalazioniCdfRisposta {
  pratiche: RiepilogoPraticaCdf[];
  kpi: KpiDashboardCdf;
}

/**
 * Payload cifrato restituito dalla RPC auditata `rpc_cdf_consulta_pratica`.
 */
export interface PraticaCifrataDto {
  audit_id: number;
  id: string;
  codice_pratica: string;
  tipologia: string;
  data_ricezione: string;
  stato_corrente: StatoPraticaCodice;
  dek_cifrata_cdf: string;
  key_version_id: string;
  segnalazione: {
    id: string;
    payload_cifrato: string;
    iv: string;
    versione_algoritmo: string;
    data_invio: string;
  };
  eventi_allegati: Array<{
    id: string;
    data_evento: string;
    ora_evento: string | null;
    data_inserimento: string;
    payload_cifrato: string;
    iv: string;
    versione_algoritmo: string;
  }>;
  allegati: Array<{
    id: string;
    evento_diario_id: string | null;
    storage_object_key: string;
    dimensione_byte: number;
    metadati_cifrati: string;
    iv: string;
    creato_il: string;
  }>;
  cronologia_stati: Array<{
    id: string;
    stato: StatoPraticaCodice;
    data_transizione: string;
  }>;
}

export interface EventoDiarioDecifrato {
  id: string;
  dataEvento: string;
  oraEvento: string | null;
  dataInserimento: string;
  luogo: string;
  descrizione: string;
}

export interface AllegatoDecifrato {
  id: string;
  eventoDiarioId: string | null;
  storageObjectKey: string;
  nomeFile: string;
  formato: string;
  dimensioneByte: number;
  creatoIl: string;
}

export interface PraticaDecifrata {
  auditId: number;
  id: string;
  codicePratica: string;
  tipologia: string;
  dataRicezione: string;
  dataInvio: string;
  statoCorrente: StatoPraticaCodice;
  descrizione: string;
  /** Esito della triage IA (MU_08), mostrato solo se disponibile nel payload. */
  triageIa?: string | null;
  eventiAllegati: EventoDiarioDecifrato[];
  allegati: AllegatoDecifrato[];
  cronologiaStati: Array<{
    id: string;
    stato: StatoPraticaCodice;
    dataTransizione: string;
  }>;
}

export interface KeystoreCifratoCdfDto {
  keyVersionId: string;
  chiavePrivataCifrataBase64: string;
  saltBase64: string;
  ivBase64: string;
  iterazioniPbkdf2: number;
}

export interface RichiestaUnwrapDekPratica {
  dekCifrataBase64: string;
  keyVersionId: string;
}

export interface RichiestaDecifraturaPayloadHsm {
  payloadCifratoBase64: string;
  ivBase64: string;
  dekPratica: CryptoKey;
}

/**
 * Interfaccia verso il modulo crittografico CDF (ADR-002 §5.2):
 * nell'MVP implementata da `ServizioHSMKeystoreLocale`, sostituibile a regime con KMS/HSM.
 */
export interface IServizioHSM {
  isSbloccato(): boolean;
  blocca(): void;
  sbloccaConPassphrase(keystore: KeystoreCifratoCdfDto, passphrase: string): Promise<void>;
  unwrapDekPratica(richiesta: RichiestaUnwrapDekPratica): Promise<CryptoKey>;
  decifraPayloadJson<T>(richiesta: RichiestaDecifraturaPayloadHsm): Promise<T>;
}
