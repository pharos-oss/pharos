import type { ArchivioOfflineLocale } from './archivioOfflineLocale'
import type { GestoreCifraturaClient } from './gestoreCifraturaClient'
import type {
  AllegatoCifrato,
  AllegatoDecifrato,
  AllegatoInput,
  DatiEvento,
  EventoCifrato,
  EventoDiario,
  IdEvento,
  NuovoEvento,
} from './tipi'

export interface LimitiAllegato {
  dimensioneMaxByte: number
  formatiAmmessi: string[]
}

/**
 * DA CONFERMARE con i PM: il RAD (UC_03, passo 4) indica «file < es. 50MB» e «formato
 * ammesso» senza valori definitivi; è stato citato anche un limite di 1 MB.
 */
export const LIMITI_ALLEGATO_PREDEFINITI: LimitiAllegato = {
  dimensioneMaxByte: 50 * 1024 * 1024,
  formatiAmmessi: ['image/jpeg', 'image/png', 'application/pdf'],
}

export type CodiceErroreDiario =
  | 'CAMPO_OBBLIGATORIO'
  | 'ALLEGATO_TROPPO_GRANDE'
  | 'FORMATO_NON_AMMESSO'
  | 'EVENTO_NON_TROVATO'
  | 'EVENTO_NON_MODIFICABILE'

export class ErroreDiario extends Error {
  readonly codice: CodiceErroreDiario

  constructor(codice: CodiceErroreDiario, messaggio: string) {
    super(messaggio)
    this.name = 'ErroreDiario'
    this.codice = codice
  }
}

export interface DipendenzeServizioDiarioClient {
  cifratura: GestoreCifraturaClient
  archivio: ArchivioOfflineLocale
  limitiAllegato?: LimitiAllegato
  /**
   * Un evento già incluso in una segnalazione non è più modificabile (RF_GU_03).
   * TODO: sostituire con la verifica reale quando esisterà il legame Segnalazione–EventoDiario.
   */
  eventoModificabile?: (id: IdEvento) => Promise<boolean>
  generaId?: () => string
  adesso?: () => Date
}

/**
 * Orchestrazione client del Diario (lato PWA): coordina `GestoreCifraturaClient` e
 * `ArchivioOfflineLocale`. NOTA: non è una classe dell'SDD — il `GestoreDiario` dell'SDD
 * (MO_GU) è il controllo lato server (sincronizzaEvento, validaAllegato, ...). DA CONFERMARE
 * con i TM se questa logica debba vivere in InterfacciaUtente/composable Vue.
 */
export class ServizioDiarioClient {
  readonly #cifratura: GestoreCifraturaClient
  readonly #archivio: ArchivioOfflineLocale
  readonly #limiti: LimitiAllegato
  readonly #eventoModificabile: (id: IdEvento) => Promise<boolean>
  readonly #generaId: () => string
  readonly #adesso: () => Date

  constructor(dipendenze: DipendenzeServizioDiarioClient) {
    this.#cifratura = dipendenze.cifratura
    this.#archivio = dipendenze.archivio
    this.#limiti = dipendenze.limitiAllegato ?? LIMITI_ALLEGATO_PREDEFINITI
    this.#eventoModificabile = dipendenze.eventoModificabile ?? (() => Promise.resolve(true))
    this.#generaId = dipendenze.generaId ?? (() => crypto.randomUUID())
    this.#adesso = dipendenze.adesso ?? (() => new Date())
  }

  /** RAD: validaAllegato(). Lancia `ErroreDiario` se formato o dimensione non sono ammessi. */
  validaAllegato(allegato: AllegatoInput): void {
    if (!this.#limiti.formatiAmmessi.includes(allegato.formato)) {
      throw new ErroreDiario(
        'FORMATO_NON_AMMESSO',
        `Formato non ammesso: ${allegato.formato}. Formati ammessi: ${this.#limiti.formatiAmmessi.join(', ')}.`,
      )
    }
    if (allegato.contenuto.byteLength > this.#limiti.dimensioneMaxByte) {
      throw new ErroreDiario(
        'ALLEGATO_TROPPO_GRANDE',
        `Allegato oltre il limite di ${this.#limiti.dimensioneMaxByte} byte.`,
      )
    }
  }

  /** RAD: aggiungiEvento() + cifraContenuto(). Restituisce l'id del nuovo evento. */
  async aggiungiEvento(nuovo: NuovoEvento): Promise<IdEvento> {
    this.#validaEvento(nuovo)
    const id = this.#generaId()
    const evento = await this.#cifraEvento(id, this.#adesso().toISOString(), nuovo)
    await this.#archivio.salvaEventoLocale(evento)
    await this.#archivio.accodaSincronizzazione({ tipo: 'salva', evento })
    return id
  }

