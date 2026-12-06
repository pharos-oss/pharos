import Dexie, { type Table } from 'dexie'
import type {
  BundleChiaveDiario,
  VERSIONE_ALGORITMO_DIARIO,
} from '../crypto/gestoreCifraturaClient'

/**
 * ArchivioOfflineLocale — Persistenza locale cifrata su IndexedDB (Dexie.js).
 *
 * Conformità ADR-002 (§4.6) e CD_02_01:
 * - Contiene ESCLUSIVAMENTE record già cifrati (nessun testo in chiaro, nessun nome file originale).
 * - Gestisce una coda FIFO `sync_queue` con retry a backoff esponenziale e strategia LWW
 *   (Last-Write-Wins basata su `updatedAt`) per l'operatività offline-first (RNF_A_03).
 */

export type StatoSincronizzazione = 'pending' | 'synced' | 'error'
export type StatoEventoDiario = 'REGISTRATO' | 'ALLEGATO_A_SEGNALAZIONE' | 'INVIATO'
export type TipoEntitaAllegato = 'evento' | 'bozza'
export type TipoEntitaSync = 'key_bundle' | 'evento' | 'allegato' | 'bozza'
export type OperazioneSync = 'upsert' | 'delete'

export interface RecordBundleChiaveLocale {
  idUtente: string
  bundle: BundleChiaveDiario
  updatedAt: string // ISO-8601 UTC (LWW)
  syncStatus: StatoSincronizzazione
}

export interface RecordEventoDiarioCifrato {
  id: string // UUIDv4
  idUtente: string
  idDiario: string
  dataEvento: string // YYYY-MM-DD
  oraEvento: string // HH:mm
  payload_cifrato: string // Base64 AES-256-GCM
  iv: string // Base64 96 bit
  versione_algoritmo: typeof VERSIONE_ALGORITMO_DIARIO
  stato: StatoEventoDiario
  allegatiIds: string[] // UUID opachi
  dataCreazione: string // ISO-8601 UTC
  updatedAt: string // ISO-8601 UTC (LWW)
  syncStatus: StatoSincronizzazione
}

export interface RecordAllegatoCifrato {
  id: string // UUIDv4 opaco (usato anche come path remoto su Storage)
  idUtente: string
  idEntita: string // id EventoDiario o id Bozza
  tipoEntita: TipoEntitaAllegato
  /** Metadati sensibili cifrati (nomeFile originale, mimeType) in JSON cifrato AES-256-GCM */
  metadati_cifrati: string // Base64
  iv_metadati: string // Base64 96 bit
  /** Contenuto binario del file cifrato AES-256-GCM con IV dedicato */
  contenuto_cifrato: ArrayBuffer
  iv_contenuto: string // Base64 96 bit
  dimensioneBytes: number
  versione_algoritmo: typeof VERSIONE_ALGORITMO_DIARIO
  dataCreazione: string // ISO-8601 UTC
  updatedAt: string // ISO-8601 UTC (LWW)
  syncStatus: StatoSincronizzazione
}

export interface RecordBozzaCifrata {
  id: string // UUIDv4
  idUtente: string
  /** Contenuto completo della bozza cifrato con DEK_Diario (inaccessibile al CDF) */
  payload_cifrato: string // Base64 AES-256-GCM
  iv: string // Base64 96 bit
  versione_algoritmo: typeof VERSIONE_ALGORITMO_DIARIO
  eventiCollegatiIds: string[]
  allegatiIds: string[]
  dataCreazione: string // ISO-8601 UTC
  updatedAt: string // ISO-8601 UTC (LWW)
  syncStatus: StatoSincronizzazione
}

export interface VoceSyncQueue {
  queueId?: number // Auto-increment FIFO
  idUtente: string
  entityType: TipoEntitaSync
  entityId: string
  operation: OperazioneSync
  attempts: number
  nextRetryAt: number // Epoch ms per backoff esponenziale
  createdAt: string // ISO-8601 UTC
  lastError?: string
}

export interface ServizioTerritorialeLocale {
  id: string
  nome: string
  indirizzo: string
  telefono: string
  email: string
  tipologia: string
  aggiornatoIl: string
}

export type SyncHandler = (voce: VoceSyncQueue) => Promise<void>

export interface RisultatoSincronizzazione {
  elaborate: number
  riuscite: number
  fallite: number
  rimanentiInCoda: number
}

const BACKOFF_BASE_MS = 2_000
const BACKOFF_MAX_MS = 300_000 // 5 minuti

class PharosOfflineDB extends Dexie {
  diario_key_bundle!: Table<RecordBundleChiaveLocale, string>
  eventi_diario!: Table<RecordEventoDiarioCifrato, string>
  allegati_diario!: Table<RecordAllegatoCifrato, string>
  bozze_segnalazione!: Table<RecordBozzaCifrata, string>
  sync_queue!: Table<VoceSyncQueue, number>
  servizi_territoriali!: Table<ServizioTerritorialeLocale, string>

