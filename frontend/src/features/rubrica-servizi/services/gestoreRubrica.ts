import { SERVIZI_EMERGENZA_INCORPORATI } from '../domain/rubrica'
import type {
  ArchivioRubricaPort,
  EsitoCaricamentoRubrica,
  ServiziRemotiPort,
  ServizioTerritoriale,
} from '../types/rubrica'

export interface DipendenzeGestoreRubrica {
  remoto: ServiziRemotiPort
  archivio: ArchivioRubricaPort
}

/**
 * Control della rubrica dei servizi territoriali (RF_GU_11): scarica l'elenco, lo conserva per
 * l'uso offline e, se la rete o il servizio non rispondono, ripiega sull'ultima copia salvata
 * oppure sui numeri di emergenza incorporati. Non genera segnalazioni né notifiche e non
 * trasmette alcun dato dell'utente.
 */
export class GestoreRubrica {
  private readonly remoto: ServiziRemotiPort
  private readonly archivio: ArchivioRubricaPort

  constructor(dipendenze: DipendenzeGestoreRubrica) {
    this.remoto = dipendenze.remoto
    this.archivio = dipendenze.archivio
  }

  async carica(): Promise<EsitoCaricamentoRubrica> {
    let servizi: ServizioTerritoriale[]
    try {
      servizi = await this.remoto.elenca()
    } catch {
      // Rete assente o servizio non disponibile: si ripiega sulla copia locale.
      return this.daCopiaLocaleOEmergenza()
    }

    // Risposta valida: la copia locale viene allineata, anche quando l'elenco è vuoto, così i
    // servizi disattivati non restano sul dispositivo.
    await this.salvaPerUsoOffline(servizi)
    if (servizi.length === 0) {
      return { servizi: [...SERVIZI_EMERGENZA_INCORPORATI], fonte: 'EMERGENZA' }
    }
    return { servizi, fonte: 'RETE' }
  }

  /** Il salvataggio locale è un di più: un suo errore non deve nascondere l'elenco scaricato. */
  private async salvaPerUsoOffline(servizi: EsitoCaricamentoRubrica['servizi']): Promise<void> {
    await this.archivio.salva(servizi).catch(() => undefined)
  }

  private async daCopiaLocaleOEmergenza(): Promise<EsitoCaricamentoRubrica> {
    const copia = await this.archivio.leggi().catch(() => [])
    if (copia.length > 0) {
      return { servizi: copia, fonte: 'OFFLINE' }
    }
    return { servizi: [...SERVIZI_EMERGENZA_INCORPORATI], fonte: 'EMERGENZA' }
  }
}
