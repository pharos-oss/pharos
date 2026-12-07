import type { BozzaInChiaro, RisultatoValidazioneBozza } from '../types/bozza';

export function isBozzaVuota(bozza: BozzaInChiaro): boolean {
  const campiTestuali = [bozza.tipologia.trim(), bozza.descrizione.trim()];
  const testoAssente = campiTestuali.every((valore) => valore.length === 0);
  return testoAssente && bozza.eventiDiarioIds.length === 0;
}

export function validaBozza(bozza: BozzaInChiaro): RisultatoValidazioneBozza {
  if (isBozzaVuota(bozza)) {
    return {
      valido: false,
      errore:
        'Impossibile salvare una bozza vuota: inserisci almeno tipologia, descrizione o un evento dal diario.',
    };
  }

  return { valido: true };
}

export function filtraEventiRimossi(
  allegatiIds: string[],
  esistentiIds: string[]
): { validi: string[]; rimossi: string[] } {
  const setEsistenti = new Set(esistentiIds);
  const validi = allegatiIds.filter((id) => setEsistenti.has(id));
  const rimossi = allegatiIds.filter((id) => !setEsistenti.has(id));

  return { validi, rimossi };
}