import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it, vi } from 'vitest';
import type { GestoreAvanzamentoIter } from '../../services/gestoreAvanzamentoIter.ts';
import type { GestorePratiche } from '../../services/GestorePratiche.ts';
import type { EsitoAggiornamento } from '../../types/avanzamento.ts';
import type { IServizioHSM, PraticaDecifrata } from '../../types/pratica.ts';
import DettaglioPraticaCdfView from '../../views/DettaglioPraticaCdfView.vue';

// happy-dom non espone WebSocket: si isola il client Supabase reale nei test.
vi.mock('../../../../core/supabase/client', () => ({ getSupabaseClient: vi.fn(), supabase: null }));
vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { idPratica: 'p-1' } }),
  useRouter: () => ({ push: vi.fn() }),
}));

const pratica: PraticaDecifrata = {
  auditId: 3,
  id: 'p-1',
  codicePratica: 'PH-2026-0001',
  tipologia: 'Stalking',
  dataRicezione: '2026-11-16T10:00:00Z',
  dataInvio: '2026-11-16T10:00:00Z',
  statoCorrente: 'PRESA_IN_CARICO',
  descrizione: 'Descrizione riservata.',
  eventiAllegati: [],
  allegati: [],
  integrazioni: [],
  cronologiaStati: [{ id: 's-1', stato: 'PRESA_IN_CARICO', dataTransizione: '2026-11-17T09:00:00Z' }],
  noteCdf: [],
  dekCifrataCdf: 'ZGVr',
  keyVersionId: 'v1',
};

const esito: EsitoAggiornamento = {
  risposta: {
    idPratica: 'p-1',
    codicePratica: 'PH-2026-0001',
    statoPrecedente: 'PRESA_IN_CARICO',
    statoCorrente: 'IN_LAVORAZIONE',
    idTransizione: 't-2',
    idNota: 'n-1',
    auditId: 4,
    dataAggiornamento: '2026-12-11T10:00:00Z',
    notificaInviata: true,
  },
  nota: { id: 'n-1', testo: 'Colloquio il 20/11', visibileUtente: true, dataInserimento: '2026-12-11T10:00:00Z' },
};

describe('DettaglioPraticaCdfView con avanzamento iter (RF_GCDF_04)', () => {
  it('TC-UNIT-607.01 — dopo il salvataggio aggiorna badge e note senza riaprire la pratica', async () => {
    const ottieniDettPratica = vi.fn().mockResolvedValue(structuredClone(pratica));
    const aggiorna = vi.fn().mockResolvedValue(esito);
    const wrapper = mount(DettaglioPraticaCdfView, {
      props: {
        gestorePratiche: { ottieniDettPratica } as unknown as GestorePratiche,
        gestoreAvanzamento: { aggiorna } as unknown as GestoreAvanzamentoIter,
        servizioHsm: { isSbloccato: () => true } as unknown as IServizioHSM,
      },
      global: { plugins: [PrimeVue] },
    });
    await flushPromises();

    await wrapper.find('[data-testid="select-stato"]').setValue('IN_LAVORAZIONE');
    await wrapper.find('[data-testid="testo-nota"]').setValue('Colloquio il 20/11');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(wrapper.find('[data-testid="badge-stato-dettaglio"]').text()).toBe('In lavorazione');
    expect(wrapper.find('[data-testid="nota-cdf"]').text()).toContain('Colloquio il 20/11');
    expect(ottieniDettPratica).toHaveBeenCalledTimes(1);
  });

  it('TC-UNIT-607.02 — su un conflitto rilegge lo stato reale mantenendo visibile l’avviso', async () => {
    const archiviata = { ...structuredClone(pratica), statoCorrente: 'ARCHIVIATA' as const };
    const ottieniDettPratica = vi
      .fn()
      .mockResolvedValueOnce(structuredClone(pratica))
      .mockResolvedValueOnce(archiviata);
    const { ErroreAvanzamentoIter } = await import('../../types/avanzamento.ts');
    const aggiorna = vi.fn().mockRejectedValue(
      new ErroreAvanzamentoIter({ codice: 'PRATICA_SOLA_LETTURA', messaggio: 'Pratica archiviata dall’utente.' }),
    );
    const wrapper = mount(DettaglioPraticaCdfView, {
      props: {
        gestorePratiche: { ottieniDettPratica } as unknown as GestorePratiche,
        gestoreAvanzamento: { aggiorna } as unknown as GestoreAvanzamentoIter,
        servizioHsm: { isSbloccato: () => true } as unknown as IServizioHSM,
      },
      global: { plugins: [PrimeVue] },
    });
    await flushPromises();

    await wrapper.find('[data-testid="testo-nota"]').setValue('Nota');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(ottieniDettPratica).toHaveBeenCalledTimes(2);
    expect(wrapper.find('[data-testid="badge-stato-dettaglio"]').text()).toBe('Archiviata');
    expect(wrapper.find('[data-testid="conflitto-avanzamento"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="avanzamento-sola-lettura"]').exists()).toBe(true);
  });
});
