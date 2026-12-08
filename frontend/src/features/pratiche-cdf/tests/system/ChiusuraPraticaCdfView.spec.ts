import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it, vi } from 'vitest';
import type { GestorePratiche } from '../../services/GestorePratiche';
import {
  ErroreChiusuraPratica,
  type IServizioHSM,
  type PraticaDecifrata,
  type RispostaChiusuraPraticaDTO,
} from '../../types/pratica';
import DettaglioPraticaCdfView from '../../views/DettaglioPraticaCdfView.vue';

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
    auditId: 12,
    id: 'p-1',
    codicePratica: '#SGN-2026-0099',
    tipologia: 'Molestia morale',
    dataRicezione: '2026-12-08T10:00:00Z',
    dataInvio: '2026-12-08T10:00:00Z',
    statoCorrente: 'PRESA_IN_CARICO',
    solaLettura: false,
    descrizione: 'Descrizione decifrata della segnalazione.',
    eventiAllegati: [],
    allegati: [],
    integrazioni: [],
    cronologiaStati: [],
    esitoPratica: null,
    ...overrides,
  };
}

async function montaVista(
  pratica: PraticaDecifrata,
  chiudiPratica = vi.fn(),
) {
  const gestore = {
    ottieniDettPratica: vi.fn().mockResolvedValue(pratica),
    chiudiPratica,
  } as unknown as GestorePratiche;
  const hsm = { isSbloccato: () => true } as unknown as IServizioHSM;

  const wrapper = mount(DettaglioPraticaCdfView, {
    props: { gestorePratiche: gestore, servizioHsm: hsm },
    global: {
      plugins: [PrimeVue],
      stubs: {
        // Evita teleport nel body durante i test unitari/system con happy-dom
        teleport: true,
      },
    },
  });
  await flushPromises();
  return { wrapper, gestore, chiudiPratica };
}

describe('DettaglioPraticaCdfView — RF_GCDF_06 Chiusura formale della pratica', () => {
  it('mostra il pulsante "Chiudi pratica" sugli stati attivi post-presa in carico e lo nasconde su INVIATA/CHIUSA/ARCHIVIATA', async () => {
    const aperta = await montaVista(creaPratica({ statoCorrente: 'PRESA_IN_CARICO' }));
    expect(aperta.wrapper.find('[data-testid="btn-chiudi-pratica"]').exists()).toBe(true);

    const inviata = await montaVista(creaPratica({ statoCorrente: 'INVIATA' }));
    expect(inviata.wrapper.find('[data-testid="btn-chiudi-pratica"]').exists()).toBe(false);

    const chiusa = await montaVista(creaPratica({ statoCorrente: 'CHIUSA', solaLettura: true }));
    expect(chiusa.wrapper.find('[data-testid="btn-chiudi-pratica"]').exists()).toBe(false);
    expect(chiusa.wrapper.find('[data-testid="avviso-sola-lettura-cdf"]').exists()).toBe(true);

    const archiviata = await montaVista(
      creaPratica({ statoCorrente: 'ARCHIVIATA', solaLettura: true }),
    );
    expect(archiviata.wrapper.find('[data-testid="btn-chiudi-pratica"]').exists()).toBe(false);
    expect(archiviata.wrapper.find('[data-testid="avviso-sola-lettura-cdf"]').exists()).toBe(true);
  });

  it('valida SC_CDF_03: richiede esito se non selezionato e nota obbligatoria per NON_PROCEDIBILE', async () => {
    const { wrapper, chiudiPratica } = await montaVista(creaPratica());

    await wrapper.find('[data-testid="btn-chiudi-pratica"]').trigger('click');
    await flushPromises();

    // Invio senza selezionare esito
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-testid="errore-validazione-chiusura"]').text()).toContain(
      'Seleziona un esito finale',
    );
    expect(chiudiPratica).not.toHaveBeenCalled();

    // Selezione NON_PROCEDIBILE senza nota conclusiva
    await wrapper.find('[data-testid="radio-esito-NON_PROCEDIBILE"]').setValue(true);
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-testid="errore-validazione-chiusura"]').text()).toContain(
      'obbligatorio inserire una nota conclusiva motivata',
    );
    expect(chiudiPratica).not.toHaveBeenCalled();
  });

  it('chiude la pratica, aggiorna stato a CHIUSA, mostra esito e blocca ulteriori modifiche', async () => {
    const risposta: RispostaChiusuraPraticaDTO = {
      idPratica: 'p-1',
      codicePratica: '#SGN-2026-0099',
      statoPrecedente: 'PRESA_IN_CARICO',
      statoCorrente: 'CHIUSA',
      solaLettura: true,
      idEsito: 'esito-1',
      esitoPratica: 'RISOLTA_PROCEDURA_INFORMALE',
      dataChiusura: '2026-12-09T11:45:00Z',
      idTransizione: 'tr-1',
      auditId: 88,
      notificaInviata: true,
    };

    const { wrapper, chiudiPratica } = await montaVista(
      creaPratica(),
      vi.fn().mockResolvedValue(risposta),
    );

    await wrapper.find('[data-testid="btn-chiudi-pratica"]').trigger('click');
    await flushPromises();

    await wrapper.find('[data-testid="radio-esito-RISOLTA_PROCEDURA_INFORMALE"]').setValue(true);
    await wrapper
      .find('[data-testid="input-nota-conclusiva"]')
      .setValue('Colloquio concluso con accordo informale.');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(chiudiPratica).toHaveBeenCalledWith({
      idPratica: 'p-1',
      esito: 'RISOLTA_PROCEDURA_INFORMALE',
      notaConclusiva: 'Colloquio concluso con accordo informale.',
      statoAttuale: 'PRESA_IN_CARICO',
    });

    expect(wrapper.find('[data-testid="badge-stato-dettaglio"]').text()).toContain('Chiusa');
    expect(wrapper.find('[data-testid="btn-chiudi-pratica"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="avviso-sola-lettura-cdf"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="sezione-esito-pratica"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="esito-pratica-valore"]').text()).toBe(
      'Risolta con procedura informale',
    );
    expect(wrapper.find('[data-testid="esito-pratica-nota"]').text()).toBe(
      'Colloquio concluso con accordo informale.',
    );
  });

  it('gestisce il conflitto 409 (es. pratica archiviata nel frattempo) ricaricando il dettaglio', async () => {
    const chiudiPratica = vi.fn().mockRejectedValue(
      new ErroreChiusuraPratica({
        codice: 'PRATICA_SOLA_LETTURA',
        messaggio: 'Operazione non consentita: la pratica è già chiusa o archiviata (sola lettura).',
        status: 409,
      }),
    );

    const { wrapper, gestore } = await montaVista(creaPratica(), chiudiPratica);
    await wrapper.find('[data-testid="btn-chiudi-pratica"]').trigger('click');
    await flushPromises();

    await wrapper.find('[data-testid="radio-esito-AVVIATA_PROCEDURA_FORMALE"]').setValue(true);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(wrapper.find('[data-testid="conflitto-presa-in-carico"]').text()).toContain(
      'sola lettura',
    );
    expect(gestore.ottieniDettPratica).toHaveBeenCalledTimes(2);
  });
});
