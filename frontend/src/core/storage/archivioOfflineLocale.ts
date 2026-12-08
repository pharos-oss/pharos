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

export interface OpzioniArchivioLocale {
  dbName?: string
}

export interface RiferimentoUtente {
  idUtente: string
}

export interface RiferimentoRecord {
  id: string
}

export interface FiltroAllegatiEntita {
  idEntita: string
  tipoEntita: TipoEntitaAllegato
}

export interface RichiestaAccodamentoSync {
  idUtente: string
  entityType: TipoEntitaSync
  entityId: string
  operation?: OperazioneSync
}

export interface OpzioniSincronizzazione {
  idUtente: string
  handler: SyncHandler
  forzaRetryImmediato?: boolean
  tipiEntita?: TipoEntitaSync[]
}

export interface AggiornamentoStatoSync {
  entityType: TipoEntitaSync
  entityId: string
  stato: StatoSincronizzazione
}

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
  /** Campi opzionali aggiunti per la rubrica (RF_GU_11): le copie salvate in precedenza non li hanno. */
  descrizione?: string
  url?: string
  ambito?: string
}

export type SyncHandler = (voce: VoceSyncQueue) => Promise<void>

export interface RisultatoSincronizzazione {
  elaborate: number
  riuscite: number
  fallite: number
  rimanentiInCoda: number
}

interface ParametriSalvataggioLww<T extends { id: string; updatedAt: string }> {
  table: Table<T, string>
  record: T
}

interface ParametriElaborazioneVoce {
  voce: VoceSyncQueue
  handler: SyncHandler
}

interface ParametriRimozioneEntitaConAllegati<T> {
  table: Table<T, string>
  idEntita: string
  tipoEntita: TipoEntitaAllegato
}

const BACKOFF_BASE_MS = 2_000
const BACKOFF_MAX_MS = 300_000 // 5 minuti
const DEFAULT_DB_NAME = 'pharos_archivio_offline_v1'

class PharosOfflineDB extends Dexie {
  diario_key_bundle!: Table<RecordBundleChiaveLocale, string>
  eventi_diario!: Table<RecordEventoDiarioCifrato, string>
  allegati_diario!: Table<RecordAllegatoCifrato, string>
  bozze_segnalazione!: Table<RecordBozzaCifrata, string>
  sync_queue!: Table<VoceSyncQueue, number>
  servizi_territoriali!: Table<ServizioTerritorialeLocale, string>

  constructor(opzioni: OpzioniArchivioLocale = {}) {
    super(opzioni.dbName ?? DEFAULT_DB_NAME)
    this.version(1).stores({
      diario_key_bundle: 'idUtente, syncStatus, updatedAt',
      eventi_diario: 'id, idUtente, idDiario, dataEvento, stato, syncStatus, updatedAt',
      allegati_diario: 'id, idUtente, idEntita, tipoEntita, syncStatus, updatedAt',
      bozze_segnalazione: 'id, idUtente, syncStatus, updatedAt',
      sync_queue: '++queueId, idUtente, entityType, entityId, nextRetryAt',
      servizi_territoriali: 'id, tipologia, nome',
    })
    this.version(2)
      .stores({
        diario_key_bundle: 'idUtente, syncStatus, updatedAt',
        eventi_diario: 'id, idUtente, idDiario, stato, syncStatus, updatedAt',
        allegati_diario: 'id, idUtente, idEntita, tipoEntita, syncStatus, updatedAt',
        bozze_segnalazione: 'id, idUtente, syncStatus, updatedAt',
        sync_queue: '++queueId, idUtente, entityType, entityId, nextRetryAt',
        servizi_territoriali: 'id, tipologia, nome',
      })
      .upgrade((transaction) =>
        transaction
          .table('eventi_diario')
          .toCollection()
          .modify((record) => {
            Reflect.deleteProperty(record, 'dataEvento')
            Reflect.deleteProperty(record, 'oraEvento')
          })
      )
  }
}

export class ArchivioOfflineLocale {
  private readonly db: PharosOfflineDB

  constructor(opzioni: OpzioniArchivioLocale = {}) {
    this.db = new PharosOfflineDB(opzioni)
  }

