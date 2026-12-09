import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ArchivioOfflineLocale,
  type RecordAllegatoCifrato,
  type RecordBozzaCifrata,
  type RecordBundleChiaveLocale,
  type RecordEventoDiarioCifrato,
  type SyncHandler,
} from '../../archivioOfflineLocale'
import { VERSIONE_ALGORITMO_DIARIO, bytesToBase64 } from '../../../crypto/gestoreCifraturaClient'

// IV finto da 96 bit (12 byte a zero) in Base64
const IV_FINTO = bytesToBase64(new Uint8Array(12))

const UTENTE = 'utente-1'
const ALTRO_UTENTE = 'utente-2'

let contatoreDb = 0
let archivio: ArchivioOfflineLocale

type InputEventoTest = Partial<RecordEventoDiarioCifrato> &
  Pick<RecordEventoDiarioCifrato, 'id'>

type InputAllegatoTest = Partial<RecordAllegatoCifrato> &
  Pick<RecordAllegatoCifrato, 'id' | 'idEntita'>

type InputBozzaTest = Partial<RecordBozzaCifrata> &
  Pick<RecordBozzaCifrata, 'id'>

interface InputBundleTest {
  idUtente?: string
}

interface OpzioniSincronizzaTest {
  idUtente: string
  handler: SyncHandler
  forzaRetryImmediato?: boolean
}

function evento(dati: InputEventoTest): RecordEventoDiarioCifrato {
  return {
    idUtente: UTENTE,
    idDiario: 'diario-1',
    payload_cifrato: 'Q0lGUkFUTw==',
    iv: IV_FINTO,
    versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
    stato: 'REGISTRATO',
    allegatiIds: [],
    dataCreazione: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    syncStatus: 'pending',
    ...dati,
  }
}

function allegato(dati: InputAllegatoTest): RecordAllegatoCifrato {
  return {
    idUtente: UTENTE,
    tipoEntita: 'evento',
    metadati_cifrati: 'bWV0YQ==',
    iv_metadati: IV_FINTO,
    contenuto_cifrato: new Uint8Array([1, 2, 3, 4]).buffer,
    iv_contenuto: IV_FINTO,
    dimensioneBytes: 4,
    versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
    dataCreazione: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    syncStatus: 'pending',
    ...dati,
  }
}

function bozza(dati: InputBozzaTest): RecordBozzaCifrata {
  return {
    idUtente: UTENTE,
    payload_cifrato: 'Ym96emE=',
    iv: IV_FINTO,
    versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
    eventiCollegatiIds: [],
    allegatiIds: [],
    dataCreazione: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    syncStatus: 'pending',
    ...dati,
  }
}

function bundleLocale(opzioni: InputBundleTest = {}): RecordBundleChiaveLocale {
  return {
    idUtente: opzioni.idUtente ?? UTENTE,
    bundle: {
      versione: 1,
      versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
      copiaUtente: { dek_wrapped: 'AA==', iv: 'AA==', salt: 'AA==', iterazioni: 600_000 },
      copiaRecovery: { dek_wrapped: 'AA==', iv: 'AA==' },
      creatoIl: '2026-11-01T10:00:00.000Z',
      aggiornatoIl: '2026-11-01T10:00:00.000Z',
    },
    updatedAt: '2026-11-01T10:00:00.000Z',
    syncStatus: 'pending',
  }
}

function sincronizza(opzioni: OpzioniSincronizzaTest) {
  return archivio.sincronizzaConServer({
    idUtente: opzioni.idUtente,
    handler: opzioni.handler,
    forzaRetryImmediato: opzioni.forzaRetryImmediato ?? false,
  })
}

function impostaOnline(valore: boolean) {
  Object.defineProperty(globalThis.navigator, 'onLine', { value: valore, configurable: true })
}

beforeEach(() => {
  contatoreDb++
  archivio = new ArchivioOfflineLocale({ dbName: `pharos_test_${contatoreDb}` })
  impostaOnline(true)
})

afterEach(() => {
  vi.useRealTimers()
  impostaOnline(true)
})

