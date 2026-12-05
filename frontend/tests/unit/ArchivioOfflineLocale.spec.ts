import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArchivioOfflineLocale } from '../../src/storage/ArchivioOfflineLocale';
import {
  CodiceErroreInvio,
  TipologiaSegnalazione,
  type EventoDiarioLocale,
} from '../../src/types/segnalazione';

describe('ArchivioOfflineLocale (IndexedDB / Dexie)', () => {
  let archivio: ArchivioOfflineLocale;

  beforeEach(() => {
    archivio = new ArchivioOfflineLocale(
      `pharos-unit-${globalThis.crypto.randomUUID()}`,
    );
  });

  afterEach(async () => {
    await archivio.chiudi();
  });

  it('salva, riprende ed elimina definitivamente una bozza di segnalazione (SC_U_06)', async () => {
    const bozza = await archivio.salvaBozzaLocale({
      tipologia: TipologiaSegnalazione.MOBBING,
      descrizione: 'Bozza iniziale',
      eventiIds: ['11111111-1111-4111-8111-111111111111'],
    });

    const caricata = await archivio.ottieniBozza(bozza.id);
    expect(caricata?.descrizione).toBe('Bozza iniziale');

    await archivio.eliminaBozza(bozza.id);
    expect(await archivio.ottieniBozza(bozza.id)).toBeUndefined();
    expect(await archivio.elencaBozze()).toHaveLength(0);
  });

  it('rileva un evento rimosso dal diario dopo la selezione e un evento già segnalato (TF_INV_13)', async () => {
    const eventoAttivo: EventoDiarioLocale = {
      id: '11111111-1111-4111-8111-111111111111',
      dataOraEvento: '2026-11-01T08:00:00.000Z',
      luogo: 'Biblioteca',
      descrizione: 'Evento 1',
      allegati: [],
      giaSegnalato: false,
      aggiornatoIl: '2026-11-01T08:10:00.000Z',
    };

    const eventoGiaUsato: EventoDiarioLocale = {
      ...eventoAttivo,
      id: '22222222-2222-4222-8222-222222222222',
      giaSegnalato: true,
    };

    await archivio.inserisciEventoDiarioPerTest(eventoAttivo);
    await archivio.inserisciEventoDiarioPerTest(eventoGiaUsato);

    // Edge case: evento rimosso dal diario dopo la selezione
    const esitoRimosso = await archivio.verificaERecuperaEventiSelezionati([
      eventoAttivo.id,
      '99999999-9999-4999-8999-999999999999',
    ]);
    expect(esitoRimosso.ok).toBe(false);
    if (!esitoRimosso.ok) {
      expect(esitoRimosso.error.codice).toBe(
        CodiceErroreInvio.EVENTO_RIMOSSO_DAL_DIARIO,
      );
    }

    // Edge case TF_INV_13: evento già associato a un'altra pratica
    const esitoGiaUsato = await archivio.verificaERecuperaEventiSelezionati([
      eventoGiaUsato.id,
    ]);
    expect(esitoGiaUsato.ok).toBe(false);
    if (!esitoGiaUsato.ok) {
      expect(esitoGiaUsato.error.codice).toBe(
        CodiceErroreInvio.EVENTO_GIA_ASSOCIATO,
      );
    }
  });
});