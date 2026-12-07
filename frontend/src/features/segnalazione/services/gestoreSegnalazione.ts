import {
  GestoreStatoSegnalazione,
  validaAllegatoSegnalazione,
  validaModuloSegnalazione,
} from '../domain/gestoreStatoSegnalazione'
import {
  ErroreValidazioneSegnalazioneError,
  EventiDiarioRimossiError,
  InvioSegnalazioneFallitoError,
  type ArchivioBozzePort,
  type BozzaLocaleSalvata,
  type CifratoreE2EEPort,
  type ComponenteAccademica,
  type DatiModuloSegnalazione,
  type EsitoInvioSegnalazione,
  type EventoDiarioSelezionabile,
  type LettoreDiarioPort,
  type MetadatoStatisticoInvio,
  type ParametriInvioSegnalazione,
  type RichiestaInvioRemoto,
  type RiepilogoSegnalazione,
  type TipologiaSegnalazione,
  type TrasportoInvioSegnalazionePort,
} from '../types/segnalazione'

export const INFORMATIVA_PRIVACY_INVIO =
  'I tuoi dati anagrafici restano logicamente separati dal contenuto della segnalazione. Prima della trasmissione il testo e gli allegati vengono cifrati End-to-End sul tuo dispositivo: solo tu e il Consigliere di Fiducia potrete leggerli.'

export interface DipendenzeGestoreSegnalazione {
  cifratore: CifratoreE2EEPort
  lettoreDiario: LettoreDiarioPort
  archivioBozze: ArchivioBozzePort
  trasporto: TrasportoInvioSegnalazionePort
}

interface ContenutoSegnalazioneE2EEInChiaro {
  tipologia: TipologiaSegnalazione
  titolo?: string
  descrizione: string
  eventiDiario: Array<{
    id: string
    dataEvento: string
    oraEvento: string
    titolo?: string
    luogo: string
    descrizione: string
    allegati: EventoDiarioSelezionabile['allegati']
  }>
  allegatiAggiuntivi: Array<{
    id: string
    nomeFile: string
    mimeType: string
    dimensioneBytes: number
  }>
  compostaIl: string
}

/**
 * Servizio applicativo client-side per la composizione, validazione, cifratura E2E
 * e invio formale di una segnalazione al Consigliere di Fiducia (RF_GU_05 / UC_03 / F3).
 */
export class GestoreSegnalazione {
  private readonly dipendenze: DipendenzeGestoreSegnalazione

  constructor(dipendenze: DipendenzeGestoreSegnalazione) {
    this.dipendenze = dipendenze
  }

  /**
   * Valida il modulo, verifica che tutti gli eventi del diario selezionati esistano ancora
   * e costruisce il riepilogo + informativa privacy da mostrare prima della conferma finale.
   */
  async preparaRiepilogo(parametri: {
    idUtente: string
    modulo: DatiModuloSegnalazione
  }): Promise<RiepilogoSegnalazione> {
    this.validaPrimaDiProcedere(parametri.modulo)
    const eventiVerificati = await this.verificaEventiDiarioPresenti(parametri)

    const allegatiDaEventi = eventiVerificati.reduce(
      (totale, evento) => totale + evento.allegati.length,
      0
    )
    const descrizionePulita = parametri.modulo.descrizione.trim()
    const anteprimaDescrizione =
      descrizionePulita.length > 220
        ? `${descrizionePulita.slice(0, 220)}…`
        : descrizionePulita

    return {
      tipologia: parametri.modulo.tipologia as TipologiaSegnalazione,
      componenteAccademica: parametri.modulo.componenteAccademica as ComponenteAccademica,
      titolo: parametri.modulo.titolo?.trim() || undefined,
      anteprimaDescrizione,
      numeroEventiDiario: eventiVerificati.length,
      numeroAllegatiTotali: allegatiDaEventi + parametri.modulo.allegatiAggiuntivi.length,
      eventiInclusi: eventiVerificati.map((e) => ({
        id: e.id,
        dataEvento: e.dataEvento,
        oraEvento: e.oraEvento,
        titolo: e.titolo,
      })),
      informativaPrivacy: INFORMATIVA_PRIVACY_INVIO,
    }
  }

