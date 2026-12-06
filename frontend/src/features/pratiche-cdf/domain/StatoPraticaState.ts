import type { StatoPraticaCodice } from '../types/pratica';

export type SeveritaBadgeStato = 'info' | 'warn' | 'success' | 'secondary' | 'contrast';

export abstract class StatoPraticaState {
  abstract readonly codice: StatoPraticaCodice;
  abstract readonly etichetta: string;
  abstract readonly severitaBadge: SeveritaBadgeStato;
  abstract readonly isNuovaDaPrendereInCarico: boolean;
  abstract readonly isSolaLettura: boolean;
  abstract readonly etichettaAzioneDashboard: string;

  public get transizioniAmmesse(): readonly StatoPraticaCodice[] {
    return [];
  }

  public puoTransitareVerso(destinazione: StatoPraticaCodice): boolean {
    return this.transizioniAmmesse.includes(destinazione);
  }
}

class StatoInviata extends StatoPraticaState {
  readonly codice = 'INVIATA' as const;
  readonly etichetta = 'Inviata';
  readonly severitaBadge = 'info' as const;
  readonly isNuovaDaPrendereInCarico = true;
  readonly isSolaLettura = false;
  readonly etichettaAzioneDashboard = 'Prendi in carico';

  override get transizioniAmmesse(): readonly StatoPraticaCodice[] {
    return ['PRESA_IN_CARICO', 'ARCHIVIATA'];
  }
}

class StatoPresaInCarico extends StatoPraticaState {
  readonly codice = 'PRESA_IN_CARICO' as const;
  readonly etichetta = 'Presa in carico';
  readonly severitaBadge = 'success' as const;
  readonly isNuovaDaPrendereInCarico = false;
  readonly isSolaLettura = false;
  readonly etichettaAzioneDashboard = 'Apri pratica';

  override get transizioniAmmesse(): readonly StatoPraticaCodice[] {
    return ['IN_LAVORAZIONE', 'IN_ATTESA_INTEGRAZIONI', 'CHIUSA', 'ARCHIVIATA'];
  }
}

class StatoInLavorazione extends StatoPraticaState {
  readonly codice = 'IN_LAVORAZIONE' as const;
  readonly etichetta = 'In lavorazione';
  readonly severitaBadge = 'warn' as const;
  readonly isNuovaDaPrendereInCarico = false;
  readonly isSolaLettura = false;
  readonly etichettaAzioneDashboard = 'Apri pratica';

  override get transizioniAmmesse(): readonly StatoPraticaCodice[] {
    return ['IN_ATTESA_INTEGRAZIONI', 'CHIUSA', 'ARCHIVIATA'];
  }
}

class StatoInAttesaIntegrazioni extends StatoPraticaState {
  readonly codice = 'IN_ATTESA_INTEGRAZIONI' as const;
  readonly etichetta = 'In attesa integrazioni';
  readonly severitaBadge = 'contrast' as const;
  readonly isNuovaDaPrendereInCarico = false;
  readonly isSolaLettura = false;
  readonly etichettaAzioneDashboard = 'Apri pratica';

  override get transizioniAmmesse(): readonly StatoPraticaCodice[] {
    return ['IN_LAVORAZIONE', 'CHIUSA', 'ARCHIVIATA'];
  }
}

class StatoChiusa extends StatoPraticaState {
  readonly codice = 'CHIUSA' as const;
  readonly etichetta = 'Chiusa';
  readonly severitaBadge = 'secondary' as const;
  readonly isNuovaDaPrendereInCarico = false;
  readonly isSolaLettura = true;
  readonly etichettaAzioneDashboard = 'Consulta';
}

class StatoArchiviata extends StatoPraticaState {
  readonly codice = 'ARCHIVIATA' as const;
  readonly etichetta = 'Archiviata';
  readonly severitaBadge = 'secondary' as const;
  readonly isNuovaDaPrendereInCarico = false;
  readonly isSolaLettura = true;
  readonly etichettaAzioneDashboard = 'Consulta';
}

const REGISTRO_STATI: Record<StatoPraticaCodice, StatoPraticaState> = {
  INVIATA: new StatoInviata(),
  PRESA_IN_CARICO: new StatoPresaInCarico(),
  IN_LAVORAZIONE: new StatoInLavorazione(),
  IN_ATTESA_INTEGRAZIONI: new StatoInAttesaIntegrazioni(),
  CHIUSA: new StatoChiusa(),
  ARCHIVIATA: new StatoArchiviata(),
};

export function ottieniStatoPratica(codice: StatoPraticaCodice): StatoPraticaState {
  return REGISTRO_STATI[codice];
}
