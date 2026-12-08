/**
 * Tipi, porte ed errori per la consultazione dello stato delle segnalazioni (RF_GU_06 / UC_04 / SC_U_05).
 *
 * Le porte (`TrasportoConsultazionePort`, `BozzeLocaliPort`, `DecifratoreNotePort`) isolano il
 * servizio da Supabase, IndexedDB e Web Crypto per consentire test unitari senza rete (ADR-003).
 */

export const STATI_PRATICA = [
  'INVIATA',
  'PRESA_IN_CARICO',
  'IN_LAVORAZIONE',
  'IN_ATTESA_INTEGRAZIONI',
  'CHIUSA',
  'ARCHIVIATA',
] as const

export type StatoPraticaCodice = (typeof STATI_PRATICA)[number]

export type EsitoPraticaCodice =
  | 'RISOLTA_PROCEDURA_INFORMALE'
  | 'AVVIATA_PROCEDURA_FORMALE'
  | 'NON_PROCEDIBILE'

export interface EsitoPraticaCifratoDto {
  id: string
  esito: EsitoPraticaCodice
  notaConclusivaCifrata: string | null
  iv: string | null
  versioneAlgoritmo: string
  dataChiusura: string
}

export interface EsitoPraticaUtente {
  id: string
  esito: EsitoPraticaCodice
  /** `null` se assente oppure non decifrabile (diario bloccato / errore decifratura). */
  notaConclusiva: string | null
  motivoNotaNonLeggibile?: 'DIARIO_BLOCCATO' | 'DECIFRATURA_FALLITA'
  dataChiusura: string
}

/** Riga dell'elenco restituita da `segnalazioni-utente-lista`: solo metadati non riservati. */
export interface PraticaElencoDto {
  id: string
  codicePratica: string
  tipologia: string
  statoCorrente: StatoPraticaCodice
  solaLettura: boolean
  dataInvio: string
  ultimoAggiornamento: string
}

export interface TransizioneStatoDto {
  id: string
  stato: StatoPraticaCodice
  dataTransizione: string
}

/** Nota del CDF resa visibile all'utente: il contenuto arriva ancora cifrato (E2EE). */
export interface NotaCdfCifrataDto {
  id: string
  payloadCifrato: string
  iv: string
  versioneAlgoritmo: string
  dataInserimento: string
}

/** Risposta di `segnalazione-utente-dettaglio`. */
export interface DettaglioPraticaDto {
  id: string
  codicePratica: string
  tipologia: string
  statoCorrente: StatoPraticaCodice
  solaLettura: boolean
  dataInvio: string
  numeroAllegati: number
  dekCifrataUtente: string | null
  ivDekUtente: string | null
  cronologiaStati: TransizioneStatoDto[]
  noteVisibili: NotaCdfCifrataDto[]
  esitoPratica?: EsitoPraticaCifratoDto | null
}

/** Bozza locale (cifrata sul dispositivo, mai visibile al CDF). */
export interface BozzaElenco {
  id: string
  /** Data dell'ultimo salvataggio (ISO-8601). */
  ultimoSalvataggio: string
  /** Presente solo se il diario è sbloccato e la bozza decifrabile. */
  titolo?: string
  tipologia?: string
}

export type VoceElenco =
  | {
      tipo: 'PRATICA'
      id: string
      codicePratica: string
      tipologia: string
      stato: StatoPraticaCodice
      solaLettura: boolean
      data: string
    }
  | {
      tipo: 'BOZZA'
      id: string
      titolo?: string
      tipologia?: string
      data: string
    }

export interface NotaCdfVisibile {
  id: string
  /** `null` se la nota non è leggibile (diario bloccato o decifratura fallita). */
  testo: string | null
  motivoNonLeggibile?: 'DIARIO_BLOCCATO' | 'DECIFRATURA_FALLITA'
  dataInserimento: string
}

export interface VoceCronologia {
  id: string
  stato: StatoPraticaCodice
  data: string
  corrente: boolean
  note: NotaCdfVisibile[]
}

export interface DettaglioSegnalazione {
  id: string
  codicePratica: string
  tipologia: string
  statoCorrente: StatoPraticaCodice
  solaLettura: boolean
  dataInvio: string
  numeroAllegati: number
  /** Dal più recente al più vecchio, come in MU_06. */
  cronologia: VoceCronologia[]
  esitoPratica?: EsitoPraticaUtente | null
}

export interface TrasportoConsultazionePort {
  ottieniElenco(): Promise<PraticaElencoDto[]>
  ottieniDettaglio(idPratica: string): Promise<DettaglioPraticaDto>
}

export interface BozzeLocaliPort {
  elencaBozze(idUtente: string): Promise<BozzaElenco[]>
}

export interface RichiestaDecifraturaNota {
  payloadCifrato: string
  iv: string
  dekCifrataUtente: string
  ivDekUtente: string
}

export interface DecifratoreNotePort {
  isSbloccato(): boolean
  decifraNota(richiesta: RichiestaDecifraturaNota): Promise<string>
}

export type CodiceErroreConsultazione = 'NON_TROVATA' | 'NON_AUTORIZZATA' | 'NON_DISPONIBILE'

export class ErroreConsultazioneSegnalazione extends Error {
  public readonly codice: CodiceErroreConsultazione

  constructor(codice: CodiceErroreConsultazione, messaggio: string, opzioni?: { cause?: unknown }) {
    super(messaggio, opzioni)
    this.name = 'ErroreConsultazioneSegnalazione'
    this.codice = codice
  }
}
