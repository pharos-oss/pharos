import type { StatoPraticaCodice } from '../types/pratica';

/**
 * Classi Tailwind dei badge di stato, coerenti con MU_07 / MU_08
 * (contrasto testo/sfondo ≥ 4.5:1 per WCAG 2.1 AA).
 */
const STILI_BADGE: Record<StatoPraticaCodice, string> = {
  INVIATA: 'bg-[#ece8f8] text-[#4f3f94]',
  PRESA_IN_CARICO: 'bg-[#dff3e4] text-[#1f6b3a]',
  IN_LAVORAZIONE: 'bg-[#fdf0d8] text-[#8a5200]',
  IN_ATTESA_INTEGRAZIONI: 'bg-[#fde3e3] text-[#b3261e]',
  CHIUSA: 'bg-slate-200 text-slate-700',
  ARCHIVIATA: 'bg-slate-200 text-slate-700',
};

export function classiBadgeStato(codice: StatoPraticaCodice): string {
  return `inline-block rounded-full px-3 py-1 text-sm font-semibold ${STILI_BADGE[codice]}`;
}
