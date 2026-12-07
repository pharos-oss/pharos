import type {
  DettaglioPraticaDto,
  NotaCdfVisibile,
  StatoPraticaCodice,
  TransizioneStatoDto,
  VoceCronologia,
} from '../types/statoSegnalazione'

interface PresentazioneStato {
  etichetta: string
  /** Classi Tailwind del badge: testo scuro su sfondo chiaro per un contrasto AA. */
  classiBadge: string
}

/** Etichette e colori degli stati della pratica come mostrati all'utente (MU_06). */
export const PRESENTAZIONE_STATI: Record<StatoPraticaCodice, PresentazioneStato> = {
  INVIATA: { etichetta: 'Inviata', classiBadge: 'bg-sky-100 text-sky-900' },
  PRESA_IN_CARICO: { etichetta: 'Presa in carico', classiBadge: 'bg-emerald-100 text-emerald-900' },
  IN_LAVORAZIONE: { etichetta: 'In lavorazione', classiBadge: 'bg-amber-100 text-amber-900' },
  IN_ATTESA_INTEGRAZIONI: {
    etichetta: 'In attesa di integrazioni',
    classiBadge: 'bg-violet-100 text-violet-900',
  },
  CHIUSA: { etichetta: 'Chiusa', classiBadge: 'bg-slate-200 text-slate-900' },
  ARCHIVIATA: { etichetta: 'Archiviata', classiBadge: 'bg-slate-200 text-slate-900' },
}

const STATI_TERMINALI: ReadonlySet<StatoPraticaCodice> = new Set(['CHIUSA', 'ARCHIVIATA'])

export function etichettaStato(stato: StatoPraticaCodice): string {
  return PRESENTAZIONE_STATI[stato].etichetta
}

/** Una pratica «Chiusa» o «Archiviata» è consultabile solo in lettura (UC_04, RNF_A_02). */
export function isSolaLettura(stato: StatoPraticaCodice, flagServer: boolean): boolean {
  return flagServer || STATI_TERMINALI.has(stato)
}

function timestamp(iso: string): number {
  return new Date(iso).getTime()
}

/**
 * Associa ogni nota alla transizione più recente avvenuta entro la data della nota,
 * così la nota compare sotto lo stato in cui il CDF l'ha scritta (MU_06).
 * Le note anteriori alla prima transizione vengono agganciate alla prima.
 */
function indiceTransizioneDellaNota(
  transizioni: TransizioneStatoDto[],
  dataNota: string
): number {
  let indice = 0
  transizioni.forEach((t, i) => {
    if (timestamp(t.dataTransizione) <= timestamp(dataNota)) {
      indice = i
    }
  })
  return indice
}

/**
 * Costruisce la cronologia mostrata all'utente: voci dal più recente al più vecchio,
 * con le note visibili agganciate alla rispettiva transizione.
 */
export function costruisciCronologia(
  dettaglio: Pick<DettaglioPraticaDto, 'cronologiaStati'>,
  note: NotaCdfVisibile[]
): VoceCronologia[] {
  const transizioni = [...dettaglio.cronologiaStati].sort(
    (a, b) => timestamp(a.dataTransizione) - timestamp(b.dataTransizione)
  )

  const voci: VoceCronologia[] = transizioni.map((t, i) => ({
    id: t.id,
    stato: t.stato,
    data: t.dataTransizione,
    corrente: i === transizioni.length - 1,
    note: [],
  }))

  if (voci.length === 0) {
    return voci
  }

  const noteOrdinate = [...note].sort(
    (a, b) => timestamp(a.dataInserimento) - timestamp(b.dataInserimento)
  )
  for (const nota of noteOrdinate) {
    voci[indiceTransizioneDellaNota(transizioni, nota.dataInserimento)].note.push(nota)
  }

  return voci.reverse()
}
