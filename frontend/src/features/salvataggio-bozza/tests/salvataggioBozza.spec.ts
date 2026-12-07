import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  filtraEventiRimossi,
  isBozzaVuota,
  validaBozza,
} from '../domain/bozzaValidator';
import { GestoreBozze } from '../services/gestoreBozze';
import type { BozzaInChiaro, CryptoBozzaProvider } from '../types/bozza';
import BozzaSegnalazioneForm from '../components/BozzaSegnalazioneForm.vue';

function creaMockCrypto(bozzaDecifrata?: BozzaInChiaro): CryptoBozzaProvider {
  const defaultBozza: BozzaInChiaro = {
    tipologia: 'Mobbing',
    descrizione: 'Testo bozza riservato',
    eventiDiarioIds: ['ev-1', 'ev-2'],
  };

  return {
    cifraBozza: vi.fn(async () => ({
      payload_cifrato: 'ZW5jcnlwdGVkX2RyYWZ0',
      iv: 'AAAAAAAAAAAAAAAA',
      versione_algoritmo: 'AES-256-GCM-v1',
    })),
    decifraBozza: vi.fn(async () => bozzaDecifrata ?? defaultBozza),
  };
}

function creaMockSupabaseRipresa(eventiEsistentiIds: string[]): SupabaseClient {
  const rigaBozza = {
    id: 'bozza-1',
    stato: 'BOZZA',
    payload_cifrato: 'ZW5j',
    iv: 'AAAAAAAAAAAAAAAA',
    versione_algoritmo: 'AES-256-GCM-v1',
    updated_at: '2026-12-07T10:00:00Z',
  };

  const mockSegnalazione = {
    select: () => ({
      eq: () => ({
        eq: () => ({
          single: async () => ({ data: rigaBozza, error: null }),
        }),
      }),
    }),
  };

  const mockEventi = {
    select: () => ({
      in: async () => ({
        data: eventiEsistentiIds.map((id) => ({ id })),
        error: null,
      }),
    }),
  };

  return {
    from: vi.fn((table: string) =>
      table === 'segnalazione' ? mockSegnalazione : mockEventi
    ),
  } as unknown as SupabaseClient;
}

describe('domain/bozzaValidator (RF_GU_04)', () => {
  it('identifica e rifiuta una bozza vuota', () => {
    const vuota: BozzaInChiaro = { tipologia: '  ', descrizione: '', eventiDiarioIds: [] };
    expect(isBozzaVuota(vuota)).toBe(true);
    expect(validaBozza(vuota).valido).toBe(false);
  });

  it('accetta una bozza con almeno un campo valorizzato', () => {
    const valida: BozzaInChiaro = {
      tipologia: 'Molestia morale',
      descrizione: '',
      eventiDiarioIds: [],
    };
    expect(validaBozza(valida).valido).toBe(true);
  });

  it('separa correttamente eventi ancora presenti da quelli rimossi', () => {
    const esito = filtraEventiRimossi(['ev-1', 'ev-2', 'ev-3'], ['ev-1', 'ev-3']);
    expect(esito.validi).toEqual(['ev-1', 'ev-3']);
    expect(esito.rimossi).toEqual(['ev-2']);
  });
});

describe('services/GestoreBozze (RF_GU_04, SC_U_06)', () => {
  it('rifiuta il salvataggio di una bozza vuota senza chiamare Supabase', async () => {
    const fromMock = vi.fn();
    const gestore = new GestoreBozze({ from: fromMock } as unknown as SupabaseClient, creaMockCrypto());

    await expect(
      gestore.salvaBozza({
        utenteId: 'user-1',
        dekUtente: {} as CryptoKey,
        contenuto: { tipologia: '', descrizione: '   ', eventiDiarioIds: [] },
      })
    ).rejects.toThrow('bozza vuota');

    expect(fromMock).not.toHaveBeenCalled();
  });

  it('salva la bozza cifrata in stato BOZZA senza inviare testo in chiaro', async () => {
    const upsertMock = vi.fn(async () => ({ error: null }));
    const supabaseMock = {
      from: vi.fn(() => ({ upsert: upsertMock })),
    } as unknown as SupabaseClient;

    const gestore = new GestoreBozze(supabaseMock, creaMockCrypto());
    const res = await gestore.salvaBozza({
      utenteId: 'user-1',
      dekUtente: {} as CryptoKey,
      contenuto: {
        tipologia: 'Mobbing',
        descrizione: 'Testo riservato',
        eventiDiarioIds: ['ev-1'],
      },
    });

    expect(res.id).toBeTruthy();
    expect(upsertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        stato: 'BOZZA',
        payload_cifrato: 'ZW5jcnlwdGVkX2RyYWZ0',
      })
    );
  });

  it('filtra gli eventi rimossi dal diario durante la ripresa di una bozza', async () => {
    const supabaseMock = creaMockSupabaseRipresa(['ev-1']);
    const gestore = new GestoreBozze(supabaseMock, creaMockCrypto());

    const { bozza, eventiRimossiIds } = await gestore.riprendiBozza('bozza-1', {} as CryptoKey);

    expect(bozza.contenuto.eventiDiarioIds).toEqual(['ev-1']);
    expect(eventiRimossiIds).toEqual(['ev-2']);
  });

  it('elimina una bozza esistente filtrando per stato BOZZA', async () => {
    const eqStatoMock = vi.fn(async () => ({ error: null }));
    const supabaseMock = {
      from: vi.fn(() => ({
        delete: () => ({ eq: () => ({ eq: eqStatoMock }) }),
      })),
    } as unknown as SupabaseClient;

    const gestore = new GestoreBozze(supabaseMock, creaMockCrypto());
    await gestore.eliminaBozza('bozza-1');

    expect(eqStatoMock).toHaveBeenCalledWith('stato', 'BOZZA');
  });
});

describe('components/BozzaSegnalazioneForm.vue (edge case errore salvataggio)', () => {
  it('mostra errore e mantiene i dati compilati se il salvataggio fallisce', async () => {
    const gestoreMock = {
      salvaBozza: vi.fn(async () => {
        throw new Error('Salvataggio della bozza non riuscito.');
      }),
    } as unknown as GestoreBozze;

    const wrapper = mount(BozzaSegnalazioneForm, {
      global: { plugins: [PrimeVue] },
      props: {
        utenteId: 'user-1',
        dekUtente: {} as CryptoKey,
        gestoreBozze: gestoreMock,
      },
    });

    await wrapper.find('#bozza-tipologia').setValue('Molestia morale');
    await wrapper.find('#bozza-descrizione').setValue('Testo da non perdere');
    await wrapper.find('form').trigger('submit');
    await wrapper.vm.$nextTick();

    expect(wrapper.text()).toContain('Salvataggio della bozza non riuscito.');
    expect((wrapper.find('#bozza-tipologia').element as HTMLInputElement).value).toBe('Molestia morale');
    expect((wrapper.find('#bozza-descrizione').element as HTMLTextAreaElement).value).toBe(
      'Testo da non perdere'
    );
  });
});