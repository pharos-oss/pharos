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
 * Risposta della RPC auditata `rpc_cdf_consulta_pratica`: descrizione, eventi del diario e
 * metadati degli allegati sono contenuti nel solo `segnalazione.payload_cifrato` (E2EE).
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
  integrazioni: Array<{
    id: string;
    payload_cifrato: string;
    iv: string;
    versione_algoritmo: string;
    dek_cifrata_cdf: string;
    key_version_id: string;
    data_invio: string;
  }>;
  cronologia_stati: Array<{
    id: string;
    stato: StatoPraticaCodice;
    data_transizione: string;
  }>;
  /** Note del CDF (visibili e riservate) ancora cifrate (RF_GCDF_04). */
  note_cdf?: NotaCdfCifrataDto[];
}

export interface NotaCdfCifrataDto {
  id: string;
  payload_cifrato: string;
  iv: string;
  visibile_utente: boolean;
  data_inserimento: string;
}

export interface NotaCdfDecifrata {
  id: string;
  /** `null` se la nota non è leggibile (chiave non corrispondente o dati alterati). */
  testo: string | null;
  visibileUtente: boolean;
  dataInserimento: string;
}

export interface AllegatoDecifrato {
  id: string;
  eventoDiarioId: string | null;
  nomeFile: string;
  formato: string;
  dimensioneByte: number;
}

export interface EventoDiarioDecifrato {
  id: string;
  dataEvento: string;
  oraEvento: string | null;
  titolo: string | null;
  luogo: string;
  descrizione: string;
  allegati: AllegatoDecifrato[];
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
  integrazioni: Array<{
    id: string;
    dataInvio: string;
    notaEsplicativa: string;
    eventiDiario: EventoDiarioDecifrato[];
    allegati: AllegatoDecifrato[];
  }>;
  cronologiaStati: Array<{
    id: string;
    stato: StatoPraticaCodice;
    dataTransizione: string;
  }>;
  /** Note del CDF decifrate, in ordine cronologico (RF_GCDF_04). */
  noteCdf?: NotaCdfDecifrata[];
  /** DEK_Pratica cifrata per il CDF e versione della chiave: servono a cifrare le nuove note. */
  dekCifrataCdf?: string;
  keyVersionId?: string;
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

export interface RispostaPresaInCaricoDTO {
  idPratica: string;
  codicePratica: string;
  statoPrecedente: 'INVIATA';
  statoCorrente: 'PRESA_IN_CARICO';
  idTransizione: string;
  auditId: number;
  dataTransizione: string;
  notificaInviata: boolean;
}

export type CodiceErrorePresaInCarico =
  | 'PRATICA_GIA_PRESA_IN_CARICO'
  | 'PRATICA_SOLA_LETTURA'
  | 'TRANSIZIONE_NON_VALIDA'
  | 'PAYLOAD_NON_VALIDO'
  | 'ID_PRATICA_NON_VALIDO'
  | 'TOKEN_MANCANTE'
  | 'SESSIONE_NON_VALIDA'
  | 'RUOLO_NON_AUTORIZZATO'
  | 'MFA_RICHIESTA'
  | 'PRATICA_NON_TROVATA'
  | 'METODO_NON_CONSENTITO'
  | 'ERRORE_AUDIT_O_PERSISTENZA'
  | 'ERRORE_INTERNO';

export class ErrorePresaInCarico extends Error {
  public readonly codice: CodiceErrorePresaInCarico;
  public readonly status?: number;

  constructor(parametri: {
    codice: CodiceErrorePresaInCarico;
    messaggio: string;
    status?: number;
    cause?: unknown;
  }) {
    super(parametri.messaggio, { cause: parametri.cause });
    this.name = 'ErrorePresaInCarico';
    this.codice = parametri.codice;
    this.status = parametri.status;
  }
}
