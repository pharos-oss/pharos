import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it, vi } from 'vitest';
import type { GestorePratiche } from '../../services/GestorePratiche';
import type { KpiDashboardCdf, RiepilogoPraticaCdf } from '../../types/pratica';
import DashboardCdfView from '../../views/DashboardCdfView.vue';

// happy-dom non espone WebSocket: si isola il client Supabase reale nei test.
vi.mock('../../../../core/supabase/client', () => ({
  getSupabaseClient: vi.fn(),
  supabase: null,
}));


vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

function creaPraticaRiepilogoMock(
  overrides: Partial<RiepilogoPraticaCdf> = {},
): RiepilogoPraticaCdf {
  return {
    id: 'p-1',
    codicePratica: '#SGN-2026-0042',
    tipologia: 'Molestia morale',
    dataRicezione: '2026-11-05T10:00:00Z',
    statoCorrente: 'IN_LAVORAZIONE',
    keyVersionId: 'v1',
    numeroEventiAllegati: 2,
    ...overrides,
  };
}

async function montaDashboard(
  pratiche: RiepilogoPraticaCdf[],
  kpiParziali: Partial<KpiDashboardCdf> = {},
) {
  const kpi: KpiDashboardCdf = {
    nuoveDaPrendereInCarico: 0,
    inLavorazione: 0,
    inAttesaIntegrazioni: 0,
    chiuseAnnoCorrente: 0,
    ...kpiParziali,
  };
  const gestoreMock = {
    ottieniElencoSegnalazioni: vi.fn().mockResolvedValue({ pratiche, kpi }),
  } as unknown as GestorePratiche;

  const wrapper = mount(DashboardCdfView, {
    props: { gestorePratiche: gestoreMock },
    global: { plugins: [PrimeVue] },
  });
  await flushPromises();
  return wrapper;
}

describe('DashboardCdfView (MU_07 / RF_GCDF_01)', () => {
  it('TC-UNIT-604.01 — mostra lo stato vuoto esplicito quando non esistono pratiche', async () => {
    const wrapper = await montaDashboard([]);

    expect(wrapper.find('[data-testid="empty-state-pratiche"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Nessuna segnalazione ricevuta');
  });

  it('TC-UNIT-604.02 — informa esplicitamente quando ci sono pratiche ma nessuna nuova segnalazione in stato Inviata', async () => {
    const wrapper = await montaDashboard([creaPraticaRiepilogoMock()], { inLavorazione: 1 });

    expect(wrapper.find('[data-testid="banner-nessuna-nuova"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Nessuna nuova segnalazione da prendere in carico');
  });

  it('TC-UNIT-604.03 — evidenzia le nuove pratiche in stato Inviata rispetto a quelle già in lavorazione senza esporre contenuti riservati', async () => {
    const wrapper = await montaDashboard(
      [
        creaPraticaRiepilogoMock({
          id: 'p-new',
          codicePratica: '#SGN-2026-0048',
          tipologia: 'Molestia sessuale',
          dataRicezione: '2026-11-16T10:00:00Z',
          statoCorrente: 'INVIATA',
          numeroEventiAllegati: 3,
        }),
        creaPraticaRiepilogoMock({
          id: 'p-work',
          numeroEventiAllegati: 1,
        }),
      ],
      { nuoveDaPrendereInCarico: 1, inLavorazione: 1 },
    );

    expect(wrapper.find('[data-testid="kpi-nuove-pratiche"]').text()).toContain('1');
    expect(wrapper.text()).toContain('Inviata');
    expect(wrapper.find('[data-testid="azione-pratica-#SGN-2026-0048"]').text()).toContain(
      'Prendi in carico',
    );
    expect(wrapper.find('[data-testid="azione-pratica-#SGN-2026-0042"]').text()).toContain(
      'Apri pratica',
    );
  });
});