describe('ArchivioOfflineLocale — eventi', () => {

  it('TC-UNIT-300.01 — rimuove data e ora in chiaro dai record locali esistenti durante la migrazione', async () => {
    const dbName = `pharos_legacy_test_${contatoreDb}`
    const dbLegacy = new Dexie(dbName)
    dbLegacy.version(1).stores({
      eventi_diario: 'id, idUtente, idDiario, dataEvento, stato, syncStatus, updatedAt',
    })
    await dbLegacy.table('eventi_diario').put({
      ...evento({ id: 'legacy' }),
      dataEvento: '2026-11-01',
      oraEvento: '10:00',
    })
    dbLegacy.close()

    const archivioAggiornato = new ArchivioOfflineLocale({ dbName })
    const migrato = await archivioAggiornato.ottieniEventoLocale({ id: 'legacy' })

    expect(migrato).not.toHaveProperty('dataEvento')
    expect(migrato).not.toHaveProperty('oraEvento')
  })

  it('TC-UNIT-302.01 — LWW: una versione più vecchia non sovrascrive quella più recente', async () => {
    await archivio.salvaEventoLocale(evento({ id: 'e1', payload_cifrato: 'NUOVO', updatedAt: '2026-11-02T00:00:00.000Z' }))
    await archivio.salvaEventoLocale(evento({ id: 'e1', payload_cifrato: 'VECCHIO', updatedAt: '2026-11-01T00:00:00.000Z' }))
    expect((await archivio.ottieniEventoLocale({ id: 'e1' }))?.payload_cifrato).toBe('NUOVO')
  })

  it('TC-UNIT-300.02 — rimuovere un evento elimina i suoi allegati ma non quelli di altre entità', async () => {
    await archivio.salvaEventoLocale(evento({ id: 'e1' }))
    await archivio.salvaAllegatoLocale(allegato({ id: 'a1', idEntita: 'e1' }))
    await archivio.salvaAllegatoLocale(allegato({ id: 'a2', idEntita: 'e1' }))
    await archivio.salvaAllegatoLocale(allegato({ id: 'a3', idEntita: 'e2' }))
    await archivio.salvaAllegatoLocale(allegato({ id: 'a4', idEntita: 'e1', tipoEntita: 'bozza' }))

    await archivio.rimuoviEventoLocale({ id: 'e1' })

    expect(await archivio.ottieniEventoLocale({ id: 'e1' })).toBeUndefined()
    expect(await archivio.ottieniAllegatoLocale({ id: 'a1' })).toBeUndefined()
    expect(await archivio.ottieniAllegatoLocale({ id: 'a2' })).toBeUndefined()
    expect(await archivio.ottieniAllegatoLocale({ id: 'a3' })).toBeDefined()
    expect(await archivio.ottieniAllegatoLocale({ id: 'a4' })).toBeDefined()
  })
})

describe('ArchivioOfflineLocale — allegati multipli', () => {

  it('TC-UNIT-300.03 — rimuove un singolo allegato', async () => {
    await archivio.salvaAllegatoLocale(allegato({ id: 'a1', idEntita: 'e1' }))
    await archivio.salvaAllegatoLocale(allegato({ id: 'a2', idEntita: 'e1' }))
    await archivio.rimuoviAllegatoLocale({ id: 'a1' })
    expect((await archivio.ottieniAllegatiPerEntita({ idEntita: 'e1', tipoEntita: 'evento' })).map((a) => a.id)).toEqual(['a2'])
  })
})

describe('ArchivioOfflineLocale — bozze', () => {
  it('TC-UNIT-300.04 — salva, elenca (più recente prima) e rilegge le bozze', async () => {
    await archivio.salvaBozzaLocale(bozza({ id: 'b1', updatedAt: '2026-11-01T00:00:00.000Z' }))
    await archivio.salvaBozzaLocale(bozza({ id: 'b2', updatedAt: '2026-11-03T00:00:00.000Z' }))
    await archivio.salvaBozzaLocale(bozza({ id: 'b3', idUtente: ALTRO_UTENTE }))
    expect((await archivio.ottieniBozzeLocale({ idUtente: UTENTE })).map((b) => b.id)).toEqual(['b2', 'b1'])
    expect((await archivio.ottieniBozzaLocale({ id: 'b1' }))?.id).toBe('b1')
  })

  it('TC-UNIT-300.05 — rimuovere una bozza elimina solo i suoi allegati di tipo bozza', async () => {
    await archivio.salvaBozzaLocale(bozza({ id: 'b1' }))
    await archivio.salvaAllegatoLocale(allegato({ id: 'a1', idEntita: 'b1', tipoEntita: 'bozza' }))
    await archivio.salvaAllegatoLocale(allegato({ id: 'a2', idEntita: 'b1', tipoEntita: 'evento' }))
    await archivio.rimuoviBozzaLocale({ id: 'b1' })
    expect(await archivio.ottieniBozzaLocale({ id: 'b1' })).toBeUndefined()
    expect(await archivio.ottieniAllegatoLocale({ id: 'a1' })).toBeUndefined()
    expect(await archivio.ottieniAllegatoLocale({ id: 'a2' })).toBeDefined()
  })
})

