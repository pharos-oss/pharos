import { describe, expect, it, vi } from 'vitest'
import {
  GestoreConsultazioneSegnalazioni,
  estraiTestoNota,
} from '../../services/gestoreConsultazioneSegnalazioni'
import { mappaErroreFunzione } from '../../services/adattatoriConsultazioneSupabase'
import type {
  BozzeLocaliPort,
  DecifratoreNotePort,
  DettaglioPraticaDto,
  PraticaElencoDto,
  TrasportoConsultazionePort,
} from '../../types/statoSegnalazione'

vi.mock('../../../../core/supabase/client', () => ({
  getSupabaseClient: vi.fn(),
  supabase: null,
}))

function pratica(overrides: Partial<PraticaElencoDto> = {}): PraticaElencoDto {
  return {
    id: 'p-1',
    codicePratica: 'PH-2026-AAA111',
    tipologia: 'STALKING',
    statoCorrente: 'IN_LAVORAZIONE',
    solaLettura: false,
    dataInvio: '2026-11-05T10:22:00Z',
    ultimoAggiornamento: '2026-11-12T08:45:00Z',
    ...overrides,
  }
}

function dettaglio(overrides: Partial<DettaglioPraticaDto> = {}): DettaglioPraticaDto {
  return {
    id: 'p-1',
    codicePratica: 'PH-2026-AAA111',
    tipologia: 'STALKING',
    statoCorrente: 'IN_LAVORAZIONE',
    solaLettura: false,
    dataInvio: '2026-11-05T10:22:00Z',
    numeroAllegati: 3,
    dekCifrataUtente: 'ZGVr',
    ivDekUtente: 'AAAAAAAAAAAAAAAA',
    cronologiaStati: [
      { id: 's1', stato: 'INVIATA', dataTransizione: '2026-11-05T10:22:00Z' },
      { id: 's2', stato: 'PRESA_IN_CARICO', dataTransizione: '2026-11-08T13:30:00Z' },
    ],
    noteVisibili: [
      {
        id: 'n1',
        payloadCifrato: 'Y2lmcmF0bw==',
        iv: 'AAAAAAAAAAAAAAAA',
        versioneAlgoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
        dataInserimento: '2026-11-08T13:31:00Z',
      },
    ],
    ...overrides,
  }
}

function crea(opzioni: {
  elenco?: PraticaElencoDto[]
  dettaglio?: DettaglioPraticaDto
  bozze?: BozzeLocaliPort['elencaBozze']
  sbloccato?: boolean
  decifra?: DecifratoreNotePort['decifraNota']
}) {
  const trasporto: TrasportoConsultazionePort = {
    ottieniElenco: vi.fn().mockResolvedValue(opzioni.elenco ?? []),
    ottieniDettaglio: vi.fn().mockResolvedValue(opzioni.dettaglio ?? dettaglio()),
  }
  const bozze: BozzeLocaliPort = {
    elencaBozze: opzioni.bozze ?? vi.fn().mockResolvedValue([]),
  }
  const decifraNota = opzioni.decifra ?? vi.fn().mockResolvedValue('{"testo":"Colloquio il 20/11"}')
  const decifratore: DecifratoreNotePort = {
    isSbloccato: () => opzioni.sbloccato ?? true,
    decifraNota,
  }
  return {
    gestore: new GestoreConsultazioneSegnalazioni({ trasporto, bozze, decifratore }),
    trasporto,
    decifraNota,
  }
}

describe('GestoreConsultazioneSegnalazioni — elenco (RF_GU_06)', () => {
  it('TC-UNIT-511.01 — unisce pratiche e bozze ordinandole dalla più recente', async () => {
    const { gestore } = crea({
      elenco: [
        pratica({ id: 'p-vecchia', dataInvio: '2026-11-01T10:00:00Z' }),
        pratica({ id: 'p-nuova', dataInvio: '2026-11-20T10:00:00Z' }),
      ],
      bozze: vi.fn().mockResolvedValue([{ id: 'b-1', ultimoSalvataggio: '2026-11-10T10:00:00Z' }]),
    })

    const voci = await gestore.ottieniElenco('u-1')

    expect(voci.map((v) => v.id)).toEqual(['p-nuova', 'b-1', 'p-vecchia'])
    expect(voci[1]).toMatchObject({ tipo: 'BOZZA', data: '2026-11-10T10:00:00Z' })
    expect(voci[0]).toMatchObject({ tipo: 'PRATICA', stato: 'IN_LAVORAZIONE', solaLettura: false })
  })

  it('TC-UNIT-511.02 — restituisce un elenco vuoto se non c’è nessuna segnalazione', async () => {
    const { gestore } = crea({})
    expect(await gestore.ottieniElenco('u-1')).toEqual([])
  })

  it('TC-UNIT-511.03 — mostra comunque le pratiche se la lettura delle bozze locali fallisce', async () => {
    const { gestore } = crea({
      elenco: [pratica()],
      bozze: vi.fn().mockRejectedValue(new Error('IndexedDB non disponibile')),
    })
    const voci = await gestore.ottieniElenco('u-1')
    expect(voci).toHaveLength(1)
    expect(voci[0].tipo).toBe('PRATICA')
  })

  it('TC-UNIT-511.04 — propaga l’errore del trasporto', async () => {
    const { gestore, trasporto } = crea({})
    vi.mocked(trasporto.ottieniElenco).mockRejectedValue(new Error('rete'))
    await expect(gestore.ottieniElenco('u-1')).rejects.toThrow('rete')
  })
})

