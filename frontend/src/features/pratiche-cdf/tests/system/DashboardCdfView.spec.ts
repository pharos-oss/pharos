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
  it('mostra lo stato vuoto esplicito quando non esistono pratiche', async () => {
    const wrapper = await montaDashboard([]);

    expect(wrapper.find('[data-testid="empty-state-pratiche"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Nessuna segnalazione ricevuta');
  });

  it('informa esplicitamente quando ci sono pratiche ma nessuna nuova segnalazione in stato Inviata', async () => {
    const wrapper = await montaDashboard([creaPraticaRiepilogoMock()], { inLavorazione: 1 });

    expect(wrapper.find('[data-testid="banner-nessuna-nuova"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Nessuna nuova segnalazione da prendere in carico');
  });

  it('evidenzia le nuove pratiche in stato Inviata rispetto a quelle già in lavorazione senza esporre contenuti riservati', async () => {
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

  it('riporta nel riepilogo "In lavorazione" anche le pratiche in attesa di integrazioni (MU_07)', async () => {
    const wrapper = await montaDashboard([creaPraticaRiepilogoMock()], {
      inLavorazione: 4,
      inAttesaIntegrazioni: 1,
    });

    const scheda = wrapper.find('[data-testid="kpi-in-lavorazione"]');
    expect(scheda.text()).toContain('5');
    expect(scheda.text()).toContain('di cui 1 in attesa integrazioni');
  });

  it("permette di filtrare l'elenco con la ricerca per tipologia", async () => {
    const wrapper = await montaDashboard([
      creaPraticaRiepilogoMock({ id: 'a', codicePratica: '#SGN-2026-0001', tipologia: 'Stalking' }),
      creaPraticaRiepilogoMock({ id: 'b', codicePratica: '#SGN-2026-0002', tipologia: 'Discriminazione' }),
    ]);

    await wrapper.find('[data-testid="filtro-ricerca-cdf"]').setValue('stalking');

    expect(wrapper.text()).toContain('#SGN-2026-0001');
    expect(wrapper.text()).not.toContain('#SGN-2026-0002');
  });

  it('mostra errore di caricamento e nasconde la tabella se il caricamento fallisce', async () => {
    const gestoreInErrore = {
      ottieniElencoSegnalazioni: vi.fn().mockRejectedValue(new Error('403 MFA_RICHIESTA')),
    } as unknown as GestorePratiche;

    const wrapper = mount(DashboardCdfView, {
      props: { gestorePratiche: gestoreInErrore },
      global: { plugins: [PrimeVue] },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="errore-caricamento-elenco"]').text()).toContain(
      'Impossibile caricare l’elenco delle segnalazioni',
    );
    expect(wrapper.find('[data-testid="empty-state-pratiche"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('#SGN-');
  });
});
