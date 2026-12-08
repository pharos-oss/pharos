import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  base64ToBytes,
  bytesToBase64,
  GestoreCifraturaClient,
  VERSIONE_ALGORITMO_DIARIO,
} from '../../../../core/crypto/gestoreCifraturaClient';
import { ArchivioOfflineLocale } from '../../../../core/storage/archivioOfflineLocale';
import { MAX_ALLEGATO_BYTES, validaAllegato } from '../../domain/allegatoValidator';
import { GestoreDiario } from '../../services/gestoreDiario';
import NuovoEventoDiarioForm from '../../components/NuovoEventoDiarioForm.vue';

vi.mock('../../../../core/supabase/client', () => ({
  getSupabaseClient: vi.fn(),
  supabase: null,
}));

const ID_UTENTE = '11111111-1111-4111-8111-111111111111';
const ID_DIARIO = '22222222-2222-4222-8222-222222222222';
const IV_EVENTO = 'AAAAAAAAAAAAAAAA';
const IV_METADATI = 'BBBBBBBBBBBBBBBB';
const IV_CONTENUTO = 'CCCCCCCCCCCCCCCC';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

let contatoreDb = 0;

function impostaOnline(valore: boolean): void {
  Object.defineProperty(globalThis.navigator, 'onLine', {
    value: valore,
    configurable: true,
  });
}

function creaArchivio(): ArchivioOfflineLocale {
  contatoreDb += 1;
  return new ArchivioOfflineLocale({ dbName: `diario_eventi_test_${contatoreDb}` });
}

function creaMockCifratura(): GestoreCifraturaClient {
  const cifratore = new GestoreCifraturaClient();
  vi.spyOn(cifratore, 'cifraLocaleAES').mockImplementation(async (dati) => {
    const isMetadatiAllegato = dati.includes('"nomeFile"');
    return {
      payload_cifrato: bytesToBase64(encoder.encode(dati)),
      iv: isMetadatiAllegato ? IV_METADATI : IV_EVENTO,
      versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
    };
  });
  vi.spyOn(cifratore, 'decifraLocaleAES').mockImplementation(async (payload) =>
    decoder.decode(base64ToBytes(payload.payload_cifrato))
  );
  vi.spyOn(cifratore, 'cifraAllegatoLocaleAES').mockImplementation(async (dati) => ({
    contenuto_cifrato: new Uint8Array(dati.byteLength + 16).buffer,
    iv: IV_CONTENUTO,
    versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
  }));
  return cifratore;
}

function creaMockSupabase() {
  const upsertEvento = vi.fn(
    async (_record: Record<string, unknown>, _options: { onConflict: string }) => ({
      error: null,
    })
  );
  const upsertAllegato = vi.fn(
    async (_record: Record<string, unknown>, _options: { onConflict: string }) => ({
      error: null,
    })
  );
  const upload = vi.fn(
    async (
      _path: string,
      _body: Blob,
      _options: { contentType: string; upsert: boolean }
    ) => ({ error: null })
  );
  const getUser = vi.fn(async () => ({
    data: { user: { id: ID_UTENTE } },
    error: null,
  }));
  const from = vi.fn((table: string) => {
    if (table === 'evento_diario') return { upsert: upsertEvento };
    if (table === 'allegato_diario') return { upsert: upsertAllegato };
    throw new Error(`Tabella inattesa: ${table}`);
  });
  const client = {
    auth: { getUser },
    from,
    storage: {
      from: vi.fn((bucket: string) => {
        if (bucket !== 'allegati-diario') throw new Error(`Bucket inatteso: ${bucket}`);
        return { upload };
      }),
    },
  } as unknown as SupabaseClient;

  return { client, from, getUser, upsertEvento, upsertAllegato, upload };
}

function inputEvento(allegati: File[] = []) {
  return {
    idUtente: ID_UTENTE,
    diarioId: ID_DIARIO,
    evento: {
      data: '2026-12-06',
      ora: '10:30',
      luogo: 'Laboratorio',
      descrizione: 'Testo riservato',
    },
    allegati,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  impostaOnline(true);
});

