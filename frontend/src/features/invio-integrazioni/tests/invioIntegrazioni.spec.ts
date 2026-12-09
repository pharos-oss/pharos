import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DIMENSIONE_MAX_ALLEGATO_BYTES,
  validaAllegato,
  validaIntegrazione,
} from '../domain/integrazioneValidator';
import {
  GestoreIntegrazioni,
  type CifratoreIntegrazioni,
  type LettoreDiarioIntegrazioni,
  type CaricatoreAllegatiIntegrazioni,
} from '../services/gestoreIntegrazioni';
import type { RichiestaCifraturaE2EEPort } from '../../segnalazione/types/segnalazione';
import type { RichiestaIntegrazioneCdf } from '../types/integrazione';
import InvioIntegrazioniForm from '../components/InvioIntegrazioniForm.vue';

vi.mock('../../../core/supabase/client', () => ({
  getSupabaseClient: vi.fn(),
  supabase: null,
}));

function creaFile(nome: string, tipo: string, dimensione = 1024): File {
  const file = new File(['x'], nome, { type: tipo });
  Object.defineProperty(file, 'size', { value: dimensione });
  return file;
}

function creaMockCifratore(): CifratoreIntegrazioni {
  return {
    cifraE2EE: vi.fn(async (_richiesta: RichiestaCifraturaE2EEPort) => ({
      payload_cifrato: 'ZW5jcnlwdGVkX2ludGVncmF6aW9uZQ==',
      iv: 'AAAAAAAAAAAAAAAA',
      versione_algoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1' as const,
      dek_cifrata_cdf: 'ZGVr',
      dek_cifrata_utente: null,
      iv_dek_utente: null,
      key_version_id: 'cdf-key-v1',
    })),
  };
}

function creaLettoreDiarioMock(): LettoreDiarioIntegrazioni {
  return {
    ottieniTuttiEventi: vi.fn(async () => []),
    ottieniEventiPerIds: vi.fn(
      async ({ eventiIds }: { idUtente: string; eventiIds: string[] }) =>
        eventiIds.map((id) => ({
          id,
          dataEvento: '2026-12-01',
          oraEvento: '09:30',
          titolo: 'Evento riservato',
          luogo: 'Ufficio',
          descrizione: 'Dettagli riservati',
          allegati: [],
        })),
    ),
    ottieniAllegatiPerEventi: vi.fn(async () => []),
  };
}

function creaCaricatoreAllegatiMock(): CaricatoreAllegatiIntegrazioni {
  return { cifraECaricaAllegato: vi.fn() };
}

const richiestaBase: RichiestaIntegrazioneCdf = {
  idPratica: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  codicePratica: 'PH-2026-001',
  statoCorrente: 'IN_ATTESA_INTEGRAZIONI',
  messaggioCdf: 'Si prega di allegare le email ricevute a novembre.',
  dataRichiesta: '2026-12-08T10:00:00Z',
};

describe('domain/integrazioneValidator (RF_GU_08)', () => {
  it('TC-UNIT-506.01 — rifiuta un allegato con formato MIME non consentito', () => {
    const exe = creaFile('malware.exe', 'application/x-msdownload');
    const esito = validaAllegato(exe);
    expect(esito.valido).toBe(false);
    expect(esito.errore).toContain('Formato non supportato');
  });

  it('TC-UNIT-506.02 — rifiuta un allegato vuoto', () => {
    const vuoto = creaFile('vuoto.pdf', 'application/pdf', 0);
    expect(validaAllegato(vuoto)).toMatchObject({
      valido: false,
      errore: expect.stringContaining('vuoto'),
    });
  });

  it('TC-UNIT-506.03 — rifiuta un allegato che supera 50 MB', () => {
    const grande = creaFile('video.mp4', 'video/mp4', DIMENSIONE_MAX_ALLEGATO_BYTES + 1);
    const esito = validaAllegato(grande);
    expect(esito.valido).toBe(false);
    expect(esito.errore).toContain('50 MB');
  });

  it('TC-UNIT-506.04 — rifiuta l’invio se la pratica non è più in attesa di integrazioni', () => {
    const esito = validaIntegrazione('IN_LAVORAZIONE', {
      notaEsplicativa: 'Nota valida',
      eventiDiario: [],
      nuoviAllegati: [],
    });
    expect(esito.valido).toBe(false);
    expect(esito.errore).toContain('non è più in attesa');
  });

  it('TC-UNIT-506.05 — accetta una integrazione valida su pratica in attesa', () => {
    const pdf = creaFile('email.pdf', 'application/pdf', 2048);
    const esito = validaIntegrazione('IN_ATTESA_INTEGRAZIONI', {
      notaEsplicativa: 'Allego la corrispondenza richiesta.',
      eventiDiario: [],
      nuoviAllegati: [pdf],
    });
    expect(esito.valido).toBe(true);
  });
});

