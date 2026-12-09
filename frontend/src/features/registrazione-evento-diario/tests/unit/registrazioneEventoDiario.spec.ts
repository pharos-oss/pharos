import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
import { LettoreDiarioLocale } from '../../../segnalazione/services/adattatoriSegnalazioneSupabase';

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

vi.mock('../../../../core/supabase/client', () => ({
  getSupabaseClient: vi.fn(),
  supabase: null,
}));
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: routerPush }),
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
  const maybeSingleDiario = vi.fn(async () => ({
    data: { id: ID_DIARIO },
    error: null,
  }));
  const eqDiario = vi.fn(() => ({ maybeSingle: maybeSingleDiario }));
  const selectDiario = vi.fn(() => ({ eq: eqDiario }));
  const from = vi.fn((table: string) => {
    if (table === 'diario') return { select: selectDiario };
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

  return {
    client,
    from,
    getUser,
    selectDiario,
    eqDiario,
    maybeSingleDiario,
    upsertEvento,
    upsertAllegato,
    upload,
  };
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
  routerPush.mockReset();
  impostaOnline(true);
});

describe('domain/allegatoValidator (RF_GU_01, RNF_U_02)', () => {
  it('TC-UNIT-505.01 — rifiuta file vuoti, file oltre 50 MiB e MIME vietati', () => {
    const vuoto = new File([], 'vuoto.png', { type: 'image/png' });
    expect(validaAllegato(vuoto).valido).toBe(false);

    const grande = new File(['x'], 'audio.mp3', { type: 'audio/mpeg' });
    Object.defineProperty(grande, 'size', { value: MAX_ALLEGATO_BYTES + 1 });
    expect(validaAllegato(grande).valido).toBe(false);

    const exe = new File(['x'], 'bad.exe', { type: 'application/x-msdownload' });
    expect(validaAllegato(exe).valido).toBe(false);
  });
});

describe('services/GestoreDiario (RF_GU_01, RF_GU_02, RNF_A_03)', () => {

  it('TC-UNIT-505.02 — salva e sincronizza gli allegati con path, owner e IV distinti', async () => {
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

  it('TC-UNIT-505.03 — mostra gli eventi locali in ordine cronologico inverso', async () => {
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

  it('TC-UNIT-505.04 — rifiuta allegati non conformi prima di cifrare o salvare', async () => {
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

describe('integrazione con la selezione degli eventi in segnalazione', () => {
  it('TC-UNIT-505.05 — recupera data e ora dalla parte cifrata dell’evento', async () => {
    const archivio = creaArchivio();
    const contenuto = JSON.stringify({
      data: '2026-12-06',
      ora: '10:30',
      luogo: 'Laboratorio',
      descrizione: 'Testo riservato',
    });
    await archivio.salvaEventoLocale({
      id: 'evento-selezionabile',
      idUtente: ID_UTENTE,
      idDiario: ID_DIARIO,
      payload_cifrato: bytesToBase64(encoder.encode(contenuto)),
      iv: IV_EVENTO,
      versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
      stato: 'REGISTRATO',
      allegatiIds: [],
      dataCreazione: '2026-12-06T10:30:00.000Z',
      updatedAt: '2026-12-06T10:30:00.000Z',
      syncStatus: 'synced',
    });
    const cifratore = creaMockCifratura();
    vi.spyOn(cifratore, 'isSbloccato').mockReturnValue(true);
    const lettore = new LettoreDiarioLocale({ archivio, cifratore });

    await expect(lettore.ottieniTuttiEventi(ID_UTENTE)).resolves.toEqual([
      expect.objectContaining({
        id: 'evento-selezionabile',
        dataEvento: '2026-12-06',
        oraEvento: '10:30',
        luogo: 'Laboratorio',
        descrizione: 'Testo riservato',
      }),
    ]);
  });
});