describe('GestoreConsultazioneSegnalazioni — dettaglio (SC_U_05)', () => {
  it('TC-UNIT-511.05 — costruisce la cronologia con la nota del CDF decifrata sul client', async () => {
    const { gestore, decifraNota } = crea({})

    const d = await gestore.ottieniDettaglio('p-1')

    expect(d.cronologia.map((v) => v.stato)).toEqual(['PRESA_IN_CARICO', 'INVIATA'])
    expect(d.cronologia[0].note[0].testo).toBe('Colloquio il 20/11')
    expect(d.numeroAllegati).toBe(3)
    expect(decifraNota).toHaveBeenCalledWith({
      payloadCifrato: 'Y2lmcmF0bw==',
      iv: 'AAAAAAAAAAAAAAAA',
      dekCifrataUtente: 'ZGVr',
      ivDekUtente: 'AAAAAAAAAAAAAAAA',
    })
  })

  it('TC-UNIT-511.06 — segnala le note non leggibili se il diario è bloccato, senza tentare la decifratura', async () => {
    const { gestore, decifraNota } = crea({ sbloccato: false })

    const d = await gestore.ottieniDettaglio('p-1')

    expect(d.cronologia[0].note[0]).toMatchObject({
      testo: null,
      motivoNonLeggibile: 'DIARIO_BLOCCATO',
    })
    expect(decifraNota).not.toHaveBeenCalled()
  })

  it('TC-UNIT-511.07 — con diario sbloccato ma senza la copia utente della chiave, la nota non è decifrabile (non «bloccata»)', async () => {
    const { gestore, decifraNota } = crea({ dettaglio: dettaglio({ dekCifrataUtente: null, ivDekUtente: null }) })
    const d = await gestore.ottieniDettaglio('p-1')
    expect(d.cronologia[0].note[0].motivoNonLeggibile).toBe('DECIFRATURA_FALLITA')
    expect(decifraNota).not.toHaveBeenCalled()
  })

  it('TC-UNIT-511.08 — isola il fallimento di decifratura a singola nota', async () => {
    const { gestore } = crea({
      decifra: vi.fn().mockRejectedValue(new Error('manomessa')),
    })
    const d = await gestore.ottieniDettaglio('p-1')
    expect(d.cronologia[0].note[0]).toMatchObject({
      testo: null,
      motivoNonLeggibile: 'DECIFRATURA_FALLITA',
    })
    expect(d.cronologia).toHaveLength(2)
  })

  it('TC-UNIT-511.09 — espone la pratica archiviata in sola lettura', async () => {
    const { gestore } = crea({
      dettaglio: dettaglio({ statoCorrente: 'ARCHIVIATA', solaLettura: true }),
    })
    const d = await gestore.ottieniDettaglio('p-1')
    expect(d.statoCorrente).toBe('ARCHIVIATA')
    expect(d.solaLettura).toBe(true)
  })

  it('TC-UNIT-511.10 — propaga l’errore se il dettaglio non è caricabile', async () => {
    const { gestore, trasporto } = crea({})
    vi.mocked(trasporto.ottieniDettaglio).mockRejectedValue(new Error('404'))
    await expect(gestore.ottieniDettaglio('p-x')).rejects.toThrow('404')
  })
})

describe('estraiTestoNota', () => {
  it('TC-UNIT-511.11 — legge il campo testo dal JSON', () => {
    expect(estraiTestoNota('{"testo":"ciao"}')).toBe('ciao')
  })

  it('TC-UNIT-511.12 — restituisce il testo semplice se non è JSON', () => {
    expect(estraiTestoNota('Nota in chiaro')).toBe('Nota in chiaro')
  })

  it('TC-UNIT-511.13 — restituisce il contenuto originale se il JSON non ha un campo testo valido', () => {
    expect(estraiTestoNota('{"altro":1}')).toBe('{"altro":1}')
    expect(estraiTestoNota('{"testo":5}')).toBe('{"testo":5}')
  })
})

describe('mappaErroreFunzione', () => {
  it('TC-UNIT-511.14 — mappa gli status HTTP sui codici di dominio', () => {
    expect(mappaErroreFunzione({ context: { status: 404 } }).codice).toBe('NON_TROVATA')
    expect(mappaErroreFunzione({ context: { status: 401 } }).codice).toBe('NON_AUTORIZZATA')
    expect(mappaErroreFunzione({ context: { status: 403 } }).codice).toBe('NON_AUTORIZZATA')
    expect(mappaErroreFunzione({ context: { status: 500 } }).codice).toBe('NON_DISPONIBILE')
    expect(mappaErroreFunzione(null).codice).toBe('NON_DISPONIBILE')
  })
})