describe('services/GestoreIntegrazioni (RF_GU_08, SC_U_03)', () => {
  it('TC-UNIT-506.06 — cifra e invia le integrazioni riportando la pratica in IN_LAVORAZIONE', async () => {
    let bodyInviato: unknown
    const invokeMock = vi.fn(async (_nome: string, opzioni: { body: unknown }) => {
      bodyInviato = opzioni.body
      return {
      data: {
        idPratica: richiestaBase.idPratica,
        statoCorrente: 'IN_LAVORAZIONE',
        dataInvio: '2026-12-08T12:00:00Z',
        notificaCdfInviata: true,
      },
      error: null,
      }
    });
    const supabaseMock = { functions: { invoke: invokeMock } } as unknown as SupabaseClient;

    const idEvento = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const idAllegatoLocale = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const idAllegatoCaricato = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const lettoreDiario = creaLettoreDiarioMock();
    vi.mocked(lettoreDiario.ottieniEventiPerIds).mockResolvedValueOnce([
      {
        id: idEvento,
        dataEvento: '2026-12-01',
        oraEvento: '09:30',
        titolo: 'Evento riservato',
        luogo: 'Ufficio',
        descrizione: 'Dettagli riservati',
        allegati: [
          {
            id: idAllegatoLocale,
            nomeFile: 'prova-riservata.pdf',
            mimeType: 'application/pdf',
            dimensioneBytes: 17,
          },
        ],
      },
    ]);
    vi.mocked(lettoreDiario.ottieniAllegatiPerEventi).mockResolvedValueOnce([
      {
        eventoId: idEvento,
        allegato: {
          id: idAllegatoLocale,
          nomeFile: 'prova-riservata.pdf',
          mimeType: 'application/pdf',
          dimensioneBytes: 17,
          file: new Blob(['contenuto riservato'], { type: 'application/pdf' }),
        },
      },
    ]);
    const caricatoreAllegati = creaCaricatoreAllegatiMock();
    vi.mocked(caricatoreAllegati.cifraECaricaAllegato).mockResolvedValueOnce({
      id: idAllegatoCaricato,
      bucket: 'allegati-segnalazioni',
      storagePath: `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/${idAllegatoCaricato}.enc`,
      iv: 'AAAAAAAAAAAAAAAA',
      versioneAlgoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
      dekCifrataCdf: 'ZGVr',
      dekCifrataUtente: null,
      ivDekUtente: null,
      keyVersionId: 'cdf-key-v1',
      dimensioneBytes: 17,
    });
    const cifratore = creaMockCifratore();
    const gestore = new GestoreIntegrazioni(
      supabaseMock,
      cifratore,
      lettoreDiario,
      caricatoreAllegati,
    );
    const res = await gestore.inviaIntegrazione({
      idPratica: richiestaBase.idPratica,
      idUtente: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      statoCorrente: 'IN_ATTESA_INTEGRAZIONI',
      chiavePubblicaCDF: {} as CryptoKey,
      keyVersionId: 'cdf-key-v1',
      contenuto: {
        notaEsplicativa: 'Chiarimento richiesto',
        eventiDiario: [
          {
            id: idEvento,
            dataEvento: '2026-12-01',
            oraEvento: '09:30',
            titolo: 'Evento riservato',
            luogo: 'Ufficio',
            descrizione: 'Dettagli riservati',
            allegati: [
              {
                id: idAllegatoLocale,
                nomeFile: 'prova-riservata.pdf',
                mimeType: 'application/pdf',
                dimensioneBytes: 17,
              },
            ],
          },
        ],
        nuoviAllegati: [],
      },
    });

    expect(res.statoCorrente).toBe('IN_LAVORAZIONE');
    expect(res.notificaCdfInviata).toBe(true);
    expect(invokeMock).toHaveBeenCalledWith(
      'segnalazione-integra',
      expect.objectContaining({
        method: 'POST',
        body: expect.not.objectContaining({ notaEsplicativa: expect.anything() }),
      }),
    );
    expect(JSON.stringify(bodyInviato)).not.toContain('Dettagli riservati');
    expect(JSON.stringify(bodyInviato)).not.toContain('Chiarimento richiesto');
    expect(JSON.stringify(bodyInviato)).not.toContain('prova-riservata.pdf');
    // Gli eventi selezionati restano solo nel payload cifrato.
    expect(JSON.stringify(bodyInviato)).not.toContain('eventiDiarioIds');
    expect(caricatoreAllegati.cifraECaricaAllegato).toHaveBeenCalledOnce();
    expect(JSON.stringify(vi.mocked(cifratore.cifraE2EE).mock.calls[0]?.[0].dati)).toContain(
      'Dettagli riservati',
    );
    expect(JSON.stringify(vi.mocked(cifratore.cifraE2EE).mock.calls[0]?.[0].dati)).toContain(
      `${idAllegatoCaricato}.enc`,
    );
  });

  it('TC-UNIT-506.07 — blocca l’invio senza chiamare Supabase se la pratica non è in attesa', async () => {
    const invokeMock = vi.fn();
    const supabaseMock = { functions: { invoke: invokeMock } } as unknown as SupabaseClient;

    const gestore = new GestoreIntegrazioni(
      supabaseMock,
      creaMockCifratore(),
      creaLettoreDiarioMock(),
      creaCaricatoreAllegatiMock(),
    );
    await expect(
      gestore.inviaIntegrazione({
        idPratica: richiestaBase.idPratica,
        idUtente: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        statoCorrente: 'CHIUSA',
        chiavePubblicaCDF: {} as CryptoKey,
        keyVersionId: 'cdf-key-v1',
        contenuto: {
          notaEsplicativa: 'Testo',
          eventiDiario: [],
          nuoviAllegati: [],
        },
      })
    ).rejects.toThrow('non è più in attesa');

    expect(invokeMock).not.toHaveBeenCalled();
  });
});

describe('components/InvioIntegrazioniForm.vue (edge case invio fallito)', () => {
  it('TC-UNIT-506.08 — mostra errore e mantiene i dati inseriti se l’invio fallisce', async () => {
    const gestoreMock = {
      inviaIntegrazione: vi.fn(async () => {
        throw new Error('Invio delle integrazioni non riuscito.');
      }),
    } as unknown as GestoreIntegrazioni;

    const wrapper = mount(InvioIntegrazioniForm, {
      global: { plugins: [PrimeVue] },
      props: {
        richiesta: richiestaBase,
        idUtente: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        chiavePubblicaCDF: {} as CryptoKey,
        keyVersionId: 'cdf-key-v1',
        eventiDiario: [],
        gestoreIntegrazioni: gestoreMock,
      },
    });

    await wrapper.find('#integrazione-nota').setValue('Nota da non perdere');
    await wrapper.find('form').trigger('submit');
    await wrapper.vm.$nextTick();

    expect(wrapper.text()).toContain('Invio delle integrazioni non riuscito.');
    expect((wrapper.find('#integrazione-nota').element as HTMLTextAreaElement).value).toBe(
      'Nota da non perdere'
    );
  });
});