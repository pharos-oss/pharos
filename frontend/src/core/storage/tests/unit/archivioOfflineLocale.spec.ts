import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ArchivioOfflineLocale,
  type RecordAllegatoCifrato,
  type RecordBozzaCifrata,
  type RecordBundleChiaveLocale,
  type RecordEventoDiarioCifrato,
  type VoceSyncQueue,
} from '../../archivioOfflineLocale'
import { VERSIONE_ALGORITMO_DIARIO, bytesToBase64 } from '../../../crypto/gestoreCifraturaClient'

// IV finto da 96 bit (12 byte a zero) in Base64
const IV_FINTO = bytesToBase64(new Uint8Array(12))

const UTENTE = 'utente-1'
const ALTRO_UTENTE = 'utente-2'

let contatoreDb = 0
let archivio: ArchivioOfflineLocale

function evento(id: string, extra: Partial<RecordEventoDiarioCifrato> = {}): RecordEventoDiarioCifrato {
  return {
    id,
    idUtente: UTENTE,
    idDiario: 'diario-1',
    dataEvento: '2026-11-01',
    oraEvento: '10:00',
    payload_cifrato: 'Q0lGUkFUTw==',
    iv: IV_FINTO,
    versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
    stato: 'REGISTRATO',
    allegatiIds: [],
    dataCreazione: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    syncStatus: 'pending',
    ...extra,
  }
}

function allegato(id: string, idEntita: string, extra: Partial<RecordAllegatoCifrato> = {}): RecordAllegatoCifrato {
  return {
    id,
    idUtente: UTENTE,
    idEntita,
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
    ...extra,
  }
}

function bozza(id: string, extra: Partial<RecordBozzaCifrata> = {}): RecordBozzaCifrata {
  return {
    id,
    idUtente: UTENTE,
    payload_cifrato: 'Ym96emE=',
    iv: IV_FINTO,
    versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
    eventiCollegatiIds: [],
    allegatiIds: [],
    dataCreazione: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    syncStatus: 'pending',
    ...extra,
  }
}

function bundleLocale(idUtente = UTENTE): RecordBundleChiaveLocale {
  return {
    idUtente,
    bundle: {
      versione: 1,
      versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
      copiaPassphrase: { dek_wrapped: 'AA==', iv: 'AA==', salt: 'AA==', iterazioni: 600_000 },
      copiaRecovery: { dek_wrapped: 'AA==', iv: 'AA==' },
      creatoIl: '2026-11-01T10:00:00.000Z',
      aggiornatoIl: '2026-11-01T10:00:00.000Z',
    },
    updatedAt: '2026-11-01T10:00:00.000Z',
    syncStatus: 'pending',
  }
}

function impostaOnline(valore: boolean) {
  Object.defineProperty(globalThis.navigator, 'onLine', { value: valore, configurable: true })
}

beforeEach(() => {
  contatoreDb++
  archivio = new ArchivioOfflineLocale(`pharos_test_${contatoreDb}`)
  impostaOnline(true)
})

afterEach(() => {
  vi.useRealTimers()
  impostaOnline(true)
})

describe('ArchivioOfflineLocale — bundle chiave', () => {
  it('salva e rilegge il bundle wrapped', async () => {
    await archivio.salvaBundleChiave(bundleLocale())
    expect((await archivio.ottieniBundleChiave(UTENTE))?.bundle.versione).toBe(1)
  })

  it('restituisce undefined se l’utente non ha un bundle', async () => {
    expect(await archivio.ottieniBundleChiave('inesistente')).toBeUndefined()
  })

  it('sovrascrive il bundle (cambio passphrase)', async () => {
    await archivio.salvaBundleChiave(bundleLocale())
    const nuovo = { ...bundleLocale(), updatedAt: '2026-12-01T00:00:00.000Z' }
    await archivio.salvaBundleChiave(nuovo)
    expect((await archivio.ottieniBundleChiave(UTENTE))?.updatedAt).toBe('2026-12-01T00:00:00.000Z')
  })
})

