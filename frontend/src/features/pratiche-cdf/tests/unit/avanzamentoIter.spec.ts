import { describe, expect, it } from 'vitest';
import {
  MAX_CARATTERI_NOTA,
  isPraticaModificabile,
  puoAggiungereNota,
  statiSuccessiviSelezionabili,
  validaTestoNota,
} from '../../domain/avanzamentoIter';

describe('dominio avanzamento iter (RF_GCDF_04 / STD_01)', () => {
  it('TC-UNIT-204.01 — propone solo gli stati successivi che il CDF può scegliere', () => {
    expect(statiSuccessiviSelezionabili('PRESA_IN_CARICO')).toEqual(['IN_LAVORAZIONE', 'IN_ATTESA_INTEGRAZIONI']);
    expect(statiSuccessiviSelezionabili('IN_LAVORAZIONE')).toEqual(['IN_ATTESA_INTEGRAZIONI']);
  });

  it('TC-UNIT-204.02 — da «In attesa integrazioni» e dagli stati terminali non c’è scelta manuale', () => {
    for (const stato of ['IN_ATTESA_INTEGRAZIONI', 'INVIATA', 'CHIUSA', 'ARCHIVIATA'] as const) {
      expect(statiSuccessiviSelezionabili(stato)).toEqual([]);
    }
  });

  it('TC-UNIT-204.03 — le note e le modifiche sono ammesse solo sulle pratiche in lavorazione', () => {
    expect(puoAggiungereNota('IN_ATTESA_INTEGRAZIONI')).toBe(true);
    expect(isPraticaModificabile('PRESA_IN_CARICO')).toBe(true);
    for (const stato of ['INVIATA', 'CHIUSA', 'ARCHIVIATA'] as const) {
      expect(isPraticaModificabile(stato)).toBe(false);
    }
  });

  it('TC-UNIT-204.04 — valida il testo della nota: vuoto, valido e oltre il limite', () => {
    expect(validaTestoNota('   ')).toBe('VUOTA');
    expect(validaTestoNota('Colloquio il 20/11 alle 10:00')).toBe('OK');
    expect(validaTestoNota('a'.repeat(MAX_CARATTERI_NOTA))).toBe('OK');
    expect(validaTestoNota('a'.repeat(MAX_CARATTERI_NOTA + 1))).toBe('TROPPO_LUNGA');
  });
});
