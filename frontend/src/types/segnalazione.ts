/**
 * types/ segnalazione.typ
 * Data: 05/12/2026
 * Autore: Gianmarco Raimondi, Leonardo Trotta
 * Descrizione: Questo file descrive le interfacce e i tipi utilizzati dai moduli che fanno
 * uso di segnalazioni
 * 
*/

// ============================================================================
// Tipi primitivi e utility funzionali
// ============================================================================

export type UUID = string;
export type Base64String = string;
export type IsoDateTimeString = string;
export type CodicePratica = string;

export type Result<T, E> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export const ok = <T>(value: T): Result<T, never> => ({
  ok: true,
  value,
});

export const err = <E>(error: E): Result<never, E> => ({
  ok: false,
  error,
});

export const TipologiaSegnalazione = {
  MOLESTIA_SESSUALE: 'MOLESTIA_SESSUALE',
  MOLESTIA_MORALE: 'MOLESTIA_MORALE',
  MOBBING: 'MOBBING',
  STRAINING: 'STRAINING',
  STALKING: 'STALKING',
  DISCRIMINAZIONE: 'DISCRIMINAZIONE',
  VIOLENZA_GENERE: 'VIOLENZA_GENERE',
  ABUSO: 'ABUSO',
  ALTRO: 'ALTRO',
} as const;

export type TipologiaSegnalazione =
  (typeof TipologiaSegnalazione)[keyof typeof TipologiaSegnalazione];

export const ETICHETTE_TIPOLOGIA_SEGNALAZIONE: Readonly<
  Record<TipologiaSegnalazione, string>
> = {
  [TipologiaSegnalazione.MOLESTIA_SESSUALE]: 'Molestia sessuale',
  [TipologiaSegnalazione.MOLESTIA_MORALE]: 'Molestia morale',
  [TipologiaSegnalazione.MOBBING]: 'Mobbing',
  [TipologiaSegnalazione.STRAINING]: 'Straining',
  [TipologiaSegnalazione.STALKING]: 'Stalking',
  [TipologiaSegnalazione.DISCRIMINAZIONE]: 'Discriminazione',
  [TipologiaSegnalazione.VIOLENZA_GENERE]: 'Violenza di genere',
  [TipologiaSegnalazione.ABUSO]: 'Abuso',
  [TipologiaSegnalazione.ALTRO]: 'Altro',
};

export const ComponenteAccademica = {
  STUDENTE: 'STUDENTE',
  DOCENTE: 'DOCENTE',
  // Personale Tecnico-Amministrativo
  PERSONALE_TA: 'PERSONALE_TA',
  DOTTORANDO_ASSEGNISTA: 'DOTTORANDO_ASSEGNISTA',
  ALTRO: 'ALTRO',
} as const;

export type ComponenteAccademica =
  (typeof ComponenteAccademica)[keyof typeof ComponenteAccademica];

export const StatoSegnalazione = {
  BOZZA: 'BOZZA',
  INVIATA: 'INVIATA',
} as const;

export type StatoSegnalazione =
  (typeof StatoSegnalazione)[keyof typeof StatoSegnalazione];

export const StatoPratica = {
  INVIATA: 'INVIATA',
  PRESA_IN_CARICO: 'PRESA_IN_CARICO',
  IN_LAVORAZIONE: 'IN_LAVORAZIONE',
  IN_ATTESA_INTEGRAZIONI: 'IN_ATTESA_INTEGRAZIONI',
  CHIUSA: 'CHIUSA',
  ARCHIVIATA: 'ARCHIVIATA',
} as const;

export type StatoPratica =
  (typeof StatoPratica)[keyof typeof StatoPratica];