describe('ArchivioOfflineLocale — coda di sincronizzazione', () => {

  it('TC-UNIT-301.01 — coalescenza: la stessa entità accodata due volte resta una sola voce', async () => {
    await archivio.accodaSincronizzazione({ idUtente: UTENTE, entityType: 'evento', entityId: 'e1' })
    await archivio.accodaSincronizzazione({ idUtente: UTENTE, entityType: 'evento', entityId: 'e1', operation: 'delete' })
    const coda = await archivio.ottieniCodaSincronizzazione({ idUtente: UTENTE })
    expect(coda).toHaveLength(1)
    expect(coda[0].operation).toBe('delete')
  })

  it('TC-UNIT-301.02 — aggiorna lo stato di sync per ogni tipo di entità', async () => {
    await archivio.salvaBundleChiave(bundleLocale())
    await archivio.salvaAllegatoLocale(allegato({ id: 'a1', idEntita: 'e1' }))
    await archivio.salvaBozzaLocale(bozza({ id: 'b1' }))
    await archivio.accodaSincronizzazione({ idUtente: UTENTE, entityType: 'key_bundle', entityId: UTENTE })
    await archivio.accodaSincronizzazione({ idUtente: UTENTE, entityType: 'allegato', entityId: 'a1' })
    await archivio.accodaSincronizzazione({ idUtente: UTENTE, entityType: 'bozza', entityId: 'b1' })

    await sincronizza({ idUtente: UTENTE, handler: async () => {} })

    expect((await archivio.ottieniBundleChiave({ idUtente: UTENTE }))?.syncStatus).toBe('synced')
    expect((await archivio.ottieniAllegatoLocale({ id: 'a1' }))?.syncStatus).toBe('synced')
    expect((await archivio.ottieniBozzaLocale({ id: 'b1' }))?.syncStatus).toBe('synced')
  })

  it('TC-UNIT-301.03 — errore dell’handler: la voce resta, i tentativi crescono e l’entità va in error', async () => {
    await archivio.salvaEventoLocale(evento({ id: 'e1' }))
    await archivio.accodaSincronizzazione({ idUtente: UTENTE, entityType: 'evento', entityId: 'e1' })

    const esito = await sincronizza({
      idUtente: UTENTE,
      handler: async () => {
        throw new Error('rete assente')
      },
    })

    expect(esito).toEqual({ elaborate: 1, riuscite: 0, fallite: 1, rimanentiInCoda: 1 })
    const [voce] = await archivio.ottieniCodaSincronizzazione({ idUtente: UTENTE })
    expect(voce.attempts).toBe(1)
    expect(voce.lastError).toBe('rete assente')
    expect((await archivio.ottieniEventoLocale({ id: 'e1' }))?.syncStatus).toBe('error')
  })
})

describe('ArchivioOfflineLocale — rubrica offline e pulizia', () => {
  it('TC-UNIT-303.01 — salva la rubrica e la restituisce ordinata per nome', async () => {
    const base = { indirizzo: 'via 1', telefono: '1', email: 'a@b.it', tipologia: 'CAV', aggiornatoIl: '2026-11-01' }
    await archivio.salvaRubricaOffline([
      { id: 's2', nome: 'Zeta', ...base },
      { id: 's1', nome: 'Alfa', ...base },
    ])
    expect((await archivio.ottieniRubricaOffline()).map((s) => s.nome)).toEqual(['Alfa', 'Zeta'])
  })

  it('TC-UNIT-303.02 — pulisciDatiUtente elimina tutto dell’utente e lascia intatto quello degli altri', async () => {
    await archivio.salvaBundleChiave(bundleLocale())
    await archivio.salvaBundleChiave(bundleLocale({ idUtente: ALTRO_UTENTE }))
    await archivio.salvaEventoLocale(evento({ id: 'e1' }))
    await archivio.salvaEventoLocale(evento({ id: 'e2', idUtente: ALTRO_UTENTE }))
    await archivio.salvaAllegatoLocale(allegato({ id: 'a1', idEntita: 'e1' }))
    await archivio.salvaBozzaLocale(bozza({ id: 'b1' }))
    await archivio.accodaSincronizzazione({ idUtente: UTENTE, entityType: 'evento', entityId: 'e1' })
    await archivio.accodaSincronizzazione({ idUtente: ALTRO_UTENTE, entityType: 'evento', entityId: 'e2' })

    await archivio.pulisciDatiUtente({ idUtente: UTENTE })

    expect(await archivio.ottieniBundleChiave({ idUtente: UTENTE })).toBeUndefined()
    expect(await archivio.ottieniEventoLocale({ id: 'e1' })).toBeUndefined()
    expect(await archivio.ottieniAllegatoLocale({ id: 'a1' })).toBeUndefined()
    expect(await archivio.ottieniBozzaLocale({ id: 'b1' })).toBeUndefined()
    expect(await archivio.ottieniCodaSincronizzazione({ idUtente: UTENTE })).toEqual([])
    expect(await archivio.ottieniBundleChiave({ idUtente: ALTRO_UTENTE })).toBeDefined()
    expect(await archivio.ottieniEventoLocale({ id: 'e2' })).toBeDefined()
    expect(await archivio.ottieniCodaSincronizzazione({ idUtente: ALTRO_UTENTE })).toHaveLength(1)
  })
})