  /**
   * Salva la segnalazione corrente in bozza locale cifrata senza inviare alcuna notifica (SC_U_06).
   */
  async salvaBozza(parametri: {
    idUtente: string
    modulo: DatiModuloSegnalazione
  }): Promise<BozzaLocaleSalvata> {
    const stato = new GestoreStatoSegnalazione({ statoIniziale: 'BOZZA' })
    stato.salvaBozza()
    return this.dipendenze.archivioBozze.salvaBozzaLocale(parametri)
  }

  /**
   * Esegue l'invio formale della segnalazione (RF_GU_05 / UC_03 passi 6-8):
   * 1. Valida allegati (<= 50 MiB, formati consentiti) e campi obbligatori;
   * 2. Verifica che nessun evento selezionato sia stato rimosso dal diario;
   * 3. Cifra localmente in E2EE il contenuto sensibile (AES-256-GCM + RSA-OAEP SHA-256);
   * 4. Invia separatamente payload cifrato e metadati statistici non identificativi;
   * 5. Elimina la bozza associata in caso di successo oppure salva/mantiene la bozza locale su errore.
   */
  async inviaSegnalazione(
    parametri: ParametriInvioSegnalazione
  ): Promise<EsitoInvioSegnalazione> {
    this.validaPrimaDiProcedere(parametri.modulo)
    const eventiVerificati = await this.verificaEventiDiarioPresenti({
      idUtente: parametri.idUtente,
      modulo: parametri.modulo,
    })

    const gestoreStato = new GestoreStatoSegnalazione({ statoIniziale: 'BOZZA' })
    gestoreStato.inviaSegnalazione()

    const richiestaRemota = await this.preparaRichiestaRemota({
      parametri,
      eventiVerificati,
    })

    const risposta = await this.trasmettiConFallbackBozza({
      idUtente: parametri.idUtente,
      modulo: parametri.modulo,
      richiestaRemota,
    })

    const bozzaEliminata = await this.eliminaBozzaSePresente({
      idUtente: parametri.idUtente,
      idBozza: parametri.modulo.idBozza,
    })

    return {
      ...risposta,
      bozzaEliminata,
    }
  }

  private validaPrimaDiProcedere(modulo: DatiModuloSegnalazione): void {
    for (const allegato of modulo.allegatiAggiuntivi) {
      validaAllegatoSegnalazione(allegato)
    }

    const esito = validaModuloSegnalazione(modulo)
    if (!esito.valido) {
      throw new ErroreValidazioneSegnalazioneError({
        messaggio: 'Compilare tutti i campi obbligatori prima di procedere.',
        erroriCampi: esito.erroriCampi,
      })
    }
  }

  private async verificaEventiDiarioPresenti(parametri: {
    idUtente: string
    modulo: DatiModuloSegnalazione
  }): Promise<EventoDiarioSelezionabile[]> {
    const idsRichiesti = parametri.modulo.eventiSelezionatiIds
    if (idsRichiesti.length === 0) {
      return []
    }

    const trovati = await this.dipendenze.lettoreDiario.ottieniEventiPerIds({
      idUtente: parametri.idUtente,
      eventiIds: idsRichiesti,
    })
    const idsTrovati = new Set(trovati.map((e) => e.id))
    const mancanti = idsRichiesti.filter((id) => !idsTrovati.has(id))

    if (mancanti.length > 0) {
      const residui = idsRichiesti.filter((id) => idsTrovati.has(id))
      throw new EventiDiarioRimossiError({
        eventiRimossiIds: mancanti,
        eventiResiduiIds: residui,
      })
    }

    return trovati
  }

