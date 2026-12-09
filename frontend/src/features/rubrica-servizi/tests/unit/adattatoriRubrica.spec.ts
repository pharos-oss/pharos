import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { ArchivioOfflineLocale, ServizioTerritorialeLocale } from '../../../../core/storage/archivioOfflineLocale'
import {
  ArchivioRubricaLocale,
  mappaRigaServizio,
  ServiziRemotiSupabase,
} from '../../services/adattatoriRubrica'

vi.mock('../../../../core/supabase/client', () => ({ getSupabaseClient: vi.fn() }))

const riga = {
  id: '1',
  nome: 'Centro',
  categoria: 'CENTRO_ANTIVIOLENZA',
  descrizione: null,
  indirizzo: 'Via Roma 1',
  ambito: null,
  telefono: '049',
  email: null,
  url: null,
  aggiornato_il: '2026-12-10T00:00:00Z',
}

function clientConRisposta(risposta: { data: unknown; error: unknown }) {
  const order = vi.fn().mockResolvedValue(risposta)
  const eq = vi.fn(() => ({ order }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn(() => ({ select }))
  return { client: { from } as unknown as SupabaseClient, from, eq }
}

describe('adattatori rubrica', () => {
  it('TC-UNIT-507.01 — mappa la riga usando ambito nazionale se assente e scarta categorie sconosciute', () => {
    expect(mappaRigaServizio(riga)?.ambito).toBe('NAZIONALE')
    expect(mappaRigaServizio({ ...riga, categoria: 'ALTRO' })).toBeNull()
  })

  it('TC-UNIT-507.02 — scarta un sito web con schema non http(s) ma mantiene il servizio', () => {
    const servizio = mappaRigaServizio({ ...riga, url: 'javascript:alert(1)' })
    expect(servizio?.url).toBeNull()
    expect(servizio?.nome).toBe('Centro')
  })

  it('TC-UNIT-507.03 — legge solo i servizi attivi dalla tabella servizio_territoriale', async () => {
    const { client, from, eq } = clientConRisposta({ data: [riga, { ...riga, id: '2', categoria: 'ALTRO' }], error: null })
    const elenco = await new ServiziRemotiSupabase({ client }).elenca()
    expect(from).toHaveBeenCalledWith('servizio_territoriale')
    expect(eq).toHaveBeenCalledWith('attivo', true)
    expect(elenco.map((s) => s.id)).toEqual(['1'])
  })

  it('TC-UNIT-507.04 — segnala errore se il servizio non risponde', async () => {
    const { client } = clientConRisposta({ data: null, error: { message: 'boom' } })
    await expect(new ServiziRemotiSupabase({ client }).elenca()).rejects.toThrow()
  })

  it('TC-UNIT-507.05 — l’archivio locale salva e rilegge i servizi senza perdere i campi', async () => {
    let memoria: ServizioTerritorialeLocale[] = []
    const archivio = {
      salvaRubricaOffline: async (r: ServizioTerritorialeLocale[]) => {
        memoria = r
      },
      ottieniRubricaOffline: async () => memoria,
    } as unknown as ArchivioOfflineLocale
    const locale = new ArchivioRubricaLocale(archivio)
    const servizio = mappaRigaServizio(riga)!
    await locale.salva([servizio])
    expect(memoria[0].tipologia).toBe('CENTRO_ANTIVIOLENZA')
    expect(await locale.leggi()).toEqual([servizio])
  })
})