describe('ArchivioOfflineLocale — eventi', () => {
  it('salva e rilegge un evento cifrato', async () => {
    await archivio.salvaEventoLocale(evento('e1'))
    expect((await archivio.ottieniEventoLocale('e1'))?.payload_cifrato).toBe('Q0lGUkFUTw==')
  })

  it('elenca solo gli eventi dell’utente, dal più recente', async () => {
    await archivio.salvaEventoLocale(evento('e1', { dataEvento: '2026-10-01' }))
    await archivio.salvaEventoLocale(evento('e2', { dataEvento: '2026-11-01' }))
    await archivio.salvaEventoLocale(evento('e3', { idUtente: ALTRO_UTENTE }))
    const lista = await archivio.ottieniEventiLocale(UTENTE)
    expect(lista.map((e) => e.id)).toEqual(['e2', 'e1'])
  })

  it('LWW: una versione più vecchia non sovrascrive quella più recente', async () => {
    await archivio.salvaEventoLocale(evento('e1', { payload_cifrato: 'NUOVO', updatedAt: '2026-11-02T00:00:00.000Z' }))
    await archivio.salvaEventoLocale(evento('e1', { payload_cifrato: 'VECCHIO', updatedAt: '2026-11-01T00:00:00.000Z' }))
    expect((await archivio.ottieniEventoLocale('e1'))?.payload_cifrato).toBe('NUOVO')
  })

  it('LWW: una versione più recente sovrascrive; a parità di timestamp vince l’ultima scrittura', async () => {
    await archivio.salvaEventoLocale(evento('e1', { payload_cifrato: 'A' }))
    await archivio.salvaEventoLocale(evento('e1', { payload_cifrato: 'B' }))
    expect((await archivio.ottieniEventoLocale('e1'))?.payload_cifrato).toBe('B')
    await archivio.salvaEventoLocale(evento('e1', { payload_cifrato: 'C', updatedAt: '2026-12-01T00:00:00.000Z' }))
    expect((await archivio.ottieniEventoLocale('e1'))?.payload_cifrato).toBe('C')
  })

  it('rimuovere un evento elimina i suoi allegati ma non quelli di altre entità', async () => {
    await archivio.salvaEventoLocale(evento('e1'))
    await archivio.salvaAllegatoLocale(allegato('a1', 'e1'))
    await archivio.salvaAllegatoLocale(allegato('a2', 'e1'))
    await archivio.salvaAllegatoLocale(allegato('a3', 'e2'))
    await archivio.salvaAllegatoLocale(allegato('a4', 'e1', { tipoEntita: 'bozza' }))

    await archivio.rimuoviEventoLocale('e1')

    expect(await archivio.ottieniEventoLocale('e1')).toBeUndefined()
    expect(await archivio.ottieniAllegatoLocale('a1')).toBeUndefined()
    expect(await archivio.ottieniAllegatoLocale('a2')).toBeUndefined()
    expect(await archivio.ottieniAllegatoLocale('a3')).toBeDefined()
    expect(await archivio.ottieniAllegatoLocale('a4')).toBeDefined()
  })

  it('rimuovere un evento inesistente non lancia errori', async () => {
    await expect(archivio.rimuoviEventoLocale('non-esiste')).resolves.toBeUndefined()
  })
})

describe('ArchivioOfflineLocale — allegati multipli', () => {
  it('salva più allegati e li recupera per entità e tipo', async () => {
    await archivio.salvaAllegatoLocale(allegato('a1', 'e1'))
    await archivio.salvaAllegatoLocale(allegato('a2', 'e1'))
    await archivio.salvaAllegatoLocale(allegato('a3', 'e1'))
    await archivio.salvaAllegatoLocale(allegato('a4', 'e2'))

    const lista = await archivio.ottieniAllegatiPerEntita('e1', 'evento')
    expect(lista.map((a) => a.id).sort()).toEqual(['a1', 'a2', 'a3'])
    expect(await archivio.ottieniAllegatiPerEntita('e1', 'bozza')).toEqual([])
  })

  it('conserva il contenuto binario cifrato byte per byte', async () => {
    const binario = new Uint8Array([9, 8, 7, 6, 5]).buffer
    await archivio.salvaAllegatoLocale(allegato('a1', 'e1', { contenuto_cifrato: binario, dimensioneBytes: 5 }))
    const letto = await archivio.ottieniAllegatoLocale('a1')
    expect(Array.from(new Uint8Array(letto!.contenuto_cifrato))).toEqual([9, 8, 7, 6, 5])
  })

  it('LWW anche sugli allegati', async () => {
    await archivio.salvaAllegatoLocale(allegato('a1', 'e1', { dimensioneBytes: 10, updatedAt: '2026-11-05T00:00:00.000Z' }))
    await archivio.salvaAllegatoLocale(allegato('a1', 'e1', { dimensioneBytes: 1, updatedAt: '2026-11-01T00:00:00.000Z' }))
    expect((await archivio.ottieniAllegatoLocale('a1'))?.dimensioneBytes).toBe(10)
  })

  it('rimuove un singolo allegato', async () => {
    await archivio.salvaAllegatoLocale(allegato('a1', 'e1'))
    await archivio.salvaAllegatoLocale(allegato('a2', 'e1'))
    await archivio.rimuoviAllegatoLocale('a1')
    expect((await archivio.ottieniAllegatiPerEntita('e1', 'evento')).map((a) => a.id)).toEqual(['a2'])
  })

  it('i record non contengono nomi file o mime type in chiaro', async () => {
    await archivio.salvaAllegatoLocale(allegato('a1', 'e1'))
    const chiavi = Object.keys((await archivio.ottieniAllegatoLocale('a1'))!)
    expect(chiavi).not.toContain('nomeFile')
    expect(chiavi).not.toContain('mimeType')
  })
})

