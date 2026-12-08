import type { SupabaseClient } from '@supabase/supabase-js'
import {
  VERSIONE_ALGORITMO_DIARIO,
  gestoreCifraturaClient,
  type GestoreCifraturaClient,
} from '../../../core/crypto/gestoreCifraturaClient'
import {
  archivioOfflineLocale,
  type ArchivioOfflineLocale,
  type RecordBozzaCifrata,
} from '../../../core/storage/archivioOfflineLocale'
import { getSupabaseClient } from '../../../core/supabase/client'
import { GestoreSegnalazione } from './gestoreSegnalazione'
import type {
  ArchivioBozzePort,
  BozzaLocaleSalvata,
  CaricamentoAllegatoE2EEPortInput,
  CaricatoreAllegatiE2EEPort,
  CifratoreE2EEPort,
  DatiModuloSegnalazione,
  EsitoInvioSegnalazione,
  EventoDiarioSelezionabile,
  LettoreDiarioPort,
  RichiestaCifraturaE2EEPort,
  RichiestaInvioRemoto,
  RiferimentoAllegatoCaricato,
  TrasportoInvioSegnalazionePort,
} from '../types/segnalazione'

export const BUCKET_ALLEGATI_SEGNALAZIONI = 'allegati-segnalazioni'

interface ContenutoEventoDecifrato {
  data: string
  ora: string
  titolo?: string
  luogo?: string
  descrizione?: string
}

interface MetadatiAllegatoDecifrati {
  nomeFile?: string
  mimeType?: string
}

export interface ChiavePubblicaCdfAttiva {
  chiavePubblicaCDF: CryptoKey
  keyVersionId: string
}

function ottieniSupabaseRichiesto(client?: SupabaseClient): SupabaseClient {
  return client ?? getSupabaseClient()
}

function generaUuid(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  throw new Error('Web Crypto randomUUID non disponibile.')
}

/**
 * Adattatore E2EE verso `GestoreCifraturaClient`.
 */
export class CifratoreE2EEAdattatore implements CifratoreE2EEPort {
  private readonly cifratore: GestoreCifraturaClient

  constructor(cifratore: GestoreCifraturaClient = gestoreCifraturaClient) {
    this.cifratore = cifratore
  }

  cifraE2EE(richiesta: RichiestaCifraturaE2EEPort) {
    return this.cifratore.cifraE2EE(richiesta)
  }
}

/**
 * Cifra sul client ogni allegato aggiuntivo (AES-256-GCM + RSA-OAEP SHA-256)
 * e carica il solo blob cifrato opaco sul bucket privato `allegati-segnalazioni`.
 */
export class CaricatoreAllegatiSupabase implements CaricatoreAllegatiE2EEPort {
  private readonly cifratore: GestoreCifraturaClient
  private readonly clientProvider: () => SupabaseClient

  constructor(opzioni: {
    cifratore?: GestoreCifraturaClient
    client?: SupabaseClient
  } = {}) {
    this.cifratore = opzioni.cifratore ?? gestoreCifraturaClient
    this.clientProvider = () => ottieniSupabaseRichiesto(opzioni.client)
  }

  async cifraECaricaAllegato(
    input: CaricamentoAllegatoE2EEPortInput
  ): Promise<RiferimentoAllegatoCaricato> {
    const datiBinari = await input.allegato.file.arrayBuffer()
    const cifrato = await this.cifratore.cifraAllegatoE2EE({
      datiBinari,
      chiavePubblicaCDF: input.chiavePubblicaCDF,
      keyVersionId: input.keyVersionId,
      includiCopiaUtente: input.includiCopiaUtente,
    })

    const idOggetto = generaUuid()
    const storagePath = `${input.idUtente}/${idOggetto}.enc`
    const blobCifrato = new Blob([cifrato.contenuto_cifrato], {
      type: 'application/octet-stream',
    })

    const client = this.clientProvider()
    const { error } = await client.storage
      .from(BUCKET_ALLEGATI_SEGNALAZIONI)
      .upload(storagePath, blobCifrato, {
        contentType: 'application/octet-stream',
        upsert: false,
      })

    if (error) {
      throw new Error(`Upload allegato cifrato fallito: ${error.message}`)
    }

    return {
      id: idOggetto,
      bucket: BUCKET_ALLEGATI_SEGNALAZIONI,
      storagePath,
      iv: cifrato.iv,
      versioneAlgoritmo: cifrato.versione_algoritmo,
      dekCifrataCdf: cifrato.dek_cifrata_cdf,
      dekCifrataUtente: cifrato.dek_cifrata_utente,
      ivDekUtente: cifrato.iv_dek_utente,
      keyVersionId: cifrato.key_version_id,
      dimensioneBytes: input.allegato.dimensioneBytes,
    }
  }
}

