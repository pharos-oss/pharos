import { costruisciCronologia } from '../domain/statoPraticaUtente'
import {
  ErroreConsultazioneSegnalazione,
  type BozzeLocaliPort,
  type DecifratoreNotePort,
  type DettaglioPraticaDto,
  type DettaglioSegnalazione,
  type EsitoPraticaCifratoDto,
  type EsitoPraticaUtente,
  type NotaCdfCifrataDto,
  type NotaCdfVisibile,
  type TrasportoConsultazionePort,
  type VoceElenco,
} from '../types/statoSegnalazione'

export interface DipendenzeGestoreConsultazione {
  trasporto: TrasportoConsultazionePort
  bozze: BozzeLocaliPort
  decifratore: DecifratoreNotePort
}

/** Il contenuto di una nota è `{ "testo": "…" }`; per robustezza si accetta anche testo semplice. */
export function estraiTestoNota(contenutoDecifrato: string): string {
  try {
    const json: unknown = JSON.parse(contenutoDecifrato)
    if (typeof json === 'object' && json !== null && 'testo' in json) {
      const testo = (json as { testo: unknown }).testo
      if (typeof testo === 'string') {
        return testo
      }
    }
  } catch {
    // Non è JSON: si tratta di testo semplice.
  }
  return contenutoDecifrato
}

/**
 * Control del lato Utente per RF_GU_06: elenco delle segnalazioni (incluse le bozze locali)
 * e dettaglio con cronologia degli stati e note del CDF visibili, decifrate solo sul client.
 */
export class GestoreConsultazioneSegnalazioni {
  private readonly trasporto: TrasportoConsultazionePort
  private readonly bozze: BozzeLocaliPort
  private readonly decifratore: DecifratoreNotePort

  constructor(dipendenze: DipendenzeGestoreConsultazione) {
    this.trasporto = dipendenze.trasporto
    this.bozze = dipendenze.bozze
    this.decifratore = dipendenze.decifratore
  }

  /** Pratiche inviate + bozze locali, dalla voce con data più recente. */
  async ottieniElenco(idUtente: string): Promise<VoceElenco[]> {
    const pratiche = await this.trasporto.ottieniElenco()

    // Le bozze sono solo locali: un errore di lettura non deve nascondere le pratiche inviate.
    const bozze = await this.bozze.elencaBozze(idUtente).catch(() => [])

    const voci: VoceElenco[] = [
      ...pratiche.map(
        (p): VoceElenco => ({
          tipo: 'PRATICA',
          id: p.id,
          codicePratica: p.codicePratica,
          tipologia: p.tipologia,
          stato: p.statoCorrente,
          solaLettura: p.solaLettura,
          data: p.dataInvio,
        })
      ),
      ...bozze.map(
        (b): VoceElenco => ({
          tipo: 'BOZZA',
          id: b.id,
          titolo: b.titolo,
          tipologia: b.tipologia,
          data: b.ultimoSalvataggio,
        })
      ),
    ]

    return voci.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime())
  }

  async ottieniDettaglio(idPratica: string): Promise<DettaglioSegnalazione> {
    const dto = await this.trasporto.ottieniDettaglio(idPratica)
    const note = await Promise.all(dto.noteVisibili.map((n) => this.preparaNota(dto, n)))
    const esitoPratica = dto.esitoPratica ? await this.preparaEsito(dto, dto.esitoPratica) : null

    return {
      id: dto.id,
      codicePratica: dto.codicePratica,
      tipologia: dto.tipologia,
      statoCorrente: dto.statoCorrente,
      solaLettura: dto.solaLettura,
      dataInvio: dto.dataInvio,
      numeroAllegati: dto.numeroAllegati,
      cronologia: costruisciCronologia(dto, note),
      esitoPratica,
    }
  }

  private async preparaEsito(
    dettaglio: DettaglioPraticaDto,
    esito: EsitoPraticaCifratoDto
  ): Promise<EsitoPraticaUtente> {
    const base = {
      id: esito.id,
      esito: esito.esito,
      dataChiusura: esito.dataChiusura,
    }

    if (!esito.notaConclusivaCifrata || !esito.iv) {
      return { ...base, notaConclusiva: null }
    }

    if (!this.decifratore.isSbloccato()) {
      return { ...base, notaConclusiva: null, motivoNotaNonLeggibile: 'DIARIO_BLOCCATO' }
    }
    // Diario sbloccato ma senza la copia della chiave della pratica riservata all'utente
    // (es. pratica non creata dall'app): sbloccare di nuovo non servirebbe, la nota non è leggibile.
    if (!dettaglio.dekCifrataUtente || !dettaglio.ivDekUtente) {
      return { ...base, notaConclusiva: null, motivoNotaNonLeggibile: 'DECIFRATURA_FALLITA' }
    }

    try {
      const contenuto = await this.decifratore.decifraNota({
        payloadCifrato: esito.notaConclusivaCifrata,
        iv: esito.iv,
        dekCifrataUtente: dettaglio.dekCifrataUtente,
        ivDekUtente: dettaglio.ivDekUtente,
      })
      return { ...base, notaConclusiva: estraiTestoNota(contenuto) }
    } catch {
      return { ...base, notaConclusiva: null, motivoNotaNonLeggibile: 'DECIFRATURA_FALLITA' }
    }
  }

  private async preparaNota(
    dettaglio: DettaglioPraticaDto,
    nota: NotaCdfCifrataDto
  ): Promise<NotaCdfVisibile> {
    const base = { id: nota.id, dataInserimento: nota.dataInserimento }

    if (!this.decifratore.isSbloccato()) {
      return { ...base, testo: null, motivoNonLeggibile: 'DIARIO_BLOCCATO' }
    }
    if (!dettaglio.dekCifrataUtente || !dettaglio.ivDekUtente) {
      return { ...base, testo: null, motivoNonLeggibile: 'DECIFRATURA_FALLITA' }
    }

    try {
      const contenuto = await this.decifratore.decifraNota({
        payloadCifrato: nota.payloadCifrato,
        iv: nota.iv,
        dekCifrataUtente: dettaglio.dekCifrataUtente,
        ivDekUtente: dettaglio.ivDekUtente,
      })
      return { ...base, testo: estraiTestoNota(contenuto) }
    } catch {
      return { ...base, testo: null, motivoNonLeggibile: 'DECIFRATURA_FALLITA' }
    }
  }
}

export { ErroreConsultazioneSegnalazione }
