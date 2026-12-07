import type { StatoPraticaCodice } from '../types/pratica';

export type SeveritaBadgeStato = 'info' | 'warn' | 'success' | 'secondary' | 'contrast';

interface ConfigurazioneStato {
  readonly codice: StatoPraticaCodice;
  readonly etichetta: string;
  readonly severitaBadge: SeveritaBadgeStato;
  readonly isNuovaDaPrendereInCarico: boolean;
  readonly isSolaLettura: boolean;
  readonly etichettaAzioneDashboard: string;
  readonly transizioniAmmesse: readonly StatoPraticaCodice[];
}

export class StatoPraticaState {
  public readonly codice: StatoPraticaCodice;
  public readonly etichetta: string;
  public readonly severitaBadge: SeveritaBadgeStato;
  public readonly isNuovaDaPrendereInCarico: boolean;
  public readonly isSolaLettura: boolean;
  public readonly etichettaAzioneDashboard: string;
  public readonly transizioniAmmesse: readonly StatoPraticaCodice[];

  constructor(config: ConfigurazioneStato) {
    this.codice = config.codice;
    this.etichetta = config.etichetta;
    this.severitaBadge = config.severitaBadge;
    this.isNuovaDaPrendereInCarico = config.isNuovaDaPrendereInCarico;
    this.isSolaLettura = config.isSolaLettura;
    this.etichettaAzioneDashboard = config.etichettaAzioneDashboard;
    this.transizioniAmmesse = config.transizioniAmmesse;
  }

  public puoTransitareVerso(destinazione: StatoPraticaCodice): boolean {
    return this.transizioniAmmesse.includes(destinazione);
  }
}

function creaStato(
  codice: StatoPraticaCodice,
  etichetta: string,
  severitaBadge: SeveritaBadgeStato,
  opzioni: Partial<Omit<ConfigurazioneStato, 'codice' | 'etichetta' | 'severitaBadge'>> = {},
): StatoPraticaState {
  return new StatoPraticaState({
    codice,
    etichetta,
    severitaBadge,
    isNuovaDaPrendereInCarico: opzioni.isNuovaDaPrendereInCarico ?? false,
    isSolaLettura: opzioni.isSolaLettura ?? false,
    etichettaAzioneDashboard: opzioni.etichettaAzioneDashboard ?? 'Apri pratica',
    transizioniAmmesse: opzioni.transizioniAmmesse ?? [],
  });
}

const REGISTRO_STATI: Record<StatoPraticaCodice, StatoPraticaState> = {
  INVIATA: creaStato('INVIATA', 'Inviata', 'info', {
    isNuovaDaPrendereInCarico: true,
    etichettaAzioneDashboard: 'Prendi in carico',
    transizioniAmmesse: ['PRESA_IN_CARICO', 'ARCHIVIATA'],
  }),
  PRESA_IN_CARICO: creaStato('PRESA_IN_CARICO', 'Presa in carico', 'success', {
    transizioniAmmesse: ['IN_LAVORAZIONE', 'IN_ATTESA_INTEGRAZIONI', 'CHIUSA', 'ARCHIVIATA'],
  }),
  IN_LAVORAZIONE: creaStato('IN_LAVORAZIONE', 'In lavorazione', 'warn', {
    transizioniAmmesse: ['IN_ATTESA_INTEGRAZIONI', 'CHIUSA', 'ARCHIVIATA'],
  }),
  IN_ATTESA_INTEGRAZIONI: creaStato('IN_ATTESA_INTEGRAZIONI', 'In attesa integrazioni', 'contrast', {
    transizioniAmmesse: ['IN_LAVORAZIONE', 'CHIUSA', 'ARCHIVIATA'],
  }),
  CHIUSA: creaStato('CHIUSA', 'Chiusa', 'secondary', {
    isSolaLettura: true,
    etichettaAzioneDashboard: 'Consulta',
  }),
  ARCHIVIATA: creaStato('ARCHIVIATA', 'Archiviata', 'secondary', {
    isSolaLettura: true,
    etichettaAzioneDashboard: 'Consulta',
  }),
};

export function ottieniStatoPratica(codice: StatoPraticaCodice): StatoPraticaState {
  return REGISTRO_STATI[codice];
}
