import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  ArchivioOfflineLocale,
  type ServizioTerritorialeLocale,
} from '../../../../core/storage/archivioOfflineLocale'

let contatore = 0
let archivio: ArchivioOfflineLocale

function servizio(id: string, nome: string): ServizioTerritorialeLocale {
  return {
    id,
    nome,
    indirizzo: '',
    telefono: '089',
    email: '',
    tipologia: 'CENTRO_ANTIVIOLENZA',
    aggiornatoIl: '2026-12-10T00:00:00Z',
  }
}

beforeEach(() => {
  contatore++
  archivio = new ArchivioOfflineLocale({ dbName: `pharos_rubrica_test_${contatore}` })
})

describe('ArchivioOfflineLocale — copia offline della rubrica (RNF_A_03)', () => {
  it('TC-UNIT-303.03 — la nuova copia sostituisce la precedente: i servizi rimossi non restano sul dispositivo', async () => {
    await archivio.salvaRubricaOffline([servizio('1', 'Centro A'), servizio('2', 'Centro B')])
    await archivio.salvaRubricaOffline([servizio('2', 'Centro B')])

    const copia = await archivio.ottieniRubricaOffline()
    expect(copia.map((s) => s.id)).toEqual(['2'])
  })

  it('TC-UNIT-303.04 — un elenco vuoto azzera la copia locale', async () => {
    await archivio.salvaRubricaOffline([servizio('1', 'Centro A')])
    await archivio.salvaRubricaOffline([])

    expect(await archivio.ottieniRubricaOffline()).toEqual([])
  })

  it('TC-UNIT-303.05 — un servizio già presente viene aggiornato, non duplicato', async () => {
    await archivio.salvaRubricaOffline([servizio('1', 'Vecchio nome')])
    await archivio.salvaRubricaOffline([servizio('1', 'Nuovo nome')])

    const copia = await archivio.ottieniRubricaOffline()
    expect(copia).toHaveLength(1)
    expect(copia[0]?.nome).toBe('Nuovo nome')
  })
})
