/**
 * Tipi di dominio, porte architetturali ed errori per la feature Segnalazione (RF_GU_05 / UC_03).
 *
 * Le interfacce Port (`CifratoreE2EEPort`, `ArchivioBozzePort`, `LettoreDiarioPort`)
 * sono allineate 1:1 ai contratti di `core/` in `feat/cifratura-diario` per consentire
 * sviluppo parallelo senza conflitti di merge (ADR-003).
 */

export const MAX_ALLEGATO_BYTES = 50 * 1024 * 1024 // 50 MiB (UC_03 / SC_U_07 / config.jsonc)

export const FORMATI_ALLEGATO_AMMESSI: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
  'audio/mpeg',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
  'video/mp4',
  'video/webm',
] as const

export const TIPOLOGIE_SEGNALAZIONE = [
  'MOLESTIE_SESSUALI',
  'MOLESTIE_MORALI_MOBBING',
  'VIOLENZA_DI_GENERE',
  'DISCRIMINAZIONE',
  'STALKING',
  'STRAINING',
  'ABUSO_DI_POTERE',
  'ALTRO',
] as const

export type TipologiaSegnalazione = (typeof TIPOLOGIE_SEGNALAZIONE)[number]

export const ETICHETTE_TIPOLOGIA: Record<TipologiaSegnalazione, string> = {
  MOLESTIE_SESSUALI: 'Molestie sessuali',
  MOLESTIE_MORALI_MOBBING: 'Molestie morali / Mobbing',
  VIOLENZA_DI_GENERE: 'Violenza di genere',
  DISCRIMINAZIONE: 'Discriminazione',
  STALKING: 'Stalking',
  STRAINING: 'Straining',
  ABUSO_DI_POTERE: 'Abuso di potere',
  ALTRO: 'Altro',
}

export const COMPONENTI_ACCADEMICHE = [
  'STUDENTE',
  'DOCENTE',
  'PERSONALE_TA',
  'DOTTORANDO_ASSEGNISTA',
  'ALTRO',
] as const

export type ComponenteAccademica = (typeof COMPONENTI_ACCADEMICHE)[number]

export const ETICHETTE_COMPONENTE: Record<ComponenteAccademica, string> = {
  STUDENTE: 'Studente / Studentessa',
  DOCENTE: 'Docente / Ricercatore',
  PERSONALE_TA: 'Personale tecnico-amministrativo',
  DOTTORANDO_ASSEGNISTA: 'Dottorando / Assegnista',
  ALTRO: 'Altro componente della comunità universitaria',
}

export type StatoSegnalazione = 'BOZZA' | 'INVIATA'

export type StatoPratica =
  | 'INVIATA'
  | 'PRESA_IN_CARICO'
  | 'IN_LAVORAZIONE'
  | 'IN_ATTESA_INTEGRAZIONI'
  | 'CHIUSA'
  | 'ARCHIVIATA'

export type StatoCicloVita = StatoSegnalazione | StatoPratica

export interface AllegatoSegnalazioneInput {
  id: string
  nomeFile: string
  mimeType: string
  dimensioneBytes: number
  file?: Blob
}

export interface EventoDiarioSelezionabile {
  id: string
  dataEvento: string // YYYY-MM-DD
  oraEvento: string // HH:mm
  titolo?: string
  luogo: string
  descrizione: string
  allegati: Array<{
    id: string
    nomeFile: string
    mimeType: string
    dimensioneBytes: number
    storagePath?: string
    ivContenuto?: string
  }>
}

export interface DatiModuloSegnalazione {
  idBozza?: string
  tipologia: TipologiaSegnalazione | ''
  componenteAccademica: ComponenteAccademica | ''
  titolo?: string
  descrizione: string
  eventiSelezionatiIds: string[]
  allegatiAggiuntivi: AllegatoSegnalazioneInput[]
}

export interface MetadatoStatisticoInvio {
  tipologia: TipologiaSegnalazione
  componenteAccademica: ComponenteAccademica
  anno: number
  mese: number
}

export interface PayloadCifratoE2EE {
  payload_cifrato: string // Base64 AES-256-GCM
  iv: string // Base64 96 bit (16 char)
  versione_algoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'
  dek_cifrata_cdf: string // Base64 RSA-OAEP SHA-256
  dek_cifrata_utente: string | null
  iv_dek_utente: string | null
  key_version_id: string
}

export interface RiepilogoSegnalazione {
  tipologia: TipologiaSegnalazione
  componenteAccademica: ComponenteAccademica
  titolo?: string
  anteprimaDescrizione: string
  numeroEventiDiario: number
  numeroAllegatiTotali: number
  eventiInclusi: Array<{
    id: string
    dataEvento: string
    oraEvento: string
    titolo?: string
  }>
  informativaPrivacy: string
}

export interface RiferimentoAllegatoCaricato {
  id: string
  bucket: string
  storagePath: string
  iv: string
  versioneAlgoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'
  dekCifrataCdf: string
  dekCifrataUtente: string | null
  ivDekUtente: string | null
  keyVersionId: string
  dimensioneBytes: number
}

export interface AllegatoSegnalazioneCifratoMetadata extends RiferimentoAllegatoCaricato {
  nomeFile: string
  mimeType: string
}