  // --- Bundle chiave wrapped (solo copia cifrata, mai DEK in chiaro) ---

  async salvaBundleChiave(record: RecordBundleChiaveLocale): Promise<void> {
    await this.db.diario_key_bundle.put(record)
  }

  async ottieniBundleChiave(
    filtro: RiferimentoUtente
  ): Promise<RecordBundleChiaveLocale | undefined> {
    return this.db.diario_key_bundle.get(filtro.idUtente)
  }

  // --- Eventi Diario (solo cifrati) ---

  async salvaEventoLocale(record: RecordEventoDiarioCifrato): Promise<void> {
    await this.salvaRecordConLww({ table: this.db.eventi_diario, record })
  }

  async salvaEventoConAllegatiLocale(parametri: {
    evento: RecordEventoDiarioCifrato
    allegati: RecordAllegatoCifrato[]
  }): Promise<void> {
    await this.db.transaction(
      'rw',
      [this.db.eventi_diario, this.db.allegati_diario, this.db.sync_queue],
      async () => {
        await this.salvaEventoLocale(parametri.evento)
        await this.accodaSincronizzazione({
          idUtente: parametri.evento.idUtente,
          entityType: 'evento',
          entityId: parametri.evento.id,
        })

        for (const allegato of parametri.allegati) {
          await this.salvaAllegatoLocale(allegato)
          await this.accodaSincronizzazione({
            idUtente: allegato.idUtente,
            entityType: 'allegato',
            entityId: allegato.id,
          })
        }
      }
    )
  }

  async ottieniEventoLocale(
    riferimento: RiferimentoRecord
  ): Promise<RecordEventoDiarioCifrato | undefined> {
    return this.db.eventi_diario.get(riferimento.id)
  }

  async ottieniEventiLocale(filtro: RiferimentoUtente): Promise<RecordEventoDiarioCifrato[]> {
    return this.db.eventi_diario
      .where('idUtente')
      .equals(filtro.idUtente)
      .toArray()
  }

  async rimuoviEventoLocale(riferimento: RiferimentoRecord): Promise<void> {
    await this.rimuoviEntitaConAllegati({
      table: this.db.eventi_diario,
      idEntita: riferimento.id,
      tipoEntita: 'evento',
    })
  }

  // --- Allegati (solo binari e metadati cifrati) ---

  async salvaAllegatoLocale(record: RecordAllegatoCifrato): Promise<void> {
    await this.salvaRecordConLww({ table: this.db.allegati_diario, record })
  }

  async ottieniAllegatoLocale(
    riferimento: RiferimentoRecord
  ): Promise<RecordAllegatoCifrato | undefined> {
    return this.db.allegati_diario.get(riferimento.id)
  }

  async ottieniAllegatiPerEntita(
    filtro: FiltroAllegatiEntita
  ): Promise<RecordAllegatoCifrato[]> {
    return this.db.allegati_diario
      .where('idEntita')
      .equals(filtro.idEntita)
      .and((a) => a.tipoEntita === filtro.tipoEntita)
      .toArray()
  }

  async rimuoviAllegatoLocale(riferimento: RiferimentoRecord): Promise<void> {
    await this.db.allegati_diario.delete(riferimento.id)
  }

  // --- Bozze di Segnalazione (solo cifrate con DEK_Diario) ---

  async salvaBozzaLocale(record: RecordBozzaCifrata): Promise<void> {
    await this.salvaRecordConLww({ table: this.db.bozze_segnalazione, record })
  }

  async ottieniBozzaLocale(
    riferimento: RiferimentoRecord
  ): Promise<RecordBozzaCifrata | undefined> {
    return this.db.bozze_segnalazione.get(riferimento.id)
  }

  async ottieniBozzeLocale(filtro: RiferimentoUtente): Promise<RecordBozzaCifrata[]> {
    return this.db.bozze_segnalazione
      .where('idUtente')
      .equals(filtro.idUtente)
      .reverse()
      .sortBy('updatedAt')
  }

