import {
  GestoreStatoSegnalazione,
  validaAllegatoSegnalazione,
  validaModuloSegnalazione,
} from '../domain/gestoreStatoSegnalazione'
import {
  AllegatoNonConformeError,
  ErroreValidazioneSegnalazioneError,
  EventiDiarioRimossiError,
  InvioSegnalazioneFallitoError,
  type AllegatoSegnalazioneCifratoMetadata,
  type AllegatoSegnalazioneInput,
  type ArchivioBozzePort,
  type BozzaLocaleSalvata,
  type CaricatoreAllegatiE2EEPort,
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
  type RiferimentoAllegatoCaricato,
  type TipologiaSegnalazione,
  type TrasportoInvioSegnalazionePort,
} from '../types/segnalazione'

export const INFORMATIVA_PRIVACY_INVIO =
  'I tuoi dati anagrafici restano logicamente separati dal contenuto della segnalazione. Prima della trasmissione il testo e gli allegati vengono cifrati End-to-End sul tuo dispositivo: solo tu e il Consigliere di Fiducia potrete leggerli.'

export interface DipendenzeGestoreSegnalazione {
  cifratore: CifratoreE2EEPort
  caricatoreAllegati: CaricatoreAllegatiE2EEPort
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
  allegatiAggiuntivi: AllegatoSegnalazioneCifratoMetadata[]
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
    this.validaPrimaDiProcedere(parametri.modulo, { richiediBinariAllegati: true })
    const eventiVerificati = await this.verificaEventiDiarioPresenti({
      idUtente: parametri.idUtente,
      modulo: parametri.modulo,
    })

    const gestoreStato = new GestoreStatoSegnalazione({ statoIniziale: 'BOZZA' })
    gestoreStato.inviaSegnalazione()

    const risposta = await this.eseguiInvioConFallbackBozza({
      parametri,
      eventiVerificati,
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

  private validaPrimaDiProcedere(
    modulo: DatiModuloSegnalazione,
    opzioni: { richiediBinariAllegati?: boolean } = {}
  ): void {
    for (const allegato of modulo.allegatiAggiuntivi) {
      validaAllegatoSegnalazione(allegato)
      if (opzioni.richiediBinariAllegati && !this.haBinarioValido(allegato)) {
        throw new AllegatoNonConformeError({
          nomeFile: allegato.nomeFile,
          motivo: 'FILE_MANCANTE',
          messaggio: `Contenuto binario mancante per l'allegato "${allegato.nomeFile}". Seleziona nuovamente il file prima dell'invio.`,
        })
      }
    }

    const esito = validaModuloSegnalazione(modulo)
    if (!esito.valido) {
      throw new ErroreValidazioneSegnalazioneError({
        messaggio: 'Compilare tutti i campi obbligatori prima di procedere.',
        erroriCampi: esito.erroriCampi,
      })
    }
  }

  private haBinarioValido(
    allegato: AllegatoSegnalazioneInput
  ): allegato is AllegatoSegnalazioneInput & { file: Blob } {
    return typeof Blob !== 'undefined'
      ? allegato.file instanceof Blob && allegato.file.size > 0
      : Boolean(allegato.file && allegato.file.size > 0)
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

  private async caricaAllegatiAggiuntiviE2EE(
    parametri: ParametriInvioSegnalazione
  ): Promise<AllegatoSegnalazioneCifratoMetadata[]> {
    const caricati: AllegatoSegnalazioneCifratoMetadata[] = []

    for (const allegato of parametri.modulo.allegatiAggiuntivi) {
      if (!this.haBinarioValido(allegato)) {
        throw new AllegatoNonConformeError({
          nomeFile: allegato.nomeFile,
          motivo: 'FILE_MANCANTE',
          messaggio: `Contenuto binario mancante per l'allegato "${allegato.nomeFile}".`,
        })
      }

      const riferimento = await this.dipendenze.caricatoreAllegati.cifraECaricaAllegato({
        idUtente: parametri.idUtente,
        allegato,
        chiavePubblicaCDF: parametri.chiavePubblicaCDF,
        keyVersionId: parametri.keyVersionId,
        includiCopiaUtente: parametri.includiCopiaUtente ?? true,
      })

      caricati.push({
        ...riferimento,
        nomeFile: allegato.nomeFile,
        mimeType: allegato.mimeType,
      })
    }

    return caricati
  }

  private estraiRiferimentiOpachi(
    allegati: AllegatoSegnalazioneCifratoMetadata[]
  ): RiferimentoAllegatoCaricato[] {
    return allegati.map(({ nomeFile: _n, mimeType: _m, ...riferimentoOpaco }) => riferimentoOpaco)
  }

  private async preparaRichiestaRemota(input: {
    parametri: ParametriInvioSegnalazione
    eventiVerificati: EventoDiarioSelezionabile[]
    allegatiCaricati: AllegatoSegnalazioneCifratoMetadata[]
  }): Promise<RichiestaInvioRemoto> {
    const { parametri, eventiVerificati, allegatiCaricati } = input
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
      allegatiAggiuntivi: allegatiCaricati,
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
      numeroAllegati: allegatiEventi + allegatiCaricati.length,
      allegatiRiferimenti: this.estraiRiferimentiOpachi(allegatiCaricati),
    }
  }

  private async eseguiInvioConFallbackBozza(input: {
    parametri: ParametriInvioSegnalazione
    eventiVerificati: EventoDiarioSelezionabile[]
  }): Promise<Omit<EsitoInvioSegnalazione, 'bozzaEliminata'>> {
    try {
      const allegatiCaricati = await this.caricaAllegatiAggiuntiviE2EE(input.parametri)
      const richiestaRemota = await this.preparaRichiestaRemota({
        parametri: input.parametri,
        eventiVerificati: input.eventiVerificati,
        allegatiCaricati,
      })
      return await this.dipendenze.trasporto.invia(richiestaRemota)
    } catch (erroreInvio) {
      let bozzaSalvata = false
      let idBozza = input.parametri.modulo.idBozza

      try {
        const salvata = await this.dipendenze.archivioBozze.salvaBozzaLocale({
          idUtente: input.parametri.idUtente,
          modulo: input.parametri.modulo,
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
