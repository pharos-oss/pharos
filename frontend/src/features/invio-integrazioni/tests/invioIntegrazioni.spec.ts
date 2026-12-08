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
} from '../services/gestoreIntegrazioni';
import type { RichiestaIntegrazioneCdf } from '../types/integrazione';
import InvioIntegrazioniForm from '../components/InvioIntegrazioniForm.vue';

function creaFile(nome: string, tipo: string, dimensione = 1024): File {
  const file = new File(['x'], nome, { type: tipo });
  Object.defineProperty(file, 'size', { value: dimensione });
  return file;
}

function creaMockCifratore(): CifratoreIntegrazioni {
  return {
    cifraIntegrazione: vi.fn(async () => ({
      payload_cifrato: 'ZW5jcnlwdGVkX2ludGVncmF6aW9uZQ==',
      iv: 'AAAAAAAAAAAAAAAA',
      versione_algoritmo: 'AES-256-GCM-v1',
      allegati_cifrati: [],
    })),
  };
}

const richiestaBase: RichiestaIntegrazioneCdf = {
  idPratica: 'pratica-1',
  codicePratica: 'PH-2026-001',
  statoCorrente: 'IN_ATTESA_DI_INTEGRAZIONI',
  messaggioCdf: 'Si prega di allegare le email ricevute a novembre.',
  dataRichiesta: '2026-12-08T10:00:00Z',
};

describe('domain/integrazioneValidator (RF_GU_08)', () => {
  it('rifiuta un allegato con formato MIME non consentito', () => {
    const exe = creaFile('malware.exe', 'application/x-msdownload');
    const esito = validaAllegato(exe);
    expect(esito.valido).toBe(false);
    expect(esito.errore).toContain('Formato non supportato');
  });

  it('rifiuta un allegato che supera 50 MB', () => {
    const grande = creaFile('video.mp4', 'video/mp4', DIMENSIONE_MAX_ALLEGATO_BYTES + 1);
    const esito = validaAllegato(grande);
    expect(esito.valido).toBe(false);
    expect(esito.errore).toContain('50 MB');
  });

  it('rifiuta l’invio se la pratica non è più in attesa di integrazioni', () => {
    const esito = validaIntegrazione('IN_LAVORAZIONE', {
      notaEsplicativa: 'Nota valida',
      eventiDiarioIds: [],
      nuoviAllegati: [],
    });
    expect(esito.valido).toBe(false);
    expect(esito.errore).toContain('non è più in attesa');
  });

  it('accetta una integrazione valida su pratica in attesa', () => {
    const pdf = creaFile('email.pdf', 'application/pdf', 2048);
    const esito = validaIntegrazione('IN_ATTESA_DI_INTEGRAZIONI', {
      notaEsplicativa: 'Allego la corrispondenza richiesta.',
      eventiDiarioIds: ['ev-1'],
      nuoviAllegati: [pdf],
    });
    expect(esito.valido).toBe(true);
  });
});

describe('services/GestoreIntegrazioni (RF_GU_08, SC_U_03)', () => {
  it('cifra e invia le integrazioni riportando la pratica in IN_LAVORAZIONE', async () => {
    const invokeMock = vi.fn(async () => ({
      data: {
        idPratica: 'pratica-1',
        statoCorrente: 'IN_LAVORAZIONE',
        dataInvio: '2026-12-08T12:00:00Z',
        notificaCdfInviata: true,
      },
      error: null,
    }));
    const supabaseMock = { functions: { invoke: invokeMock } } as unknown as SupabaseClient;

    const gestore = new GestoreIntegrazioni(supabaseMock, creaMockCifratore());
    const res = await gestore.inviaIntegrazione({
      idPratica: 'pratica-1',
      statoCorrente: 'IN_ATTESA_DI_INTEGRAZIONI',
      contenuto: {
        notaEsplicativa: 'Chiarimento richiesto',
        eventiDiarioIds: ['ev-1'],
        nuoviAllegati: [],
      },
    });

    expect(res.statoCorrente).toBe('IN_LAVORAZIONE');
    expect(res.notificaCdfInviata).toBe(true);
    expect(invokeMock).toHaveBeenCalledWith(
      'invia-integrazione-pratica',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('blocca l’invio senza chiamare Supabase se la pratica non è in attesa', async () => {
    const invokeMock = vi.fn();
    const supabaseMock = { functions: { invoke: invokeMock } } as unknown as SupabaseClient;

    const gestore = new GestoreIntegrazioni(supabaseMock, creaMockCifratore());
    await expect(
      gestore.inviaIntegrazione({
        idPratica: 'pratica-1',
        statoCorrente: 'CHIUSA',
        contenuto: {
          notaEsplicativa: 'Testo',
          eventiDiarioIds: [],
          nuoviAllegati: [],
        },
      })
    ).rejects.toThrow('non è più in attesa');

    expect(invokeMock).not.toHaveBeenCalled();
  });
});

describe('components/InvioIntegrazioniForm.vue (edge case invio fallito)', () => {
  it('mostra errore e mantiene i dati inseriti se l’invio fallisce', async () => {
    const gestoreMock = {
      inviaIntegrazione: vi.fn(async () => {
        throw new Error('Invio delle integrazioni non riuscito.');
      }),
    } as unknown as GestoreIntegrazioni;

    const wrapper = mount(InvioIntegrazioniForm, {
      global: { plugins: [PrimeVue] },
      props: {
        richiesta: richiestaBase,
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