/**
 * Legge e decifra localmente in memoria gli eventi del diario salvati in `ArchivioOfflineLocale`.
 */
export class LettoreDiarioLocale implements LettoreDiarioPort {
  private readonly archivio: ArchivioOfflineLocale
  private readonly cifratore: GestoreCifraturaClient

  constructor(opzioni: {
    archivio?: ArchivioOfflineLocale
    cifratore?: GestoreCifraturaClient
  } = {}) {
    this.archivio = opzioni.archivio ?? archivioOfflineLocale
    this.cifratore = opzioni.cifratore ?? gestoreCifraturaClient
  }

  async ottieniTuttiEventi(idUtente: string): Promise<EventoDiarioSelezionabile[]> {
    if (!this.cifratore.isSbloccato()) {
      return []
    }

    const recordEventi = await this.archivio.ottieniEventiLocale({ idUtente })
    const risultato: EventoDiarioSelezionabile[] = []

    for (const record of recordEventi) {
      const jsonEvento = await this.cifratore.decifraLocaleAES({
        payload_cifrato: record.payload_cifrato,
        iv: record.iv,
        versione_algoritmo: record.versione_algoritmo,
      })
      const contenuto = JSON.parse(jsonEvento) as ContenutoEventoDecifrato

      const recordAllegati = await this.archivio.ottieniAllegatiPerEntita({
        idEntita: record.id,
        tipoEntita: 'evento',
      })
      const allegati = await Promise.all(
        recordAllegati.map(async (allegato) => {
          const jsonMeta = await this.cifratore.decifraLocaleAES({
            payload_cifrato: allegato.metadati_cifrati,
            iv: allegato.iv_metadati,
            versione_algoritmo: allegato.versione_algoritmo,
          })
          const meta = JSON.parse(jsonMeta) as MetadatiAllegatoDecifrati
          return {
            id: allegato.id,
            nomeFile: meta.nomeFile ?? 'allegato',
            mimeType: meta.mimeType ?? 'application/octet-stream',
            dimensioneBytes: allegato.dimensioneBytes,
            storagePath: `${record.idUtente}/${allegato.id}.enc`,
            ivContenuto: allegato.iv_contenuto,
          }
        })
      )

      risultato.push({
        id: record.id,
        dataEvento: contenuto.data,
        oraEvento: contenuto.ora,
        titolo: contenuto.titolo,
        luogo: contenuto.luogo ?? '',
        descrizione: contenuto.descrizione ?? '',
        allegati,
      })
    }

    return risultato
  }

  async ottieniEventiPerIds(parametri: {
    idUtente: string
    eventiIds: string[]
  }): Promise<EventoDiarioSelezionabile[]> {
    const richiesti = new Set(parametri.eventiIds)
    if (richiesti.size === 0) {
      return []
    }
    const tutti = await this.ottieniTuttiEventi(parametri.idUtente)
    return tutti.filter((e) => richiesti.has(e.id))
  }
}

/**
 * Salva ed elimina le bozze cifrate localmente in IndexedDB (`ArchivioOfflineLocale`).
 */
export class ArchivioBozzeLocaleAdattatore implements ArchivioBozzePort {
  private readonly archivio: ArchivioOfflineLocale
  private readonly cifratore: GestoreCifraturaClient

  constructor(opzioni: {
    archivio?: ArchivioOfflineLocale
    cifratore?: GestoreCifraturaClient
  } = {}) {
    this.archivio = opzioni.archivio ?? archivioOfflineLocale
    this.cifratore = opzioni.cifratore ?? gestoreCifraturaClient
  }