/** Stati del flusso della segnalazione, necessari per gestire la segnalazione tramite state patten */
export const StatoFlussoInvio = {
  COMPOSIZIONE: 'COMPOSIZIONE',
  VALIDAZIONE: 'VALIDAZIONE',
  RIEPILOGO_INFORMATIVA: 'RIEPILOGO_INFORMATIVA',
  CIFRATURA_E_UPLOAD: 'CIFRATURA_E_UPLOAD',
  INVIO_BACKEND: 'INVIO_BACKEND',
  INVIATA: 'INVIATA',
} as const;

export type StatoFlussoInvio =
  (typeof StatoFlussoInvio)[keyof typeof StatoFlussoInvio];

// ============================================================================
// Costanti di validazione allegati (RNF_U_02)
// ============================================================================

export const DIMENSIONE_MAX_ALLEGATO_BYTES = 50 * 1024 * 1024; // 50 MB

export const MIME_ALLEGATI_AMMESSI = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'audio/mpeg',
  'audio/mp4',
  'video/mp4',
] as const;

export type MimeAllegatoAmmesso = (typeof MIME_ALLEGATI_AMMESSI)[number];

// ============================================================================
// Modelli crittografici End-to-End (RNF_A_01)
// ============================================================================

/** Blocco cifrato con AES-256-GCM (IV a 96 bit / 12 byte codificato Base64) */
export interface Ciphertext {
  readonly ciphertextB64: Base64String;
  readonly ivB64: Base64String;
}

/** Envelope Encryption della DEK_Pratica tramite RSA-OAEP SHA-256 */
export interface WrappedDek {
  readonly dekCifrataCdfB64: Base64String;
  readonly dekCifrataUtenteB64: Base64String;
  readonly keyVersionId: string;
}

/** Riferimento a un allegato cifrato caricato su Storage privato con UUID opaco */
export interface AllegatoCifratoRemoto {
  readonly storageObjectId: UUID;
  readonly ivB64: Base64String;
  readonly metadatiCifrati: Ciphertext;
  readonly dimensioneCifrataBytes: number;
}

/** Evento del diario cifrato con DEK_Pratica per inclusione nella segnalazione */
export interface EventoSegnalazioneCifrato {
  readonly eventoId: UUID;
  readonly contenutoCifrato: Ciphertext;
  readonly allegati: readonly AllegatoCifratoRemoto[];
}

/** Payload sensibile integralmente cifrato lato client prima dell'invio */
export interface PayloadSegnalazioneCifrata {
  readonly descrizioneCifrata: Ciphertext;
  readonly eventiCifrati: readonly EventoSegnalazioneCifrato[];
  readonly wrappedDek: WrappedDek;
}

/**
 * Metadati statistici non identificativi trasmessi separatamente per il CUG.
 * Privi di qualsiasi riferimento all'identità dell'utente o al codice pratica.
 */
export interface MetadatoStatisticoAnonimo {
  readonly tipologia: TipologiaSegnalazione;
  readonly componenteAccademica: ComponenteAccademica;
  readonly annoMese: string; // formato YYYY-MM
}

// ============================================================================
// Modelli locali (ArchivioOfflineLocale / IndexedDB)
// ============================================================================

export interface AllegatoDiarioLocale {
  readonly id: UUID;
  readonly nomeFile: string;
  readonly mimeType: string;
  readonly dimensioneBytes: number;
  readonly contenutoBinario: ArrayBuffer;
}

export interface EventoDiarioLocale {
  readonly id: UUID;
  readonly dataOraEvento: IsoDateTimeString;
  readonly luogo: string;
  readonly descrizione: string;
  readonly allegati: readonly AllegatoDiarioLocale[];
  readonly giaSegnalato: boolean;
  readonly aggiornatoIl: IsoDateTimeString;
}

export interface BozzaSegnalazioneLocale {
  readonly id: UUID;
  readonly tipologia: TipologiaSegnalazione | null;
  readonly descrizione: string;
  readonly eventiIds: readonly UUID[];
  readonly stato: typeof StatoSegnalazione.BOZZA;
  readonly creataIl: IsoDateTimeString;
  readonly aggiornataIl: IsoDateTimeString;
}