describe('ArchivioOfflineLocale — bozze', () => {
  it('salva, elenca (più recente prima) e rilegge le bozze', async () => {
    await archivio.salvaBozzaLocale(bozza('b1', { updatedAt: '2026-11-01T00:00:00.000Z' }))
    await archivio.salvaBozzaLocale(bozza('b2', { updatedAt: '2026-11-03T00:00:00.000Z' }))
    await archivio.salvaBozzaLocale(bozza('b3', { idUtente: ALTRO_UTENTE }))
    expect((await archivio.ottieniBozzeLocale(UTENTE)).map((b) => b.id)).toEqual(['b2', 'b1'])
    expect((await archivio.ottieniBozzaLocale('b1'))?.id).toBe('b1')
  })

  it('LWW sulle bozze', async () => {
    await archivio.salvaBozzaLocale(bozza('b1', { payload_cifrato: 'NUOVA', updatedAt: '2026-11-02T00:00:00.000Z' }))
    await archivio.salvaBozzaLocale(bozza('b1', { payload_cifrato: 'VECCHIA', updatedAt: '2026-11-01T00:00:00.000Z' }))
    expect((await archivio.ottieniBozzaLocale('b1'))?.payload_cifrato).toBe('NUOVA')
  })

  it('rimuovere una bozza elimina solo i suoi allegati di tipo bozza', async () => {
    await archivio.salvaBozzaLocale(bozza('b1'))
    await archivio.salvaAllegatoLocale(allegato('a1', 'b1', { tipoEntita: 'bozza' }))
    await archivio.salvaAllegatoLocale(allegato('a2', 'b1', { tipoEntita: 'evento' }))
    await archivio.rimuoviBozzaLocale('b1')
    expect(await archivio.ottieniBozzaLocale('b1')).toBeUndefined()
    expect(await archivio.ottieniAllegatoLocale('a1')).toBeUndefined()
    expect(await archivio.ottieniAllegatoLocale('a2')).toBeDefined()
  })
})