describe('domain/allegatoValidator (RF_GU_01, RNF_U_02)', () => {
  it('rifiuta file vuoti, file oltre 50 MiB e MIME vietati', () => {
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

describe('services/GestoreDiario (RF_GU_01, RF_GU_02, RNF_A_03)', () => {
  it('sincronizza l’evento con colonne e proprietario conformi allo schema remoto', async () => {
    const archivio = creaArchivio();
    const cifratore = creaMockCifratura();
    const remoto = creaMockSupabase();
    const gestore = new GestoreDiario({
      archivio,
      cifratore,
      supabase: remoto.client,
    });

    const salvato = await gestore.registraEvento(inputEvento());

    expect(salvato.stato).toBe('REGISTRATO');
    expect(salvato.syncStatus).toBe('synced');
    expect(salvato.payload_cifrato).not.toContain('Testo riservato');
    expect(remoto.from).toHaveBeenCalledWith('evento_diario');
    expect(remoto.upsertEvento).toHaveBeenCalledWith(
      expect.objectContaining({
        id: salvato.id,
        diario_id: ID_DIARIO,
        owner_id: ID_UTENTE,
        data_evento: '2026-12-06',
        ora_evento: '10:30',
        stato: 'REGISTRATO',
        payload_cifrato: salvato.payload_cifrato,
        iv: IV_EVENTO,
        versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
      }),
      { onConflict: 'id' }
    );
    expect(remoto.upsertEvento.mock.calls[0][0]).not.toHaveProperty('data_creazione');
  });

  it('salva e sincronizza gli allegati con path, owner e IV distinti', async () => {
    const archivio = creaArchivio();
    const remoto = creaMockSupabase();
    const gestore = new GestoreDiario({
      archivio,
      cifratore: creaMockCifratura(),
      supabase: remoto.client,
    });
    const file = new File(['img'], 'prova.png', { type: 'image/png' });

    const evento = await gestore.registraEvento(inputEvento([file]));
    const allegati = await archivio.ottieniAllegatiPerEntita({
      idEntita: evento.id,
      tipoEntita: 'evento',
    });

    expect(allegati).toHaveLength(1);
    expect(evento.allegatiIds).toEqual([allegati[0].id]);
    expect(remoto.upload).toHaveBeenCalledWith(
      `${ID_UTENTE}/${allegati[0].id}.enc`,
      expect.objectContaining({ size: file.size + 16 }),
      { contentType: 'application/octet-stream', upsert: true }
    );
    expect(remoto.from).toHaveBeenCalledWith('allegato_diario');
    expect(remoto.upsertAllegato).toHaveBeenCalledWith(
      expect.objectContaining({
        owner_id: ID_UTENTE,
        entita_id: evento.id,
        tipo_entita: 'evento',
        storage_path: `${ID_UTENTE}/${allegati[0].id}.enc`,
        iv_metadati: IV_METADATI,
        iv_contenuto: IV_CONTENUTO,
        dimensione_bytes: file.size,
      }),
      { onConflict: 'id' }
    );
    expect(allegati[0].metadati_cifrati).not.toContain(file.name);
  });

  it('mantiene evento, allegati e coda sincronizzazione in locale quando è offline', async () => {
    impostaOnline(false);
    const archivio = creaArchivio();
    const remoto = creaMockSupabase();
    const gestore = new GestoreDiario({
      archivio,
      cifratore: creaMockCifratura(),
      supabase: remoto.client,
    });

    const evento = await gestore.registraEvento(
      inputEvento([new File(['img'], 'prova.png', { type: 'image/png' })])
    );

    expect(evento.syncStatus).toBe('pending');
    expect(await archivio.ottieniEventoLocale({ id: evento.id })).toBeDefined();
    expect(
      await archivio.ottieniAllegatiPerEntita({ idEntita: evento.id, tipoEntita: 'evento' })
    ).toHaveLength(1);
    expect(
      (await archivio.ottieniCodaSincronizzazione({ idUtente: ID_UTENTE })).map(
        (voce) => voce.entityType
      )
    ).toEqual(['evento', 'allegato']);
    expect(remoto.getUser).not.toHaveBeenCalled();
    expect(remoto.upload).not.toHaveBeenCalled();
  });

  it('mostra gli eventi locali in ordine cronologico inverso', async () => {
    impostaOnline(false);
    const gestore = new GestoreDiario({
      archivio: creaArchivio(),
      cifratore: creaMockCifratura(),
      supabase: creaMockSupabase().client,
    });

    await gestore.registraEvento({
      ...inputEvento(),
      evento: { ...inputEvento().evento, data: '2026-12-05', ora: '18:00' },
    });
    await gestore.registraEvento({
      ...inputEvento(),
      evento: { ...inputEvento().evento, data: '2026-12-06', ora: '09:00' },
    });

    const eventi = await gestore.ottieniEventi(ID_UTENTE);
    expect(eventi.map(({ data, ora }) => `${data} ${ora}`)).toEqual([
      '2026-12-06 09:00',
      '2026-12-05 18:00',
    ]);
  });

  it('rifiuta allegati non conformi prima di cifrare o salvare', async () => {
    const archivio = creaArchivio();
    const cifratore = creaMockCifratura();
    const remoto = creaMockSupabase();
    const gestore = new GestoreDiario({ archivio, cifratore, supabase: remoto.client });

    await expect(
      gestore.registraEvento(
        inputEvento([new File(['bad'], 'malware.exe', { type: 'application/x-msdownload' })])
      )
    ).rejects.toThrow('Formato non consentito');

    expect(cifratore.cifraLocaleAES).not.toHaveBeenCalled();
    expect(remoto.from).not.toHaveBeenCalled();
  });
});

describe('components/NuovoEventoDiarioForm.vue (RNF_U_02)', () => {
  it('ignora submit ripetuti mentre il salvataggio è in corso', async () => {
    let completaSalvataggio: ((evento: { id: string }) => void) | undefined;
    const registraEvento = vi.fn(
      () =>
        new Promise<{ id: string }>((resolve) => {
          completaSalvataggio = resolve;
        })
    );
    const gestore = { registraEvento } as unknown as GestoreDiario;
    const wrapper = mount(NuovoEventoDiarioForm, {
      global: { plugins: [PrimeVue] },
      props: {
        idUtente: ID_UTENTE,
        diarioId: ID_DIARIO,
        gestoreDiario: gestore,
      },
    });

    await wrapper.find('#evento-data').setValue('2026-12-06');
    await wrapper.find('#evento-ora').setValue('10:30');
    await wrapper.find('#evento-luogo').setValue('Aula A3');
    await wrapper.find('#evento-descrizione').setValue('Descrizione importante');
    await wrapper.find('form').trigger('submit');
    await wrapper.find('form').trigger('submit');

    expect(registraEvento).toHaveBeenCalledTimes(1);
    completaSalvataggio?.({ id: 'evento-1' });
    await wrapper.vm.$nextTick();
    wrapper.unmount();
  });

  it('mostra errore su allegato non conforme preservando i campi compilati', async () => {
    const wrapper = mount(NuovoEventoDiarioForm, {
      global: { plugins: [PrimeVue] },
      props: {
        idUtente: ID_UTENTE,
        diarioId: ID_DIARIO,
        gestoreDiario: new GestoreDiario(),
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
    wrapper.unmount();
  });
});
