import {
  AllegatoNonConformeError,
  COMPONENTI_ACCADEMICHE,
  FORMATI_ALLEGATO_AMMESSI,
  MAX_ALLEGATO_BYTES,
  TIPOLOGIE_SEGNALAZIONE,
  TransizioneStatoNonValidaError,
  type AllegatoSegnalazioneInput,
  type ComponenteAccademica,
  type DatiModuloSegnalazione,
  type RisultatoValidazione,
  type StatoCicloVita,
  type TipologiaSegnalazione,
} from '../types/segnalazione'

/**
 * Pattern GoF State per il ciclo di vita della Segnalazione / Pratica (DPD + STD_01).
 *
 * La classe astratta `StatoCicloVitaBase` rifiuta per default tutte le operazioni di modifica;
 * ogni stato concreto abilita esclusivamente le transizioni valide in `STD_01_Invio_Segnalazione`,
 * garantendo il vincolo applicativo di sola lettura sugli stati terminali `CHIUSA` e `ARCHIVIATA` (RNF_A_02).
 */
export abstract class StatoCicloVitaBase {
  abstract readonly nome: StatoCicloVita

  isSolaLettura(): boolean {
    return false
  }

  salvaBozza(): StatoCicloVitaBase {
    return this.rifiuta('salvaBozza')
  }

  inviaSegnalazione(): StatoCicloVitaBase {
    return this.rifiuta('inviaSegnalazione')
  }

  eliminaBozza(): boolean {
    return this.rifiuta('eliminaBozza')
  }

  prendiInCarico(): StatoCicloVitaBase {
    return this.rifiuta('prendiInCarico')
  }

  avviaLavorazione(): StatoCicloVitaBase {
    return this.rifiuta('avviaLavorazione')
  }

  richiediIntegrazioni(): StatoCicloVitaBase {
    return this.rifiuta('richiediIntegrazioni')
  }

  inviaIntegrazioni(): StatoCicloVitaBase {
    return this.rifiuta('inviaIntegrazioni')
  }

  chiudiPratica(): StatoCicloVitaBase {
    return this.rifiuta('chiudiPratica')
  }

  interrompiIter(): StatoCicloVitaBase {
    return this.rifiuta('interrompiIter')
  }

  protected rifiuta(azione: string): never {
    throw new TransizioneStatoNonValidaError({
      statoCorrente: this.nome,
      azione,
    })
  }
}

class StatoBozza extends StatoCicloVitaBase {
  readonly nome = 'BOZZA' as const

  override salvaBozza(): StatoCicloVitaBase {
    return this
  }

  override inviaSegnalazione(): StatoCicloVitaBase {
    return new StatoInviata()
  }

  override eliminaBozza(): boolean {
    return true
  }
}

class StatoInviata extends StatoCicloVitaBase {
  readonly nome = 'INVIATA' as const

  override prendiInCarico(): StatoCicloVitaBase {
    return new StatoPresaInCarico()
  }

  override interrompiIter(): StatoCicloVitaBase {
    return new StatoArchiviata()
  }
}

class StatoPresaInCarico extends StatoCicloVitaBase {
  readonly nome = 'PRESA_IN_CARICO' as const

  override avviaLavorazione(): StatoCicloVitaBase {
    return new StatoInLavorazione()
  }

  override interrompiIter(): StatoCicloVitaBase {
    return new StatoArchiviata()
  }
}

class StatoInLavorazione extends StatoCicloVitaBase {
  readonly nome = 'IN_LAVORAZIONE' as const

  override richiediIntegrazioni(): StatoCicloVitaBase {
    return new StatoInAttesaDiIntegrazioni()
  }

  override chiudiPratica(): StatoCicloVitaBase {
    return new StatoChiusa()
  }

  override interrompiIter(): StatoCicloVitaBase {
    return new StatoArchiviata()
  }
}

class StatoInAttesaDiIntegrazioni extends StatoCicloVitaBase {
  readonly nome = 'IN_ATTESA_INTEGRAZIONI' as const

  override inviaIntegrazioni(): StatoCicloVitaBase {
    return new StatoInLavorazione()
  }

  override interrompiIter(): StatoCicloVitaBase {
    return new StatoArchiviata()
  }
}

class StatoChiusa extends StatoCicloVitaBase {
  readonly nome = 'CHIUSA' as const

  override isSolaLettura(): boolean {
    return true
  }
}

class StatoArchiviata extends StatoCicloVitaBase {
  readonly nome = 'ARCHIVIATA' as const

  override isSolaLettura(): boolean {
    return true
  }
}

const STATI_FACTORY: Record<StatoCicloVita, () => StatoCicloVitaBase> = {
  BOZZA: () => new StatoBozza(),
  INVIATA: () => new StatoInviata(),
  PRESA_IN_CARICO: () => new StatoPresaInCarico(),
  IN_LAVORAZIONE: () => new StatoInLavorazione(),
  IN_ATTESA_INTEGRAZIONI: () => new StatoInAttesaDiIntegrazioni(),
  CHIUSA: () => new StatoChiusa(),
  ARCHIVIATA: () => new StatoArchiviata(),
}

/**
 * Context del pattern State per il ciclo di vita di una Segnalazione/Pratica (STD_01).
 */
export class GestoreStatoSegnalazione {
  private stato: StatoCicloVitaBase
  private eliminata = false

  constructor(opzioni: { statoIniziale?: StatoCicloVita } = {}) {
    const iniziale = opzioni.statoIniziale ?? 'BOZZA'
    this.stato = STATI_FACTORY[iniziale]()
  }

  ottieniStatoCorrente(): StatoCicloVita {
    return this.stato.nome
  }