export interface RichiestaInvioRemoto {
  idBozza?: string
  payloadCifrato: PayloadCifratoE2EE
  metadatoStatistico: MetadatoStatisticoInvio
  eventiDiarioIds: string[]
  numeroAllegati: number
  allegatiRiferimenti?: RiferimentoAllegatoCaricato[]
}

export interface EsitoInvioSegnalazione {
  idSegnalazione: string
  idPratica: string
  codicePratica: string
  stato: 'INVIATA'
  dataInvio: string // ISO-8601 UTC
  bozzaEliminata: boolean
}

export interface RisultatoValidazione {
  valido: boolean
  erroriCampi: Partial<Record<'tipologia' | 'componenteAccademica' | 'descrizione', string>>
  erroriAllegati: string[]
}

export interface ParametriInvioSegnalazione {
  idUtente: string
  modulo: DatiModuloSegnalazione
  chiavePubblicaCDF: CryptoKey
  keyVersionId: string
  includiCopiaUtente?: boolean
}

// --- Porte disaccoppiate verso core/ e backend ---

export interface RichiestaCifraturaE2EEPort {
  dati: string
  chiavePubblicaCDF: CryptoKey
  keyVersionId: string
  includiCopiaUtente?: boolean
}

export interface CifratoreE2EEPort {
  cifraE2EE(richiesta: RichiestaCifraturaE2EEPort): Promise<PayloadCifratoE2EE>
}

export interface LettoreDiarioPort {
  ottieniEventiPerIds(parametri: {
    idUtente: string
    eventiIds: string[]
  }): Promise<EventoDiarioSelezionabile[]>
}

export interface BozzaLocaleSalvata {
  idBozza: string
  salvataIl: string
}

export interface ArchivioBozzePort {
  salvaBozzaLocale(parametri: {
    idUtente: string
    modulo: DatiModuloSegnalazione
  }): Promise<BozzaLocaleSalvata>
  eliminaBozzaLocale(parametri: { idUtente: string; idBozza: string }): Promise<void>
}

export interface CaricamentoAllegatoE2EEPortInput {
  idUtente: string
  allegato: AllegatoSegnalazioneInput & { file: Blob }
  chiavePubblicaCDF: CryptoKey
  keyVersionId: string
  includiCopiaUtente?: boolean
}

export interface CaricatoreAllegatiE2EEPort {
  cifraECaricaAllegato(
    input: CaricamentoAllegatoE2EEPortInput
  ): Promise<RiferimentoAllegatoCaricato>
}

export interface TrasportoInvioSegnalazionePort {
  invia(richiesta: RichiestaInvioRemoto): Promise<Omit<EsitoInvioSegnalazione, 'bozzaEliminata'>>
}

// --- Errori di dominio tipizzati ---

export class TransizioneStatoNonValidaError extends Error {
  readonly statoCorrente: StatoCicloVita
  readonly azione: string

  constructor(parametri: { statoCorrente: StatoCicloVita; azione: string; messaggio?: string }) {
    super(
      parametri.messaggio ??
        `Transizione "${parametri.azione}" non consentita dallo stato "${parametri.statoCorrente}".`
    )
    this.name = 'TransizioneStatoNonValidaError'
    this.statoCorrente = parametri.statoCorrente
    this.azione = parametri.azione
  }
}

export class ErroreValidazioneSegnalazioneError extends Error {
  readonly erroriCampi: RisultatoValidazione['erroriCampi']

  constructor(parametri: {
    messaggio: string
    erroriCampi: RisultatoValidazione['erroriCampi']
  }) {
    super(parametri.messaggio)
    this.name = 'ErroreValidazioneSegnalazioneError'
    this.erroriCampi = parametri.erroriCampi
  }
}

export type MotivoAllegatoNonConforme =
  | 'DIMENSIONE_ECCESSIVA'
  | 'FORMATO_NON_AMMESSO'
  | 'FILE_VUOTO'
  | 'FILE_MANCANTE'

export class AllegatoNonConformeError extends Error {
  readonly nomeFile: string
  readonly motivo: MotivoAllegatoNonConforme

  constructor(parametri: {
    nomeFile: string
    motivo: MotivoAllegatoNonConforme
    messaggio: string
  }) {
    super(parametri.messaggio)
    this.name = 'AllegatoNonConformeError'
    this.nomeFile = parametri.nomeFile
    this.motivo = parametri.motivo
  }
}

export class EventiDiarioRimossiError extends Error {
  readonly eventiRimossiIds: string[]
  readonly eventiResiduiIds: string[]

  constructor(parametri: { eventiRimossiIds: string[]; eventiResiduiIds: string[] }) {
    super(
      `Uno o più eventi selezionati dal diario non sono più disponibili (${parametri.eventiRimossiIds.length}). La selezione è stata aggiornata mantenendo i dati inseriti.`
    )
    this.name = 'EventiDiarioRimossiError'
    this.eventiRimossiIds = parametri.eventiRimossiIds
    this.eventiResiduiIds = parametri.eventiResiduiIds
  }
}

export class InvioSegnalazioneFallitoError extends Error {
  readonly bozzaSalvata: boolean
  readonly idBozza?: string

  constructor(parametri: {
    messaggio: string
    bozzaSalvata: boolean
    idBozza?: string
    cause?: unknown
  }) {
    super(parametri.messaggio, { cause: parametri.cause })
    this.name = 'InvioSegnalazioneFallitoError'
    this.bozzaSalvata = parametri.bozzaSalvata
    this.idBozza = parametri.idBozza
  }
}