  async rimuoviBozzaLocale(riferimento: RiferimentoRecord): Promise<void> {
    await this.rimuoviEntitaConAllegati({
      table: this.db.bozze_segnalazione,
      idEntita: riferimento.id,
      tipoEntita: 'bozza',
    })
  }

  // --- Coda FIFO di sincronizzazione con backoff esponenziale ---

  async accodaSincronizzazione(richiesta: RichiestaAccodamentoSync): Promise<number> {
    // Coalescenza: sostituisce eventuale voce pendente sulla stessa entità mantenendo ordine FIFO
    const esistenti = await this.db.sync_queue
      .where('entityId')
      .equals(richiesta.entityId)
      .and(
        (v) => v.entityType === richiesta.entityType && v.idUtente === richiesta.idUtente
      )
      .toArray()

    if (esistenti.length > 0) {
      const idsDaRimuovere = esistenti
        .map((v) => v.queueId)
        .filter((id): id is number => id !== undefined)
      await this.db.sync_queue.bulkDelete(idsDaRimuovere)
    }

    return this.db.sync_queue.add({
      idUtente: richiesta.idUtente,
      entityType: richiesta.entityType,
      entityId: richiesta.entityId,
      operation: richiesta.operation ?? 'upsert',
      attempts: 0,
      nextRetryAt: Date.now(),
      createdAt: new Date().toISOString(),
    })
  }

  async ottieniCodaSincronizzazione(filtro: RiferimentoUtente): Promise<VoceSyncQueue[]> {
    return this.db.sync_queue
      .where('idUtente')
      .equals(filtro.idUtente)
      .sortBy('queueId')
  }

  /**
   * Processa in ordine FIFO le voci pronte della `sync_queue`.
   * In caso di errore di rete/server, applica backoff esponenziale senza perdere la voce.
   */
  async sincronizzaConServer(
    opzioni: OpzioniSincronizzazione
  ): Promise<RisultatoSincronizzazione> {
    if (this.isOffline()) {
      const rimanenti = await this.contaCodaUtente({ idUtente: opzioni.idUtente })
      return { elaborate: 0, riuscite: 0, fallite: 0, rimanentiInCoda: rimanenti }
    }

    const coda = await this.ottieniCodaSincronizzazione({ idUtente: opzioni.idUtente })
    const now = Date.now()
    const tipiEntita = opzioni.tipiEntita ? new Set(opzioni.tipiEntita) : null
    const vociPronte = coda.filter(
      (voce) =>
        (!tipiEntita || tipiEntita.has(voce.entityType)) &&
        (opzioni.forzaRetryImmediato || voce.nextRetryAt <= now)
    )

    let riuscite = 0
    let fallite = 0

    for (const voce of vociPronte) {
      const ok = await this.elaboraVoceSync({ voce, handler: opzioni.handler })
      if (ok) {
        riuscite++
      } else {
        fallite++
      }
    }

    const rimanentiInCoda = await this.contaCodaUtente({ idUtente: opzioni.idUtente })
    return {
      elaborate: vociPronte.length,
      riuscite,
      fallite,
      rimanentiInCoda,
    }
  }

  // --- Rubrica Servizi Territoriali offline (CD_02_01 / RNF_A_03) ---

  /**
   * Sostituisce l'intera copia locale: i servizi disattivati o cancellati lato server non devono
   * restare sul dispositivo (un contatto obsoleto è pericoloso in un'emergenza). Svuotamento e
   * scrittura avvengono nella stessa transazione, quindi un errore lascia intatta la copia
   * precedente.
   */
  async salvaRubricaOffline(servizi: ServizioTerritorialeLocale[]): Promise<void> {
    await this.db.transaction('rw', this.db.servizi_territoriali, async () => {
      await this.db.servizi_territoriali.clear()
      await this.db.servizi_territoriali.bulkPut(servizi)
    })
  }

  async ottieniRubricaOffline(): Promise<ServizioTerritorialeLocale[]> {
    return this.db.servizi_territoriali.orderBy('nome').toArray()
  }

