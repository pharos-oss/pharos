import type { StatoPraticaCodice } from '../types/pratica';
import { ottieniStatoPratica } from './StatoPraticaState';

/**
 * Stati che il CDF può scegliere con l'azione «Aggiorna stato» (STD_01). La chiusura (con esito)
 * e l'archiviazione (rinuncia o scadenza) hanno requisiti propri.
 */
export const STATI_SELEZIONABILI = ['IN_LAVORAZIONE', 'IN_ATTESA_INTEGRAZIONI'] as const;
export type StatoSelezionabile = (typeof STATI_SELEZIONABILI)[number];

export const MAX_CARATTERI_NOTA = 2000;

/** Stati in cui la pratica è in lavorazione e quindi accetta nuove note. */
const STATI_CON_NOTE: readonly StatoPraticaCodice[] = [
  'PRESA_IN_CARICO',
  'IN_LAVORAZIONE',
  'IN_ATTESA_INTEGRAZIONI',
];

export function isStatoSelezionabile(stato: string): stato is StatoSelezionabile {
  return (STATI_SELEZIONABILI as readonly string[]).includes(stato);
}

/**
 * Stati successivi scelti dal CDF, derivati dallo statechart. Da «In attesa integrazioni» si esce
 * solo quando l'utente invia le integrazioni: nessuna scelta manuale.
 */
export function statiSuccessiviSelezionabili(stato: StatoPraticaCodice): StatoSelezionabile[] {
  if (stato === 'IN_ATTESA_INTEGRAZIONI') {
    return [];
  }
  return ottieniStatoPratica(stato).transizioniAmmesse.filter(isStatoSelezionabile);
}

export function puoAggiungereNota(stato: StatoPraticaCodice): boolean {
  return STATI_CON_NOTE.includes(stato);
}

export function isPraticaModificabile(stato: StatoPraticaCodice): boolean {
  return puoAggiungereNota(stato);
}

export type EsitoValidazioneNota = 'OK' | 'VUOTA' | 'TROPPO_LUNGA';

export function validaTestoNota(testo: string): EsitoValidazioneNota {
  const pulito = testo.trim();
  if (pulito.length === 0) return 'VUOTA';
  return pulito.length > MAX_CARATTERI_NOTA ? 'TROPPO_LUNGA' : 'OK';
}