  constructor(dbName = 'pharos_archivio_offline_v1') {
    super(dbName)
    this.version(1).stores({
      diario_key_bundle: 'idUtente, syncStatus, updatedAt',
      eventi_diario: 'id, idUtente, idDiario, dataEvento, stato, syncStatus, updatedAt',
      allegati_diario: 'id, idUtente, idEntita, tipoEntita, syncStatus, updatedAt',
      bozze_segnalazione: 'id, idUtente, syncStatus, updatedAt',
      sync_queue: '++queueId, idUtente, entityType, entityId, nextRetryAt',
      servizi_territoriali: 'id, tipologia, nome',
    })
  }
}

export class ArchivioOfflineLocale {
  private readonly db: PharosOfflineDB

  constructor(dbName?: string) {
    this.db = new PharosOfflineDB(dbName)
  }

  // --- Bundle chiave wrapped (solo copia cifrata, mai DEK in chiaro) ---

  async salvaBundleChiave(record: RecordBundleChiaveLocale): Promise<void> {
    await this.db.diario_key_bundle.put(record)
  }

  async ottieniBundleChiave(idUtente: string): Promise<RecordBundleChiaveLocale | undefined> {
    return this.db.diario_key_bundle.get(idUtente)
  }

  // --- Eventi Diario (solo cifrati) ---

  async salvaEventoLocale(record: RecordEventoDiarioCifrato): Promise<void> {
    const esistente = await this.db.eventi_diario.get(record.id)
    // Last-Write-Wins (LWW): evita sovrascritture con versioni più vecchie
    if (esistente && esistente.updatedAt > record.updatedAt) {
      return
    }
    await this.db.eventi_diario.put(record)
  }

  async ottieniEventoLocale(idEvento: string): Promise<RecordEventoDiarioCifrato | undefined> {
    return this.db.eventi_diario.get(idEvento)
  }

  async ottieniEventiLocale(idUtente: string): Promise<RecordEventoDiarioCifrato[]> {
    return this.db.eventi_diario
      .where('idUtente')
      .equals(idUtente)
      .reverse()
      .sortBy('dataEvento')
  }

  async rimuoviEventoLocale(idEvento: string): Promise<void> {
    await this.db.transaction('rw', this.db.eventi_diario, this.db.allegati_diario, async () => {
      await this.db.eventi_diario.delete(idEvento)
      await this.db.allegati_diario
        .where('idEntita')
        .equals(idEvento)
        .and((a) => a.tipoEntita === 'evento')
        .delete()
    })
  }

  // --- Allegati (solo binari e metadati cifrati) ---

  async salvaAllegatoLocale(record: RecordAllegatoCifrato): Promise<void> {
    const esistente = await this.db.allegati_diario.get(record.id)
    if (esistente && esistente.updatedAt > record.updatedAt) {
      return
    }
    await this.db.allegati_diario.put(record)
  }

  async ottieniAllegatoLocale(idAllegato: string): Promise<RecordAllegatoCifrato | undefined> {
    return this.db.allegati_diario.get(idAllegato)
  }

  async ottieniAllegatiPerEntita(
    idEntita: string,
    tipoEntita: TipoEntitaAllegato
  ): Promise<RecordAllegatoCifrato[]> {
    return this.db.allegati_diario
      .where('idEntita')
      .equals(idEntita)
      .and((a) => a.tipoEntita === tipoEntita)
      .toArray()
  }

  async rimuoviAllegatoLocale(idAllegato: string): Promise<void> {
    await this.db.allegati_diario.delete(idAllegato)
  }

  // --- Bozze di Segnalazione (solo cifrate con DEK_Diario) ---

  async salvaBozzaLocale(record: RecordBozzaCifrata): Promise<void> {
    const esistente = await this.db.bozze_segnalazione.get(record.id)
    if (esistente && esistente.updatedAt > record.updatedAt) {
      return
    }
    await this.db.bozze_segnalazione.put(record)
  }

  async ottieniBozzaLocale(idBozza: string): Promise<RecordBozzaCifrata | undefined> {
    return this.db.bozze_segnalazione.get(idBozza)
  }

  async ottieniBozzeLocale(idUtente: string): Promise<RecordBozzaCifrata[]> {
    return this.db.bozze_segnalazione
      .where('idUtente')
      .equals(idUtente)
      .reverse()
      .sortBy('updatedAt')
  }

  async rimuoviBozzaLocale(idBozza: string): Promise<void> {
    await this.db.transaction(
      'rw',
      this.db.bozze_segnalazione,
      this.db.allegati_diario,
      async () => {
        await this.db.bozze_segnalazione.delete(idBozza)
        await this.db.allegati_diario
          .where('idEntita')
          .equals(idBozza)
          .and((a) => a.tipoEntita === 'bozza')
          .delete()
      }
    )
  }

  // --- Coda FIFO di sincronizzazione con backoff esponenziale ---

