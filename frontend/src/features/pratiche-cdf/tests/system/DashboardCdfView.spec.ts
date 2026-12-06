import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it, vi } from 'vitest';
import type { GestorePratiche } from '../../services/GestorePratiche';
import DashboardCdfView from '../../views/DashboardCdfView.vue';

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

describe('DashboardCdfView (MU_07 / RF_GCDF_01)', () => {
  it('mostra lo stato vuoto esplicito quando non esistono pratiche', async () => {
    const gestoreMock = {
      ottieniElencoSegnalazioni: vi.fn().mockResolvedValue({
        pratiche: [],
        kpi: {
          nuoveDaPrendereInCarico: 0,
          inLavorazione: 0,
          inAttesaIntegrazioni: 0,
          chiuseAnnoCorrente: 0,
        },
      }),
    } as unknown as GestorePratiche;

    const wrapper = mount(DashboardCdfView, {
      props: { gestorePratiche: gestoreMock },
      global: { plugins: [PrimeVue] },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="empty-state-pratiche"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Nessuna segnalazione ricevuta');
  });

  it('informa esplicitamente quando ci sono pratiche ma nessuna nuova segnalazione in stato Inviata', async () => {
    const gestoreMock = {
      ottieniElencoSegnalazioni: vi.fn().mockResolvedValue({
        pratiche: [
          {
            id: 'p-1',
            codicePratica: '#SGN-2026-0042',
            tipologia: 'Molestia morale',
            dataRicezione: '2026-11-05T10:00:00Z',
            statoCorrente: 'IN_LAVORAZIONE',
            keyVersionId: 'v1',
            numeroEventiAllegati: 2,
          },
        ],
        kpi: {
          nuoveDaPrendereInCarico: 0,
          inLavorazione: 1,
          inAttesaIntegrazioni: 0,
          chiuseAnnoCorrente: 0,
        },
      }),
    } as unknown as GestorePratiche;

    const wrapper = mount(DashboardCdfView, {
      props: { gestorePratiche: gestoreMock },
      global: { plugins: [PrimeVue] },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="banner-nessuna-nuova"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Nessuna nuova segnalazione da prendere in carico');
  });

  it('evidenzia le nuove pratiche in stato Inviata rispetto a quelle già in lavorazione senza esporre contenuti riservati', async () => {
    const gestoreMock = {
      ottieniElencoSegnalazioni: vi.fn().mockResolvedValue({
        pratiche: [
          {
            id: 'p-new',
            codicePratica: '#SGN-2026-0048',
            tipologia: 'Molestia sessuale',
            dataRicezione: '2026-11-16T10:00:00Z',
            statoCorrente: 'INVIATA',
            keyVersionId: 'v1',
            numeroEventiAllegati: 3,
          },
          {
            id: 'p-work',
            codicePratica: '#SGN-2026-0042',
            tipologia: 'Molestia morale',
            dataRicezione: '2026-11-05T10:00:00Z',
            statoCorrente: 'IN_LAVORAZIONE',
            keyVersionId: 'v1',
            numeroEventiAllegati: 1,
          },
        ],
        kpi: {
          nuoveDaPrendereInCarico: 1,
          inLavorazione: 1,
          inAttesaIntegrazioni: 0,
          chiuseAnnoCorrente: 0,
        },
      }),
    } as unknown as GestorePratiche;

    const wrapper = mount(DashboardCdfView, {
      props: { gestorePratiche: gestoreMock },
      global: { plugins: [PrimeVue] },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('Nuova · Inviata');
    expect(wrapper.find('[data-testid="azione-pratica-#SGN-2026-0048"]').text()).toContain(
      'Prendi in carico',
    );
    expect(wrapper.find('[data-testid="azione-pratica-#SGN-2026-0042"]').text()).toContain(
      'Apri pratica',
    );
  });
});