  private async preparaRichiestaRemota(input: {
    parametri: ParametriInvioSegnalazione
    eventiVerificati: EventoDiarioSelezionabile[]
  }): Promise<RichiestaInvioRemoto> {
    const { parametri, eventiVerificati } = input
    const now = new Date()

    const contenutoInChiaro: ContenutoSegnalazioneE2EEInChiaro = {
      tipologia: parametri.modulo.tipologia as TipologiaSegnalazione,
      titolo: parametri.modulo.titolo?.trim() || undefined,
      descrizione: parametri.modulo.descrizione.trim(),
      eventiDiario: eventiVerificati.map((e) => ({
        id: e.id,
        dataEvento: e.dataEvento,
        oraEvento: e.oraEvento,
        titolo: e.titolo,
        luogo: e.luogo,
        descrizione: e.descrizione,
        allegati: e.allegati,
      })),
      allegatiAggiuntivi: parametri.modulo.allegatiAggiuntivi.map((a) => ({
        id: a.id,
        nomeFile: a.nomeFile,
        mimeType: a.mimeType,
        dimensioneBytes: a.dimensioneBytes,
      })),
      compostaIl: now.toISOString(),
    }

    const payloadCifrato = await this.dipendenze.cifratore.cifraE2EE({
      dati: JSON.stringify(contenutoInChiaro),
      chiavePubblicaCDF: parametri.chiavePubblicaCDF,
      keyVersionId: parametri.keyVersionId,
      includiCopiaUtente: parametri.includiCopiaUtente ?? true,
    })

    const metadatoStatistico: MetadatoStatisticoInvio = {
      tipologia: parametri.modulo.tipologia as TipologiaSegnalazione,
      componenteAccademica: parametri.modulo.componenteAccademica as ComponenteAccademica,
      anno: now.getUTCFullYear(),
      mese: now.getUTCMonth() + 1,
    }

    const allegatiEventi = eventiVerificati.reduce((acc, e) => acc + e.allegati.length, 0)

    return {
      idBozza: parametri.modulo.idBozza,
      payloadCifrato,
      metadatoStatistico,
      eventiDiarioIds: eventiVerificati.map((e) => e.id),
      numeroAllegati: allegatiEventi + parametri.modulo.allegatiAggiuntivi.length,
    }
  }

  private async trasmettiConFallbackBozza(input: {
    idUtente: string
    modulo: DatiModuloSegnalazione
    richiestaRemota: RichiestaInvioRemoto
  }): Promise<Omit<EsitoInvioSegnalazione, 'bozzaEliminata'>> {
    try {
      return await this.dipendenze.trasporto.invia(input.richiestaRemota)
    } catch (erroreInvio) {
      let bozzaSalvata = false
      let idBozza = input.modulo.idBozza

      try {
        const salvata = await this.dipendenze.archivioBozze.salvaBozzaLocale({
          idUtente: input.idUtente,
          modulo: input.modulo,
        })
        bozzaSalvata = true
        idBozza = salvata.idBozza
      } catch {
        bozzaSalvata = false
      }

      throw new InvioSegnalazioneFallitoError({
        messaggio: bozzaSalvata
          ? 'Impossibile inviare la segnalazione al momento. I dati sono stati salvati al sicuro in bozza locale.'
          : 'Impossibile inviare la segnalazione al momento. I dati restano disponibili nel modulo per un nuovo tentativo.',
        bozzaSalvata,
        idBozza,
        cause: erroreInvio,
      })
    }
  }

  private async eliminaBozzaSePresente(input: {
    idUtente: string
    idBozza?: string
  }): Promise<boolean> {
    if (!input.idBozza) {
      return false
    }
    try {
      await this.dipendenze.archivioBozze.eliminaBozzaLocale({
        idUtente: input.idUtente,
        idBozza: input.idBozza,
      })
      return true
    } catch {
      return false
    }
  }
}
