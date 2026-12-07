/**
 * Etichette leggibili dei codici di tipologia salvati in `segnalazione.tipologia` /
 * `pratica.tipologia` (vincolo CHECK della migrazione di invio segnalazione).
 * Un codice sconosciuto viene mostrato così com'è, senza interrompere la dashboard.
 */
const ETICHETTE_TIPOLOGIA: Readonly<Record<string, string>> = {
  MOLESTIE_SESSUALI: 'Molestie sessuali',
  MOLESTIE_MORALI_MOBBING: 'Molestie morali / Mobbing',
  VIOLENZA_DI_GENERE: 'Violenza di genere',
  DISCRIMINAZIONE: 'Discriminazione',
  STALKING: 'Stalking',
  STRAINING: 'Straining',
  ABUSO_DI_POTERE: 'Abuso di potere',
  ALTRO: 'Altro',
};

export function etichettaTipologia(codice: string): string {
  return ETICHETTE_TIPOLOGIA[codice] ?? codice;
}