  /** RAD: ottieniEventi(). Restituisce gli eventi decifrati in ordine cronologico. */
  async ottieniEventi(): Promise<EventoDiario[]> {
    const cifrati = await this.#archivio.elencaEventiLocali()
    const eventi = await Promise.all(cifrati.map((evento) => this.#decifraEvento(evento)))
    return eventi.sort((a, b) => `${a.data}T${a.ora}`.localeCompare(`${b.data}T${b.ora}`))
  }

  /** RF_GU_03: modifica di un evento non ancora incluso in una segnalazione. */
  async modificaEvento(id: IdEvento, nuovo: NuovoEvento): Promise<void> {
    const esistente = await this.#archivio.ottieniEventoLocale(id)
    if (!esistente) {
      throw new ErroreDiario('EVENTO_NON_TROVATO', `Evento ${id} non trovato.`)
    }
    if (!(await this.#eventoModificabile(id))) {
      throw new ErroreDiario('EVENTO_NON_MODIFICABILE', `L'evento ${id} è già in una segnalazione.`)
    }
    this.#validaEvento(nuovo)
    const evento = await this.#cifraEvento(id, esistente.dataCreazione, nuovo)
    await this.#archivio.salvaEventoLocale(evento)
    await this.#archivio.accodaSincronizzazione({ tipo: 'salva', evento })
  }

  /** RAD: rimuoviEvento() (RF_GU_03). */
  async rimuoviEvento(id: IdEvento): Promise<void> {
    if (!(await this.#archivio.ottieniEventoLocale(id))) {
      throw new ErroreDiario('EVENTO_NON_TROVATO', `Evento ${id} non trovato.`)
    }
    if (!(await this.#eventoModificabile(id))) {
      throw new ErroreDiario('EVENTO_NON_MODIFICABILE', `L'evento ${id} è già in una segnalazione.`)
    }
    await this.#archivio.eliminaEventoLocale(id)
    await this.#archivio.accodaSincronizzazione({ tipo: 'elimina', id })
  }

  #validaEvento(evento: NuovoEvento): void {
    // DA CONFERMARE: elenco dei campi obbligatori (RAD, UC_03 passo 4).
    const campi: (keyof DatiEvento)[] = ['data', 'ora', 'luogo', 'descrizione']
    for (const campo of campi) {
      if (evento[campo].trim() === '') {
        throw new ErroreDiario('CAMPO_OBBLIGATORIO', `Il campo «${campo}» è obbligatorio.`)
      }
    }
    evento.allegati.forEach((allegato) => this.validaAllegato(allegato))
  }

  async #cifraEvento(id: IdEvento, dataCreazione: string, nuovo: NuovoEvento): Promise<EventoCifrato> {
    const dati: DatiEvento = {
      data: nuovo.data,
      ora: nuovo.ora,
      luogo: nuovo.luogo,
      descrizione: nuovo.descrizione,
    }
    const busta = await this.#cifratura.cifraLocaleAES(JSON.stringify(dati), `evento:${id}`)
    const allegati: AllegatoCifrato[] = await Promise.all(
      nuovo.allegati.map(async (allegato) => {
        const idAllegato = this.#generaId()
        const metadati = JSON.stringify({ nomeFile: allegato.nomeFile, formato: allegato.formato })
        return {
          id: idAllegato,
          metadatiCifrati: await this.#cifratura.cifraLocaleAES(metadati, `allegato-meta:${id}:${idAllegato}`),
          contenutoCifrato: await this.#cifratura.cifraLocaleAES(allegato.contenuto, `allegato:${id}:${idAllegato}`),
        }
      }),
    )
    return { id, dataCreazione, busta, allegati }
  }

  async #decifraEvento(evento: EventoCifrato): Promise<EventoDiario> {
    const dati = JSON.parse(
      await this.#cifratura.decifraLocaleAES(evento.busta, `evento:${evento.id}`),
    ) as DatiEvento
    const allegati: AllegatoDecifrato[] = await Promise.all(
      evento.allegati.map(async (allegato) => {
        const metadati = JSON.parse(
          await this.#cifratura.decifraLocaleAES(
            allegato.metadatiCifrati,
            `allegato-meta:${evento.id}:${allegato.id}`,
          ),
        ) as { nomeFile: string; formato: string }
        const contenuto = await this.#cifratura.decifraLocaleAESBinario(
          allegato.contenutoCifrato,
          `allegato:${evento.id}:${allegato.id}`,
        )
        return { id: allegato.id, ...metadati, dimensione: contenuto.byteLength, contenuto }
      }),
    )
    return { id: evento.id, dataCreazione: evento.dataCreazione, ...dati, allegati }
  }
}
