import type { EsitoPraticaCodice } from '../types/pratica';

export interface OpzioneEsitoPratica {
  readonly codice: EsitoPraticaCodice;
  readonly etichetta: string;
  readonly descrizione: string;
}

export const OPZIONI_ESITO_PRATICA: readonly OpzioneEsitoPratica[] = [
  {
    codice: 'RISOLTA_PROCEDURA_INFORMALE',
    etichetta: 'Risolta con procedura informale',
    descrizione: 'Il percorso si è concluso positivamente tramite gestione informale.',
  },
  {
    codice: 'AVVIATA_PROCEDURA_FORMALE',
    etichetta: 'Avviata procedura formale',
    descrizione: 'La segnalazione è stata indirizzata all’iter disciplinare o formale di Ateneo.',
  },
  {
    codice: 'NON_PROCEDIBILE',
    etichetta: 'Non procedibile',
    descrizione: 'La segnalazione non presenta i presupposti per procedere (motivazione obbligatoria).',
  },
];

const MAPPA_ETICHETTE_ESITO: Record<EsitoPraticaCodice, string> = {
  RISOLTA_PROCEDURA_INFORMALE: 'Risolta con procedura informale',
  AVVIATA_PROCEDURA_FORMALE: 'Avviata procedura formale',
  NON_PROCEDIBILE: 'Non procedibile',
};

export function etichettaEsitoPratica(codice: EsitoPraticaCodice | string): string {
  return MAPPA_ETICHETTE_ESITO[codice as EsitoPraticaCodice] ?? codice;
}

export function richiedeNotaConclusivaObbligatoria(esito: EsitoPraticaCodice | null): boolean {
  return esito === 'NON_PROCEDIBILE';
}