  isSolaLettura(): boolean {
    return this.stato.isSolaLettura()
  }

  isEliminata(): boolean {
    return this.eliminata
  }

  salvaBozza(): StatoCicloVita {
    this.assicuraAttiva('salvaBozza')
    this.stato = this.stato.salvaBozza()
    return this.stato.nome
  }

  inviaSegnalazione(): StatoCicloVita {
    this.assicuraAttiva('inviaSegnalazione')
    this.stato = this.stato.inviaSegnalazione()
    return this.stato.nome
  }

  eliminaBozza(): boolean {
    this.assicuraAttiva('eliminaBozza')
    const esito = this.stato.eliminaBozza()
    this.eliminata = esito
    return esito
  }

  prendiInCarico(): StatoCicloVita {
    this.assicuraAttiva('prendiInCarico')
    this.stato = this.stato.prendiInCarico()
    return this.stato.nome
  }

  avviaLavorazione(): StatoCicloVita {
    this.assicuraAttiva('avviaLavorazione')
    this.stato = this.stato.avviaLavorazione()
    return this.stato.nome
  }

  richiediIntegrazioni(): StatoCicloVita {
    this.assicuraAttiva('richiediIntegrazioni')
    this.stato = this.stato.richiediIntegrazioni()
    return this.stato.nome
  }

  inviaIntegrazioni(): StatoCicloVita {
    this.assicuraAttiva('inviaIntegrazioni')
    this.stato = this.stato.inviaIntegrazioni()
    return this.stato.nome
  }

  chiudiPratica(): StatoCicloVita {
    this.assicuraAttiva('chiudiPratica')
    this.stato = this.stato.chiudiPratica()
    return this.stato.nome
  }

  interrompiIter(): StatoCicloVita {
    this.assicuraAttiva('interrompiIter')
    this.stato = this.stato.interrompiIter()
    return this.stato.nome
  }

  private assicuraAttiva(azione: string): void {
    if (this.eliminata) {
      throw new TransizioneStatoNonValidaError({
        statoCorrente: this.stato.nome,
        azione,
        messaggio: 'Operazione non consentita su una bozza già eliminata.',
      })
    }
  }
}

// --- Validazione modulo e allegati (UC_03 / SC_U_07) ---

function isTipologiaValida(valore: string): valore is TipologiaSegnalazione {
  return (TIPOLOGIE_SEGNALAZIONE as readonly string[]).includes(valore)
}

function isComponenteValida(valore: string): valore is ComponenteAccademica {
  return (COMPONENTI_ACCADEMICHE as readonly string[]).includes(valore)
}

export function validaAllegatoSegnalazione(allegato: AllegatoSegnalazioneInput): void {
  if (allegato.dimensioneBytes <= 0) {
    throw new AllegatoNonConformeError({
      nomeFile: allegato.nomeFile,
      motivo: 'FILE_VUOTO',
      messaggio: `L'allegato "${allegato.nomeFile}" è vuoto e non può essere caricato.`,
    })
  }
  if (allegato.dimensioneBytes > MAX_ALLEGATO_BYTES) {
    throw new AllegatoNonConformeError({
      nomeFile: allegato.nomeFile,
      motivo: 'DIMENSIONE_ECCESSIVA',
      messaggio: `L'allegato "${allegato.nomeFile}" supera il limite massimo consentito di 50 MB.`,
    })
  }
  if (!FORMATI_ALLEGATO_AMMESSI.includes(allegato.mimeType)) {
    throw new AllegatoNonConformeError({
      nomeFile: allegato.nomeFile,
      motivo: 'FORMATO_NON_AMMESSO',
      messaggio: `Formato "${allegato.mimeType}" non ammesso per "${allegato.nomeFile}". Formati consentiti: immagini (JPG, PNG, WebP), PDF, testo, audio e video MP4/WebM.`,
    })
  }
}

function isDescrizioneValida(descrizione: string | undefined): boolean {
  if (!descrizione) {
    return false
  }
  return descrizione.trim().length >= 10
}

function validaCampiModulo(
  modulo: DatiModuloSegnalazione
): RisultatoValidazione['erroriCampi'] {
  const erroriCampi: RisultatoValidazione['erroriCampi'] = {}

  if (!isTipologiaValida(modulo.tipologia)) {
    erroriCampi.tipologia = 'Selezionare una tipologia di segnalazione valida.'
  }
  if (!isComponenteValida(modulo.componenteAccademica)) {
    erroriCampi.componenteAccademica = 'Selezionare la componente accademica di appartenenza.'
  }
  if (!isDescrizioneValida(modulo.descrizione)) {
    erroriCampi.descrizione =
      'Inserire una descrizione dei fatti di almeno 10 caratteri.'
  }

  return erroriCampi
}

function validaSingoloAllegato(
  allegato: DatiModuloSegnalazione['allegatiAggiuntivi'][number]
): string | null {
  try {
    validaAllegatoSegnalazione(allegato)
    return null
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

function raccogliErroriAllegati(
  allegati: DatiModuloSegnalazione['allegatiAggiuntivi']
): string[] {
  const errori: string[] = []
  for (const allegato of allegati) {
    const errore = validaSingoloAllegato(allegato)
    if (errore) {
      errori.push(errore)
    }
  }
  return errori
}

export function validaModuloSegnalazione(modulo: DatiModuloSegnalazione): RisultatoValidazione {
  const erroriCampi = validaCampiModulo(modulo)
  const erroriAllegati = raccogliErroriAllegati(modulo.allegatiAggiuntivi)

  return {
    valido: Object.keys(erroriCampi).length === 0 && erroriAllegati.length === 0,
    erroriCampi,
    erroriAllegati,
  }
}