  async accodaSincronizzazione(
    idUtente: string,
    entityType: TipoEntitaSync,
    entityId: string,
    operation: OperazioneSync = 'upsert'
  ): Promise<number> {
    // Coalescenza: se esiste già una voce pendente per la stessa entità, sostituisce mantenendo ordine
    const esistenti = await this.db.sync_queue
      .where('entityId')
      .equals(entityId)
      .and((v) => v.entityType === entityType && v.idUtente === idUtente)
      .toArray()

    if (esistenti.length > 0) {
      const idsDaRimuovere = esistenti
        .map((v) => v.queueId)
        .filter((id): id is number => id !== undefined)
      await this.db.sync_queue.bulkDelete(idsDaRimuovere)
    }

    return this.db.sync_queue.add({
      idUtente,
      entityType,
      entityId,
      operation,
      attempts: 0,
      nextRetryAt: Date.now(),
      createdAt: new Date().toISOString(),
    })
  }

  async ottieniCodaSincronizzazione(idUtente: string): Promise<VoceSyncQueue[]> {
    return this.db.sync_queue
      .where('idUtente')
      .equals(idUtente)
      .sortBy('queueId')
  }

  /**
   * Processa in ordine FIFO le voci pronte della `sync_queue`.
   * In caso di errore di rete/server, applica backoff esponenziale senza perdere la voce.
   */
  async sincronizzaConServer(
    idUtente: string,
    handler: SyncHandler,
    forzaRetryImmediato = false
  ): Promise<RisultatoSincronizzazione> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const rimanenti = await this.db.sync_queue.where('idUtente').equals(idUtente).count()
      return { elaborate: 0, riuscite: 0, fallite: 0, rimanentiInCoda: rimanenti }
    }

    const coda = await this.ottieniCodaSincronizzazione(idUtente)
    const now = Date.now()
    let elaborate = 0
    let riuscite = 0
    let fallite = 0

    for (const voce of coda) {
      if (!forzaRetryImmediato && voce.nextRetryAt > now) {
        continue
      }

      elaborate++
      try {
        await handler(voce)
        if (voce.queueId !== undefined) {
          await this.db.sync_queue.delete(voce.queueId)
        }
        await this.aggiornaStatoSyncEntita(voce.entityType, voce.entityId, 'synced')
        riuscite++
      } catch (err) {
        fallite++
        const nuoviTentativi = voce.attempts + 1
        const delay = Math.min(BACKOFF_BASE_MS * Math.pow(2, nuoviTentativi - 1), BACKOFF_MAX_MS)
        if (voce.queueId !== undefined) {
          await this.db.sync_queue.update(voce.queueId, {
            attempts: nuoviTentativi,
            nextRetryAt: Date.now() + delay,
            lastError: err instanceof Error ? err.message : String(err),
          })
        }
        await this.aggiornaStatoSyncEntita(voce.entityType, voce.entityId, 'error')
      }
    }

    const rimanentiInCoda = await this.db.sync_queue.where('idUtente').equals(idUtente).count()
    return { elaborate, riuscite, fallite, rimanentiInCoda }
  }

  // --- Rubrica Servizi Territoriali offline (CD_02_01 / RNF_A_03) ---

  async salvaRubricaOffline(servizi: ServizioTerritorialeLocale[]): Promise<void> {
    await this.db.servizi_territoriali.bulkPut(servizi)
  }

  async ottieniRubricaOffline(): Promise<ServizioTerritorialeLocale[]> {
    return this.db.servizi_territoriali.orderBy('nome').toArray()
  }

  /**
   * Pulisce i dati locali di un utente (es. su eliminazione account).
   * Nota: il Panic Button NON cancella IndexedDB perché i record sono già cifrati a riposo (ADR-002 §4.6).
   */
  async pulisciDatiUtente(idUtente: string): Promise<void> {
    await this.db.transaction(
      'rw',
      [
        this.db.diario_key_bundle,
        this.db.eventi_diario,
        this.db.allegati_diario,
        this.db.bozze_segnalazione,
        this.db.sync_queue,
      ],
      async () => {
        await this.db.diario_key_bundle.where('idUtente').equals(idUtente).delete()
        await this.db.eventi_diario.where('idUtente').equals(idUtente).delete()
        await this.db.allegati_diario.where('idUtente').equals(idUtente).delete()
        await this.db.bozze_segnalazione.where('idUtente').equals(idUtente).delete()
        await this.db.sync_queue.where('idUtente').equals(idUtente).delete()
      }
    )
  }

  private async aggiornaStatoSyncEntita(
    entityType: TipoEntitaSync,
    entityId: string,
    stato: StatoSincronizzazione
  ): Promise<void> {
    switch (entityType) {
      case 'key_bundle':
        await this.db.diario_key_bundle.update(entityId, { syncStatus: stato })
        break
      case 'evento':
        await this.db.eventi_diario.update(entityId, { syncStatus: stato })
        break
      case 'allegato':
        await this.db.allegati_diario.update(entityId, { syncStatus: stato })
        break
      case 'bozza':
        await this.db.bozze_segnalazione.update(entityId, { syncStatus: stato })
        break
    }
  }
}

export const archivioOfflineLocale = new ArchivioOfflineLocale()
