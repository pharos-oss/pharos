import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it, vi } from 'vitest';
import type { GestorePratiche } from '../../services/GestorePratiche.ts';
import { ErroreCrittografiaHsm } from '../../services/ServizioHSMKeystoreLocale.ts';
import type { IServizioHSM, KeystoreCifratoCdfDto, PraticaDecifrata } from '../../types/pratica.ts';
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

describe('DettaglioPraticaCdfView: sblocco del keystore (RF_GCDF_01)', () => {
  const KEYSTORE: KeystoreCifratoCdfDto = {
    keyVersionId: 'cdf-key-2025-v1',
    chiavePrivataCifrataBase64: 'Y2lmcmF0bw==',
    saltBase64: 'c2FsdA==',
    ivBase64: 'AAAAAAAAAAAAAAAA',
    iterazioniPbkdf2: 600000,
  };
  const FRASE_SBLOCCO = 'x'.repeat(24);
  const NOME_DIALOGO = 'DialogSbloccoKeystoreCdf';

  function montaConKeystoreBloccato(opzioni: { sbloccoFallisce?: boolean } = {}) {
    const ottieniDettPratica = vi.fn().mockRejectedValue(
      new ErroreCrittografiaHsm({
        codice: 'KEYSTORE_NON_SBLOCCATO',
        messaggio: 'Chiave privata HSM/KMS non sbloccata in sessione.',
        keyVersionId: KEYSTORE.keyVersionId,
      }),
    );
    const riprovaDecifratura = vi.fn().mockResolvedValue(creaPratica());
    const gestore = { ottieniDettPratica, riprovaDecifratura } as unknown as GestorePratiche;
    const sbloccaConPassphrase = vi.fn();
    if (opzioni.sbloccoFallisce) {
      sbloccaConPassphrase.mockRejectedValue(new Error('Passphrase errata o keystore corrotto.'));
    } else {
      sbloccaConPassphrase.mockResolvedValue(undefined);
    }
    const hsm = { isSbloccato: () => false, sbloccaConPassphrase } as unknown as IServizioHSM;
    const recuperaKeystoreCdf = vi.fn().mockResolvedValue(KEYSTORE);

    const wrapper = mount(DettaglioPraticaCdfView, {
      props: { gestorePratiche: gestore, servizioHsm: hsm, recuperaKeystoreCdf },
      global: {
        plugins: [PrimeVue],
        stubs: {
          [NOME_DIALOGO]: {
            name: NOME_DIALOGO,
            props: ['visibile', 'errore', 'inCorso'],
            emits: ['update:visibile', 'conferma-sblocco'],
            template: '<div data-testid="dialogo-sblocco-stub" />',
          },
        },
      },
    });
    return { wrapper, ottieniDettPratica, riprovaDecifratura, sbloccaConPassphrase, recuperaKeystoreCdf };
  }

  it('apre il dialogo di sblocco quando la chiave non è attiva in sessione', async () => {
    const { wrapper } = montaConKeystoreBloccato();
    await flushPromises();

    expect(wrapper.findComponent({ name: NOME_DIALOGO }).props('visibile')).toBe(true);
    expect(wrapper.find('[data-testid="errore-dettaglio-pratica"]').text()).toContain(
      'sblocca il keystore',
    );
  });

  it('sblocca con la versione di chiave della pratica e riusa il fascicolo già scaricato', async () => {
    const { wrapper, ottieniDettPratica, riprovaDecifratura, sbloccaConPassphrase, recuperaKeystoreCdf } =
      montaConKeystoreBloccato();
    await flushPromises();

    wrapper.findComponent({ name: NOME_DIALOGO }).vm.$emit('conferma-sblocco', FRASE_SBLOCCO);
    await flushPromises();

    expect(recuperaKeystoreCdf).toHaveBeenCalledTimes(1);
    expect(recuperaKeystoreCdf).toHaveBeenCalledWith(KEYSTORE.keyVersionId);
    expect(sbloccaConPassphrase).toHaveBeenCalledWith(KEYSTORE, FRASE_SBLOCCO);
    expect(riprovaDecifratura).toHaveBeenCalledTimes(1);
    expect(ottieniDettPratica).toHaveBeenCalledTimes(1);
    expect(wrapper.findComponent({ name: NOME_DIALOGO }).props('visibile')).toBe(false);
    expect(wrapper.text()).toContain('Descrizione riservata decifrata.');
  });

  it('mostra errore nel dialogo e non decifra se lo sblocco fallisce', async () => {
    const { wrapper, riprovaDecifratura } = montaConKeystoreBloccato({ sbloccoFallisce: true });
    await flushPromises();

    wrapper.findComponent({ name: NOME_DIALOGO }).vm.$emit('conferma-sblocco', FRASE_SBLOCCO);
    await flushPromises();

    const dialogo = wrapper.findComponent({ name: NOME_DIALOGO });
    expect(dialogo.props('errore')).toBe('Passphrase errata o keystore corrotto.');
    expect(dialogo.props('visibile')).toBe(true);
    expect(riprovaDecifratura).not.toHaveBeenCalled();
  });
});
