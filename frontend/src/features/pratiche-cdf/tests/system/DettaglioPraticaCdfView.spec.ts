import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it, vi } from 'vitest';
import type { GestorePratiche } from '../../services/GestorePratiche';
import type { IServizioHSM, PraticaDecifrata } from '../../types/pratica';
import DettaglioPraticaCdfView from '../../views/DettaglioPraticaCdfView.vue';

// happy-dom non espone WebSocket: si isola il client Supabase reale nei test.
vi.mock('../../../../core/supabase/client', () => ({
  getSupabaseClient: vi.fn(),
  supabase: null,
}));


vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { idPratica: 'p-1' } }),
  useRouter: () => ({ push: vi.fn() }),
}));

function creaPratica(overrides: Partial<PraticaDecifrata> = {}): PraticaDecifrata {
  return {
    auditId: 7,
    id: 'p-1',
    codicePratica: '#SGN-2026-0048',
    tipologia: 'Molestia morale',
    dataRicezione: '2026-11-16T10:00:00Z',
    dataInvio: '2026-11-16T10:00:00Z',
    statoCorrente: 'INVIATA',
    descrizione: 'Descrizione riservata decifrata.',
    eventiAllegati: [
      {
        id: 'e-1',
        dataEvento: '2026-11-03',
        oraEvento: '10:30',
        titolo: 'Commenti in riunione',
        luogo: 'Laboratorio',
        descrizione: 'Commenti denigratori in riunione.',
        allegati: [
          {
            id: 'a-1',
            eventoDiarioId: 'e-1',
            nomeFile: 'screenshot_chat.png',
            formato: 'image/png',
            dimensioneByte: 2048,
          },
        ],
      },
    ],
    allegati: [
      {
        id: 'a-1',
        eventoDiarioId: 'e-1',
        nomeFile: 'screenshot_chat.png',
        formato: 'image/png',
        dimensioneByte: 2048,
      },
    ],
    cronologiaStati: [],
    ...overrides,
  };
}

async function montaDettaglio(pratica: PraticaDecifrata) {
  const gestore = {
    ottieniDettPratica: vi.fn().mockResolvedValue(pratica),
  } as unknown as GestorePratiche;
  const hsm = { isSbloccato: () => true } as unknown as IServizioHSM;

  const wrapper = mount(DettaglioPraticaCdfView, {
    props: { gestorePratiche: gestore, servizioHsm: hsm },
    global: { plugins: [PrimeVue] },
  });
  await flushPromises();
  return wrapper;
}

describe('DettaglioPraticaCdfView (MU_08 / RF_GCDF_01)', () => {
  it('mostra tipologia, descrizione decifrata, eventi e allegati', async () => {
    const wrapper = await montaDettaglio(creaPratica());

    expect(wrapper.text()).toContain('Segnalazione #SGN-2026-0048');
    expect(wrapper.text()).toContain('Informazioni generali');
    expect(wrapper.text()).toContain('Molestia morale');
    expect(wrapper.text()).toContain('Descrizione riservata decifrata.');
    expect(wrapper.findAll('[data-testid="evento-diario-allegato"]')).toHaveLength(1);
    expect(wrapper.text()).toContain('Commenti in riunione');
    expect(wrapper.text()).toContain('screenshot_chat.png');
  });

  it('indica "In attesa di presa in carico" per le pratiche in stato Inviata', async () => {
    const wrapper = await montaDettaglio(creaPratica());

    expect(wrapper.find('[data-testid="badge-stato-dettaglio"]').text()).toBe(
      'In attesa di presa in carico',
    );
  });

  it('mostra il Triage IA solo se presente nel payload', async () => {
    const senza = await montaDettaglio(creaPratica());
    expect(senza.text()).not.toContain('Triage IA');

    const con = await montaDettaglio(creaPratica({ triageIa: 'Gravità media-alta' }));
    expect(con.text()).toContain('Gravità media-alta');
  });

  it('segnala l\'assenza di eventi e allegati', async () => {
    const wrapper = await montaDettaglio(creaPratica({ eventiAllegati: [], allegati: [] }));

    expect(wrapper.text()).toContain('Nessun evento del diario allegato');
    expect(wrapper.text()).toContain('Nessun allegato multimediale presente');
  });
});