describe('ArchivioOfflineLocale — coda di sincronizzazione', () => {
  it('accoda in ordine FIFO', async () => {
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e1')
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e2')
    await archivio.accodaSincronizzazione(UTENTE, 'allegato', 'a1')
    const coda = await archivio.ottieniCodaSincronizzazione(UTENTE)
    expect(coda.map((v) => v.entityId)).toEqual(['e1', 'e2', 'a1'])
    expect(coda.every((v) => v.attempts === 0 && v.operation === 'upsert')).toBe(true)
  })

  it('coalescenza: la stessa entità accodata due volte resta una sola voce', async () => {
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e1')
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e1', 'delete')
    const coda = await archivio.ottieniCodaSincronizzazione(UTENTE)
    expect(coda).toHaveLength(1)
    expect(coda[0].operation).toBe('delete')
  })

  it('la coalescenza distingue tipo entità e utente', async () => {
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'x')
    await archivio.accodaSincronizzazione(UTENTE, 'allegato', 'x')
    await archivio.accodaSincronizzazione(ALTRO_UTENTE, 'evento', 'x')
    expect(await archivio.ottieniCodaSincronizzazione(UTENTE)).toHaveLength(2)
    expect(await archivio.ottieniCodaSincronizzazione(ALTRO_UTENTE)).toHaveLength(1)
  })

  it('sincronizza in ordine, svuota la coda e marca le entità come synced', async () => {
    await archivio.salvaEventoLocale(evento('e1'))
    await archivio.salvaEventoLocale(evento('e2'))
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e1')
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e2')

    const ordine: string[] = []
    const esito = await archivio.sincronizzaConServer(UTENTE, async (v) => {
      ordine.push(v.entityId)
    })

    expect(ordine).toEqual(['e1', 'e2'])
    expect(esito).toEqual({ elaborate: 2, riuscite: 2, fallite: 0, rimanentiInCoda: 0 })
    expect((await archivio.ottieniEventoLocale('e1'))?.syncStatus).toBe('synced')
    expect((await archivio.ottieniEventoLocale('e2'))?.syncStatus).toBe('synced')
  })

  it('aggiorna lo stato di sync per ogni tipo di entità', async () => {
    await archivio.salvaBundleChiave(bundleLocale())
    await archivio.salvaAllegatoLocale(allegato('a1', 'e1'))
    await archivio.salvaBozzaLocale(bozza('b1'))
    await archivio.accodaSincronizzazione(UTENTE, 'key_bundle', UTENTE)
    await archivio.accodaSincronizzazione(UTENTE, 'allegato', 'a1')
    await archivio.accodaSincronizzazione(UTENTE, 'bozza', 'b1')

    await archivio.sincronizzaConServer(UTENTE, async () => {})

    expect((await archivio.ottieniBundleChiave(UTENTE))?.syncStatus).toBe('synced')
    expect((await archivio.ottieniAllegatoLocale('a1'))?.syncStatus).toBe('synced')
    expect((await archivio.ottieniBozzaLocale('b1'))?.syncStatus).toBe('synced')
  })

  it('offline: non chiama l’handler e conserva tutta la coda', async () => {
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e1')
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e2')
    impostaOnline(false)
    const handler = vi.fn(async () => {})

    const esito = await archivio.sincronizzaConServer(UTENTE, handler)

    expect(handler).not.toHaveBeenCalled()
    expect(esito).toEqual({ elaborate: 0, riuscite: 0, fallite: 0, rimanentiInCoda: 2 })
  })

  it('ritorno online: la coda accumulata offline viene sincronizzata', async () => {
    await archivio.salvaEventoLocale(evento('e1'))
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e1')
    impostaOnline(false)
    await archivio.sincronizzaConServer(UTENTE, async () => {})
    impostaOnline(true)
    const esito = await archivio.sincronizzaConServer(UTENTE, async () => {})
    expect(esito.riuscite).toBe(1)
    expect(esito.rimanentiInCoda).toBe(0)
  })

  it('errore dell’handler: la voce resta, i tentativi crescono e l’entità va in error', async () => {
    await archivio.salvaEventoLocale(evento('e1'))
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e1')

    const esito = await archivio.sincronizzaConServer(UTENTE, async () => {
      throw new Error('rete assente')
    })

    expect(esito).toEqual({ elaborate: 1, riuscite: 0, fallite: 1, rimanentiInCoda: 1 })
    const [voce] = await archivio.ottieniCodaSincronizzazione(UTENTE)
    expect(voce.attempts).toBe(1)
    expect(voce.lastError).toBe('rete assente')
    expect((await archivio.ottieniEventoLocale('e1'))?.syncStatus).toBe('error')
  })

  it('un errore non blocca le voci successive', async () => {
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e1')
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e2')
    const esito = await archivio.sincronizzaConServer(UTENTE, async (v) => {
      if (v.entityId === 'e1') throw new Error('boom')
    })
    expect(esito).toMatchObject({ elaborate: 2, riuscite: 1, fallite: 1, rimanentiInCoda: 1 })
  })

  it('backoff esponenziale: 2s, 4s, 8s…', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-01T10:00:00.000Z'))
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e1')
    const fallisce = async () => {
      throw new Error('x')
    }
    const t0 = Date.now()

    await archivio.sincronizzaConServer(UTENTE, fallisce)
    let [voce] = await archivio.ottieniCodaSincronizzazione(UTENTE)
    expect(voce.nextRetryAt - t0).toBe(2_000)

    await archivio.sincronizzaConServer(UTENTE, fallisce, true)
    ;[voce] = await archivio.ottieniCodaSincronizzazione(UTENTE)
    expect(voce.attempts).toBe(2)
    expect(voce.nextRetryAt - Date.now()).toBe(4_000)

    await archivio.sincronizzaConServer(UTENTE, fallisce, true)
    ;[voce] = await archivio.ottieniCodaSincronizzazione(UTENTE)
    expect(voce.nextRetryAt - Date.now()).toBe(8_000)
  })

  it('il backoff non supera 5 minuti', async () => {
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e1')
    const fallisce = async () => {
      throw new Error('x')
    }
    for (let i = 0; i < 12; i++) {
      await archivio.sincronizzaConServer(UTENTE, fallisce, true)
    }
    const [voce] = await archivio.ottieniCodaSincronizzazione(UTENTE)
    expect(voce.attempts).toBe(12)
    expect(voce.nextRetryAt - Date.now()).toBeLessThanOrEqual(300_000)
    expect(voce.nextRetryAt - Date.now()).toBeGreaterThan(290_000)
  })

  it('le voci con retry futuro vengono saltate, salvo forzaRetryImmediato', async () => {
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e1')
    await archivio.sincronizzaConServer(UTENTE, async () => {
      throw new Error('x')
    })

    const handler = vi.fn(async () => {})
    const normale = await archivio.sincronizzaConServer(UTENTE, handler)
    expect(handler).not.toHaveBeenCalled()
    expect(normale).toMatchObject({ elaborate: 0, rimanentiInCoda: 1 })

    const forzato = await archivio.sincronizzaConServer(UTENTE, handler, true)
    expect(handler).toHaveBeenCalledTimes(1)
    expect(forzato).toMatchObject({ riuscite: 1, rimanentiInCoda: 0 })
  })

  it('l’handler riceve la voce completa', async () => {
    await archivio.accodaSincronizzazione(UTENTE, 'allegato', 'a1', 'delete')
    let ricevuta: VoceSyncQueue | undefined
    await archivio.sincronizzaConServer(UTENTE, async (v) => {
      ricevuta = v
    })
    expect(ricevuta).toMatchObject({ idUtente: UTENTE, entityType: 'allegato', entityId: 'a1', operation: 'delete' })
  })

  it('non elabora la coda di altri utenti', async () => {
    await archivio.accodaSincronizzazione(ALTRO_UTENTE, 'evento', 'e9')
    const handler = vi.fn(async () => {})
    const esito = await archivio.sincronizzaConServer(UTENTE, handler)
    expect(handler).not.toHaveBeenCalled()
    expect(esito.elaborate).toBe(0)
  })

  it('sincronizzare una entità già rimossa localmente non lancia errori', async () => {
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'fantasma', 'delete')
    const esito = await archivio.sincronizzaConServer(UTENTE, async () => {})
    expect(esito.riuscite).toBe(1)
  })
})