// ============================================================================
// Gestione errori ed edge case (RF_GU_05, SC_U_07, TF_INV_11–14)
// ============================================================================

export const CodiceErroreInvio = {
  TIPOLOGIA_MANCANTE: 'TIPOLOGIA_MANCANTE',
  DESCRIZIONE_VUOTA: 'DESCRIZIONE_VUOTA',
  ALLEGATO_NON_CONFORME: 'ALLEGATO_NON_CONFORME',
  EVENTO_RIMOSSO_DAL_DIARIO: 'EVENTO_RIMOSSO_DAL_DIARIO',
  EVENTO_GIA_ASSOCIATO: 'EVENTO_GIA_ASSOCIATO',
  ERRORE_CIFRATURA: 'ERRORE_CIFRATURA',
  ERRORE_UPLOAD_ALLEGATO: 'ERRORE_UPLOAD_ALLEGATO',
  ERRORE_RETE_O_SERVER: 'ERRORE_RETE_O_SERVER',
} as const;

export type CodiceErroreInvio =
  (typeof CodiceErroreInvio)[keyof typeof CodiceErroreInvio];

export interface ErroreInvio {
  readonly codice: CodiceErroreInvio;
  readonly messaggio: string;
  readonly dettagli?: {
    readonly eventoId?: UUID;
    readonly nomeFile?: string;
    readonly formatiAmmessi?: readonly string[];
    readonly dimensioneMaxBytes?: number;
    readonly bozzaLocaleSalvata?: boolean;
  };
}

// ============================================================================
// Contratti applicativi e API (SDD MO_GU & Edge Functions)
// ============================================================================

export interface DatiComposizioneSegnalazione {
  readonly tipologia: TipologiaSegnalazione | null;
  readonly descrizione: string;
  readonly eventiIds: readonly UUID[];
  readonly bozzaId?: UUID;
  readonly componenteAccademica: ComponenteAccademica;
}

export interface RichiestaInviaSegnalazioneDTO {
  readonly payloadCifrato: PayloadSegnalazioneCifrata;
  readonly metadatiStatistici: MetadatoStatisticoAnonimo;
  readonly eventiIds: readonly UUID[];
  readonly bozzaId?: UUID;
}

export interface RispostaInviaSegnalazioneDTO {
  readonly codicePratica: CodicePratica;
  readonly stato: typeof StatoPratica.INVIATA;
  readonly dataInvio: IsoDateTimeString;
}

/** Firma allineata a SDD (MO_GU — GestoreSegnalazione) */
export interface IGestoreSegnalazione {
  inviaSegnalazione(
    tipologia: TipologiaSegnalazione,
    descrizioneCifrata: Ciphertext,
    eventiIds: readonly UUID[],
    bozzaId?: UUID,
  ): Promise<Result<CodicePratica, ErroreInvio>>;
}

/** Alias allineato al diagramma delle classi SDD (`MetadatoStatistico`) */
export type MetadatoStatistico = MetadatoStatisticoAnonimo;

/** Entità `Allegato` riferita a un file cifrato caricato su Storage privato */
export interface Allegato {
  readonly id: UUID;
  readonly storageObjectId: UUID;
  readonly eventoId?: UUID;
  readonly ivB64: Base64String;
  readonly metadatiCifrati: Ciphertext;
  readonly dimensioneCifrataBytes: number;
}

/** Entità `Segnalazione` restituita da `GestoreSegnalazione.inviaSegnalazione` */
export interface Segnalazione {
  readonly id: UUID;
  readonly codicePratica: CodicePratica;
  readonly stato: typeof StatoSegnalazione.INVIATA;
  readonly statoPratica: typeof StatoPratica.INVIATA;
  readonly dataInvio: IsoDateTimeString;
  readonly datiCifrati: Uint8Array;
  readonly allegati: readonly Allegato[];
}