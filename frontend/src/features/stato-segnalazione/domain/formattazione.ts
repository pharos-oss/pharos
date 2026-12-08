const FUSO_ORARIO = 'Europe/Rome'

const formatoData = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: FUSO_ORARIO,
})

const formatoDataLunga = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: FUSO_ORARIO,
})

const formatoOra = new Intl.DateTimeFormat('it-IT', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: FUSO_ORARIO,
})

/** «05/11/2026» (MU_06 — Data invio). */
export function formattaData(iso: string): string {
  return formatoData.format(new Date(iso))
}

/** «12 nov 2026 · 09:45» (MU_06 — Cronologia stati). */
export function formattaDataOra(iso: string): string {
  const data = new Date(iso)
  return `${formatoDataLunga.format(data).replace(/\./g, '')} · ${formatoOra.format(data)}`
}