  async salvaBozzaLocale(parametri: {
    idUtente: string
    modulo: DatiModuloSegnalazione
  }): Promise<BozzaLocaleSalvata> {
    const idBozza = parametri.modulo.idBozza ?? generaUuid()
    const now = new Date().toISOString()

    // Non serializza i Blob nel payload JSON: conserva soli metadati descrittivi nella bozza
    const contenutoSerializzabile = {
      ...parametri.modulo,
      idBozza,
      allegatiAggiuntivi: parametri.modulo.allegatiAggiuntivi.map(
        ({ file: _file, ...meta }) => meta
      ),
    }

    const payloadCifrato = await this.cifratore.cifraLocaleAES(
      JSON.stringify(contenutoSerializzabile)
    )

    const record: RecordBozzaCifrata = {
      id: idBozza,
      idUtente: parametri.idUtente,
      payload_cifrato: payloadCifrato.payload_cifrato,
      iv: payloadCifrato.iv,
      versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
      eventiCollegatiIds: [...parametri.modulo.eventiSelezionatiIds],
      allegatiIds: parametri.modulo.allegatiAggiuntivi.map((a) => a.id),
      dataCreazione: now,
      updatedAt: now,
      syncStatus: 'pending',
    }

    await this.archivio.salvaBozzaLocale(record)
    await this.archivio.accodaSincronizzazione({
      idUtente: parametri.idUtente,
      entityType: 'bozza',
      entityId: idBozza,
      operation: 'upsert',
    })

    return {
      idBozza,
      salvataIl: now,
    }
  }

  async eliminaBozzaLocale(parametri: { idUtente: string; idBozza: string }): Promise<void> {
    await this.archivio.rimuoviBozzaLocale({ id: parametri.idBozza })
    await this.archivio.accodaSincronizzazione({
      idUtente: parametri.idUtente,
      entityType: 'bozza',
      entityId: parametri.idBozza,
      operation: 'delete',
    })
  }
}

/**
 * Trasporto remoto verso la Edge Function `invia-segnalazione`.
 */
export class TrasportoInvioSupabase implements TrasportoInvioSegnalazionePort {
  private readonly clientProvider: () => SupabaseClient

  constructor(opzioni: { client?: SupabaseClient } = {}) {
    this.clientProvider = () => ottieniSupabaseRichiesto(opzioni.client)
  }

  async invia(
    richiesta: RichiestaInvioRemoto
  ): Promise<Omit<EsitoInvioSegnalazione, 'bozzaEliminata'>> {
    const client = this.clientProvider()
    const { data, error } = await client.functions.invoke<
      Omit<EsitoInvioSegnalazione, 'bozzaEliminata'>
    >('invia-segnalazione', {
      body: richiesta,
    })

    if (error || !data) {
      throw new Error(error?.message ?? 'Risposta non valida dalla Edge Function invia-segnalazione.')
    }

    return data
  }
}

/**
 * Composition root della feature Segnalazione per l'ambiente browser/Supabase.
 */
export function creaGestoreSegnalazioneSupabase(): {
  gestoreSegnalazione: GestoreSegnalazione
  lettoreDiario: LettoreDiarioLocale
} {
  const lettoreDiario = new LettoreDiarioLocale()
  const gestoreSegnalazione = new GestoreSegnalazione({
    cifratore: new CifratoreE2EEAdattatore(),
    caricatoreAllegati: new CaricatoreAllegatiSupabase(),
    lettoreDiario,
    archivioBozze: new ArchivioBozzeLocaleAdattatore(),
    trasporto: new TrasportoInvioSupabase(),
  })

  return { gestoreSegnalazione, lettoreDiario }
}

/**
 * Recupera e importa la chiave pubblica RSA-OAEP attiva del Consigliere di Fiducia
 * (da variabile di configurazione SPKI oppure da endpoint/tabella pubblica se disponibile).
 */
export async function caricaChiavePubblicaCdfAttiva(): Promise<ChiavePubblicaCdfAttiva | null> {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
  const spkiEnv = env?.VITE_CDF_PUBLIC_KEY_SPKI?.trim()
  const keyVersionEnv = env?.VITE_CDF_KEY_VERSION_ID?.trim() || 'cdf-key-2026-v1'

  if (spkiEnv) {
    const chiavePubblicaCDF = await gestoreCifraturaClient.importaChiavePubblicaCDF(spkiEnv)
    return {
      chiavePubblicaCDF,
      keyVersionId: keyVersionEnv,
    }
  }

  return null
}