  /**
   * Pulisce i dati locali di un utente (es. su eliminazione account).
   * Nota: il Panic Button NON cancella IndexedDB perché i record sono già cifrati a riposo (ADR-002 §4.6).
   */
  async pulisciDatiUtente(filtro: RiferimentoUtente): Promise<void> {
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
        await this.db.diario_key_bundle.where('idUtente').equals(filtro.idUtente).delete()
        await this.db.eventi_diario.where('idUtente').equals(filtro.idUtente).delete()
        await this.db.allegati_diario.where('idUtente').equals(filtro.idUtente).delete()
        await this.db.bozze_segnalazione.where('idUtente').equals(filtro.idUtente).delete()
        await this.db.sync_queue.where('idUtente').equals(filtro.idUtente).delete()
      }
    )
  }

  private isOffline(): boolean {
    return typeof navigator !== 'undefined' && navigator.onLine === false
  }

  private async contaCodaUtente(filtro: RiferimentoUtente): Promise<number> {
    return this.db.sync_queue.where('idUtente').equals(filtro.idUtente).count()
  }

  private async salvaRecordConLww<T extends { id: string; updatedAt: string }>(
    parametri: ParametriSalvataggioLww<T>
  ): Promise<void> {
    const esistente = await parametri.table.get(parametri.record.id)
    // Last-Write-Wins (LWW): evita sovrascritture con versioni più vecchie
    if (esistente && esistente.updatedAt > parametri.record.updatedAt) {
      return
    }
    await parametri.table.put(parametri.record)
  }

  private async rimuoviEntitaConAllegati<T>(
    parametri: ParametriRimozioneEntitaConAllegati<T>
  ): Promise<void> {
    await this.db.transaction('rw', parametri.table, this.db.allegati_diario, async () => {
      await parametri.table.delete(parametri.idEntita)
      await this.db.allegati_diario
        .where('idEntita')
        .equals(parametri.idEntita)
        .and((a) => a.tipoEntita === parametri.tipoEntita)
        .delete()
    })
  }

  private async elaboraVoceSync(parametri: ParametriElaborazioneVoce): Promise<boolean> {
    const { voce, handler } = parametri
    try {
      await handler(voce)
      await this.registraSuccessoSync(voce)
      return true
    } catch (err) {
      await this.registraErroreSync({ voce, err })
      return false
    }
  }

  private async registraSuccessoSync(voce: VoceSyncQueue): Promise<void> {
    if (voce.queueId !== undefined) {
      await this.db.sync_queue.delete(voce.queueId)
    }
    await this.aggiornaStatoSyncEntita({
      entityType: voce.entityType,
      entityId: voce.entityId,
      stato: 'synced',
    })
  }

  private async registraErroreSync(parametri: {
    voce: VoceSyncQueue
    err: unknown
  }): Promise<void> {
    const { voce, err } = parametri
    const nuoviTentativi = voce.attempts + 1
    const delay = Math.min(BACKOFF_BASE_MS * Math.pow(2, nuoviTentativi - 1), BACKOFF_MAX_MS)
    if (voce.queueId !== undefined) {
      await this.db.sync_queue.update(voce.queueId, {
        attempts: nuoviTentativi,
        nextRetryAt: Date.now() + delay,
        lastError: err instanceof Error ? err.message : String(err),
      })
    }
    await this.aggiornaStatoSyncEntita({
      entityType: voce.entityType,
      entityId: voce.entityId,
      stato: 'error',
    })
  }

  private async aggiornaStatoSyncEntita(
    aggiornamento: AggiornamentoStatoSync
  ): Promise<void> {
    switch (aggiornamento.entityType) {
      case 'key_bundle':
        await this.db.diario_key_bundle.update(aggiornamento.entityId, {
          syncStatus: aggiornamento.stato,
        })
        break
      case 'evento':
        await this.db.eventi_diario.update(aggiornamento.entityId, {
          syncStatus: aggiornamento.stato,
        })
        break
      case 'allegato':
        await this.db.allegati_diario.update(aggiornamento.entityId, {
          syncStatus: aggiornamento.stato,
        })
        break
      case 'bozza':
        await this.db.bozze_segnalazione.update(aggiornamento.entityId, {
          syncStatus: aggiornamento.stato,
        })
        break
    }
  }
}

export const archivioOfflineLocale = new ArchivioOfflineLocale()
