/** Etichette leggibili delle tipologie di segnalazione (allineate a `ETICHETTE_TIPOLOGIA` dell'invio). */
export const ETICHETTE_TIPOLOGIA: Record<string, string> = {
  MOLESTIE_SESSUALI: 'Molestie sessuali',
  MOLESTIE_MORALI_MOBBING: 'Molestie morali / Mobbing',
  VIOLENZA_DI_GENERE: 'Violenza di genere',
  DISCRIMINAZIONE: 'Discriminazione',
  STALKING: 'Stalking',
  STRAINING: 'Straining',
  ABUSO_DI_POTERE: 'Abuso di potere',
  ALTRO: 'Altro',
}

export function etichettaTipologia(codice: string): string {
  return ETICHETTE_TIPOLOGIA[codice] ?? 'Altro'
}
