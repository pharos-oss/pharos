import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it, vi } from 'vitest';
import type { GestorePratiche } from '../../services/GestorePratiche.ts';
import {
  type IServizioHSM,
  type PraticaDecifrata,
} from '../../types/pratica.ts';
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
    integrazioni: [],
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
  it('TC-UNIT-605.01 — mostra tipologia, descrizione decifrata, eventi e allegati', async () => {
    const wrapper = await montaDettaglio(creaPratica());

    expect(wrapper.text()).toContain('Segnalazione #SGN-2026-0048');
    expect(wrapper.text()).toContain('Informazioni generali');
    expect(wrapper.text()).toContain('Molestia morale');
    expect(wrapper.text()).toContain('Descrizione riservata decifrata.');
    expect(wrapper.findAll('[data-testid="evento-diario-allegato"]')).toHaveLength(1);
    expect(wrapper.text()).toContain('Commenti in riunione');
    expect(wrapper.text()).toContain('screenshot_chat.png');
  });

  it('TC-UNIT-605.02 — indica "In attesa di presa in carico" per le pratiche in stato Inviata', async () => {
    const wrapper = await montaDettaglio(creaPratica());

    expect(wrapper.find('[data-testid="badge-stato-dettaglio"]').text()).toBe(
      'In attesa di presa in carico',
    );
  });

  it('TC-UNIT-605.03 — mostra le integrazioni decifrate nella pratica', async () => {
    const wrapper = await montaDettaglio(
      creaPratica({
        integrazioni: [
          {
            id: 'i-1',
            dataInvio: '2026-12-09T10:00:00Z',
            notaEsplicativa: 'Documento aggiuntivo richiesto.',
            eventiDiario: [],
            allegati: [
              {
                id: 'a-2',
                eventoDiarioId: null,
                nomeFile: 'documento.pdf',
                formato: 'application/pdf',
                dimensioneByte: 1200,
              },
            ],
          },
        ],
      }),
    );

    expect(wrapper.get('[data-testid="integrazione-ricevuta"]').text()).toContain(
      'Documento aggiuntivo richiesto.',
    );
    expect(wrapper.text()).toContain('documento.pdf');
  });
});
