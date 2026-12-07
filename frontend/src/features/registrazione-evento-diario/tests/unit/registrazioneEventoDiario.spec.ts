import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MAX_ALLEGATO_BYTES, validaAllegato } from '../../domain/allegatoValidator';
import { GestoreDiario } from '../../services/gestoreDiario';
import type { CryptoDiarioProvider } from '../../types/diario.types';
import NuovoEventoDiarioForm from '../../components/NuovoEventoDiarioForm.vue';

function creaMockCrypto(): CryptoDiarioProvider {
  return {
    cifraEvento: vi.fn(async () => ({
      payload_cifrato: 'Y2lwaGVydGV4dA==',
      iv: 'AAAAAAAAAAAAAAAA',
      versione_algoritmo: 'AES-256-GCM-v1',
    })),
    cifraAllegato: vi.fn(async () => ({
      blobCifrato: new Blob(['enc'], { type: 'application/octet-stream' }),
      ivFile: 'BBBBBBBBBBBBBBBB',
      metadatiCifrati: {
        payload_cifrato: 'bWV0YQ==',
        iv: 'CCCCCCCCCCCCCCCC',
        versione_algoritmo: 'AES-256-GCM-v1',
      },
    })),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('domain/allegatoValidator (RNF_U_02)', () => {
  it('rifiuta file vuoti (0 B), file > 50 MB e MIME vietati', () => {
    const vuoto = new File([], 'vuoto.png', { type: 'image/png' });
    expect(validaAllegato(vuoto).valido).toBe(false);

    const grande = new File(['x'], 'audio.mp3', { type: 'audio/mpeg' });
    Object.defineProperty(grande, 'size', { value: MAX_ALLEGATO_BYTES + 1 });
    expect(validaAllegato(grande).valido).toBe(false);

    const exe = new File(['x'], 'bad.exe', { type: 'application/x-msdownload' });
    expect(validaAllegato(exe).valido).toBe(false);
  });

  it('accetta file conformi', () => {
    const ok = new File(['contenuto'], 'prova.pdf', { type: 'application/pdf' });
    expect(validaAllegato(ok).valido).toBe(true);
  });
});

describe('services/GestoreDiario (RF_GU_01, RF_GU_02)', () => {
  it('cifra e salva un evento senza allegati su Supabase senza inviare testo in chiaro', async () => {
    const insertEventoMock = vi.fn(async () => ({ error: null }));
    const supabaseMock = {
      from: vi.fn(() => ({ insert: insertEventoMock })),
    } as unknown as SupabaseClient;

    const cryptoMock = creaMockCrypto();
    const gestore = new GestoreDiario(supabaseMock, cryptoMock);

    const salvato = await gestore.registraEvento({
      diarioId: crypto.randomUUID(),
      dekDiario: {} as CryptoKey,
      evento: {
        data: '2026-12-06',
        ora: '10:30',
        luogo: 'Laboratorio',
        descrizione: 'Testo riservato',
      },
      allegati: [],
    });

    expect(salvato.stato).toBe('REGISTRATO');
    expect(salvato.payload_cifrato).not.toContain('Testo riservato');
    expect(insertEventoMock).toHaveBeenCalledWith(
      expect.objectContaining({
        stato: 'REGISTRATO',
        payload_cifrato: 'Y2lwaGVydGV4dA==',
        iv: 'AAAAAAAAAAAAAAAA',
      })
    );
  });

  it('cifra e carica anche gli allegati conformi tramite URL firmato', async () => {
    const insertEventoMock = vi.fn(async () => ({ error: null }));
    const insertAllegatoMock = vi.fn(async () => ({ error: null }));
    const invokeMock = vi.fn(async () => ({
      data: { signedUrl: 'https://storage.local/upload/test' },
      error: null,
    }));

    const supabaseMock = {
      from: vi.fn((table: string) => ({
        insert: table === 'evento_diario' ? insertEventoMock : insertAllegatoMock,
      })),
      functions: { invoke: invokeMock },
    } as unknown as SupabaseClient;

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 200 }))
    );

    const gestore = new GestoreDiario(supabaseMock, creaMockCrypto());
    await gestore.registraEvento({
      diarioId: crypto.randomUUID(),
      dekDiario: {} as CryptoKey,
      evento: {
        data: '2026-12-06',
        ora: '11:00',
        luogo: 'Aula A3',
        descrizione: 'Episodio con prova',
      },
      allegati: [new File(['img'], 'screen.png', { type: 'image/png' })],
    });

    expect(invokeMock).toHaveBeenCalledWith(
      'allegati-prepara-upload',
      expect.objectContaining({ body: expect.objectContaining({ dimensione_bytes: 3 }) })
    );
    expect(insertAllegatoMock).toHaveBeenCalledTimes(1);
  });

  it('rifiuta allegati non conformi prima di chiamare cifratura o Supabase', async () => {
    const fromMock = vi.fn();
    const supabaseMock = { from: fromMock } as unknown as SupabaseClient;
    const cryptoMock = creaMockCrypto();
    const gestore = new GestoreDiario(supabaseMock, cryptoMock);

    await expect(
      gestore.registraEvento({
        diarioId: crypto.randomUUID(),
        dekDiario: {} as CryptoKey,
        evento: { data: '2026-12-06', ora: '10:00', luogo: 'Aula', descrizione: 'Test' },
        allegati: [new File(['bad'], 'virus.exe', { type: 'application/x-msdownload' })],
      })
    ).rejects.toThrow('Formato non consentito');

    expect(cryptoMock.cifraEvento).not.toHaveBeenCalled();
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('propaga un errore leggibile se il salvataggio su Supabase fallisce', async () => {
    const supabaseMock = {
      from: vi.fn(() => ({
        insert: vi.fn(async () => ({ error: new Error('DB down') })),
      })),
    } as unknown as SupabaseClient;

    const gestore = new GestoreDiario(supabaseMock, creaMockCrypto());

    await expect(
      gestore.registraEvento({
        diarioId: crypto.randomUUID(),
        dekDiario: {} as CryptoKey,
        evento: { data: '2026-12-06', ora: '10:00', luogo: 'Aula', descrizione: 'Test' },
        allegati: [],
      })
    ).rejects.toThrow('Errore durante il salvataggio');
  });
});

describe('components/NuovoEventoDiarioForm.vue (RNF_U_02)', () => {
  it('mostra errore su allegato non conforme preservando i campi compilati', async () => {
    const gestore = new GestoreDiario({} as SupabaseClient, creaMockCrypto());
    const wrapper = mount(NuovoEventoDiarioForm, {
      global: { plugins: [PrimeVue] },
      props: {
        diarioId: crypto.randomUUID(),
        dekDiario: {} as CryptoKey,
        gestoreDiario: gestore,
      },
    });

    await wrapper.find('#evento-luogo').setValue('Aula A3');
    await wrapper.find('#evento-descrizione').setValue('Descrizione importante');

    const fileInput = wrapper.find('#evento-allegati');
    const badFile = new File(['bad'], 'malware.exe', { type: 'application/x-msdownload' });
    Object.defineProperty(fileInput.element, 'files', { value: [badFile], configurable: true });
    await fileInput.trigger('change');

    expect(wrapper.text()).toContain('Formato non consentito');
    expect((wrapper.find('#evento-luogo').element as HTMLInputElement).value).toBe('Aula A3');
    expect((wrapper.find('#evento-descrizione').element as HTMLTextAreaElement).value).toBe(
      'Descrizione importante'
    );
  });
});