describe('ArchivioOfflineLocale — rubrica offline e pulizia', () => {
  it('salva la rubrica e la restituisce ordinata per nome', async () => {
    const base = { indirizzo: 'via 1', telefono: '1', email: 'a@b.it', tipologia: 'CAV', aggiornatoIl: '2026-11-01' }
    await archivio.salvaRubricaOffline([
      { id: 's2', nome: 'Zeta', ...base },
      { id: 's1', nome: 'Alfa', ...base },
    ])
    expect((await archivio.ottieniRubricaOffline()).map((s) => s.nome)).toEqual(['Alfa', 'Zeta'])
  })

  it('la rubrica è vuota senza dati', async () => {
    expect(await archivio.ottieniRubricaOffline()).toEqual([])
  })

  it('pulisciDatiUtente elimina tutto dell’utente e lascia intatto quello degli altri', async () => {
    await archivio.salvaBundleChiave(bundleLocale())
    await archivio.salvaBundleChiave(bundleLocale(ALTRO_UTENTE))
    await archivio.salvaEventoLocale(evento('e1'))
    await archivio.salvaEventoLocale(evento('e2', { idUtente: ALTRO_UTENTE }))
    await archivio.salvaAllegatoLocale(allegato('a1', 'e1'))
    await archivio.salvaBozzaLocale(bozza('b1'))
    await archivio.accodaSincronizzazione(UTENTE, 'evento', 'e1')
    await archivio.accodaSincronizzazione(ALTRO_UTENTE, 'evento', 'e2')

    await archivio.pulisciDatiUtente(UTENTE)

    expect(await archivio.ottieniBundleChiave(UTENTE)).toBeUndefined()
    expect(await archivio.ottieniEventoLocale('e1')).toBeUndefined()
    expect(await archivio.ottieniAllegatoLocale('a1')).toBeUndefined()
    expect(await archivio.ottieniBozzaLocale('b1')).toBeUndefined()
    expect(await archivio.ottieniCodaSincronizzazione(UTENTE)).toEqual([])
    expect(await archivio.ottieniBundleChiave(ALTRO_UTENTE)).toBeDefined()
    expect(await archivio.ottieniEventoLocale('e2')).toBeDefined()
    expect(await archivio.ottieniCodaSincronizzazione(ALTRO_UTENTE)).toHaveLength(1)
  })
})
