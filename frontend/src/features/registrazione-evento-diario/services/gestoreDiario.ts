import type { SupabaseClient } from '@supabase/supabase-js';
import {
  gestoreCifraturaClient,
  VERSIONE_ALGORITMO_DIARIO,
  type GestoreCifraturaClient,
} from '../../../core/crypto/gestoreCifraturaClient';
import {
  archivioOfflineLocale,
  type ArchivioOfflineLocale,
  type RecordAllegatoCifrato,
  type RecordEventoDiarioCifrato,
  type SyncHandler,
} from '../../../core/storage/archivioOfflineLocale';
import { getSupabaseClient } from '../../../core/supabase/client';
import { MAX_ALLEGATO_BYTES, validaAllegato } from '../domain/allegatoValidator';
import type { EventoDiarioInChiaro, RegistraEventoInput } from '../types/diario.types';

const BUCKET_ALLEGATI_DIARIO = 'allegati-diario';
const AES_GCM_TAG_BYTES = 16;
const MAX_ALLEGATO_CIFRATO_BYTES = MAX_ALLEGATO_BYTES + AES_GCM_TAG_BYTES;

export interface EventoDiarioVisualizzato extends EventoDiarioInChiaro {
  id: string;
  stato: RecordEventoDiarioCifrato['stato'];
  syncStatus: RecordEventoDiarioCifrato['syncStatus'];
}

interface OpzioniGestoreDiario {
  supabase?: SupabaseClient;
  archivio?: ArchivioOfflineLocale;
  cifratore?: GestoreCifraturaClient;
}

function generaUuid(): string {
  if (typeof globalThis.crypto?.randomUUID !== 'function') {
    throw new Error('Web Crypto randomUUID non disponibile.');
  }
  return globalThis.crypto.randomUUID();
}

function estraiContenutoEvento(json: string): EventoDiarioInChiaro {
  const contenuto: unknown = JSON.parse(json);
  if (
    typeof contenuto !== 'object' ||
    contenuto === null ||
    !('data' in contenuto) ||
    typeof contenuto.data !== 'string' ||
    !('ora' in contenuto) ||
    typeof contenuto.ora !== 'string' ||
    !('luogo' in contenuto) ||
    typeof contenuto.luogo !== 'string' ||
    !('descrizione' in contenuto) ||
    typeof contenuto.descrizione !== 'string'
  ) {
    throw new Error('Contenuto dell’evento del diario non valido.');
  }
  return {
    data: contenuto.data,
    ora: contenuto.ora,
    luogo: contenuto.luogo,
    descrizione: contenuto.descrizione,
  };
}

export class GestoreDiario {
  private readonly archivio: ArchivioOfflineLocale;
  private readonly cifratore: GestoreCifraturaClient;
  private readonly clientProvider: () => SupabaseClient;

  constructor(opzioni: OpzioniGestoreDiario = {}) {
    this.archivio = opzioni.archivio ?? archivioOfflineLocale;
    this.cifratore = opzioni.cifratore ?? gestoreCifraturaClient;
    this.clientProvider = () => opzioni.supabase ?? getSupabaseClient();
  }

  async registraEvento(input: RegistraEventoInput): Promise<RecordEventoDiarioCifrato> {
    this.validaAllegati(input.allegati);

    const now = new Date().toISOString();
    const evento = await this.creaRecordEvento(input, now);
    const allegati: RecordAllegatoCifrato[] = [];

    for (const file of input.allegati) {
      allegati.push(await this.creaRecordAllegato(evento, input.idUtente, file, now));
    }

    await this.archivio.salvaEventoConAllegatiLocale({ evento, allegati });
    await this.sincronizzaPendenti(input.idUtente, true);

    const salvato = await this.archivio.ottieniEventoLocale({ id: evento.id });
    if (!salvato) {
      throw new Error('Evento non disponibile nell’archivio locale dopo il salvataggio.');
    }
    return salvato;
  }

  async ottieniEventi(idUtente: string): Promise<EventoDiarioVisualizzato[]> {
    const record = await this.archivio.ottieniEventiLocale({ idUtente });
    const eventi: EventoDiarioVisualizzato[] = [];

    for (const evento of record) {
      const json = await this.cifratore.decifraLocaleAES({
        payload_cifrato: evento.payload_cifrato,
        iv: evento.iv,
        versione_algoritmo: evento.versione_algoritmo,
      });
      eventi.push({
        ...estraiContenutoEvento(json),
        id: evento.id,
        stato: evento.stato,
        syncStatus: evento.syncStatus,
      });
    }

    return eventi.sort(
      (a, b) => b.data.localeCompare(a.data) || b.ora.localeCompare(a.ora)
    );
  }

  async sincronizzaPendenti(idUtente: string, forzaRetryImmediato = false): Promise<void> {
    await this.archivio.sincronizzaConServer({
      idUtente,
      handler: this.creaHandlerSincronizzazione(),
      tipiEntita: ['evento', 'allegato'],
      forzaRetryImmediato,
    });
  }

  private validaAllegati(allegati: File[]): void {
    for (const file of allegati) {
      const esito = validaAllegato(file);
      if (!esito.valido) {
        throw new Error(esito.errore);
      }
    }
  }

  private async creaRecordEvento(
    input: RegistraEventoInput,
    now: string
  ): Promise<RecordEventoDiarioCifrato> {
    const payload = await this.cifratore.cifraLocaleAES(JSON.stringify(input.evento));
    return {
      id: generaUuid(),
      idUtente: input.idUtente,
      idDiario: input.diarioId,
      payload_cifrato: payload.payload_cifrato,
      iv: payload.iv,
      versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
      stato: 'REGISTRATO',
      allegatiIds: [],
      dataCreazione: now,
      updatedAt: now,
      syncStatus: 'pending',
    };
  }

  private async creaRecordAllegato(
    evento: RecordEventoDiarioCifrato,
    idUtente: string,
    file: File,
    now: string
  ): Promise<RecordAllegatoCifrato> {
    const [contenuto, metadati] = await Promise.all([
      this.cifratore.cifraAllegatoLocaleAES(await file.arrayBuffer()),
      this.cifratore.cifraLocaleAES(JSON.stringify({ nomeFile: file.name, mimeType: file.type })),
    ]);

    if (contenuto.contenuto_cifrato.byteLength > MAX_ALLEGATO_CIFRATO_BYTES) {
      throw new Error('L’allegato cifrato supera il limite massimo consentito di 50 MiB.');
    }

    const id = generaUuid();
    evento.allegatiIds.push(id);
    return {
      id,
      idUtente,
      idEntita: evento.id,
      tipoEntita: 'evento',
      metadati_cifrati: metadati.payload_cifrato,
      iv_metadati: metadati.iv,
      contenuto_cifrato: contenuto.contenuto_cifrato,
      iv_contenuto: contenuto.iv,
      dimensioneBytes: file.size,
      versione_algoritmo: VERSIONE_ALGORITMO_DIARIO,
      dataCreazione: now,
      updatedAt: now,
      syncStatus: 'pending',
    };
  }

  private creaHandlerSincronizzazione(): SyncHandler {
    let client: SupabaseClient | undefined;
    let idUtenteAutenticato: string | undefined;
    let idDiarioRemoto: string | undefined;

    return async (voce) => {
      client ??= this.clientProvider();
      if (!idUtenteAutenticato) {
        const { data, error } = await client.auth.getUser();
        if (error || !data.user) {
          throw new Error('Sessione utente non disponibile per sincronizzare il diario.');
        }
        idUtenteAutenticato = data.user.id;
      }

      if (idUtenteAutenticato !== voce.idUtente) {
        throw new Error('La sessione attiva non corrisponde al proprietario del diario.');
      }

      if (voce.entityType === 'evento') {
        idDiarioRemoto ??= await this.ottieniIdDiarioRemoto(client, idUtenteAutenticato);
        await this.sincronizzaEvento(
          client,
          voce.entityId,
          idUtenteAutenticato,
          idDiarioRemoto
        );
        return;
      }

      if (voce.entityType === 'allegato') {
        await this.sincronizzaAllegato(client, voce.entityId, idUtenteAutenticato);
        return;
      }

      throw new Error('Tipo di record non supportato dalla sincronizzazione del diario.');
    };
  }

  private async ottieniIdDiarioRemoto(
    client: SupabaseClient,
    idUtente: string
  ): Promise<string> {
    const { data, error } = await client
      .from('diario')
      .select('id')
      .eq('owner_id', idUtente)
      .maybeSingle();

    if (error || !data?.id) {
      throw new Error('Diario remoto non disponibile per la sincronizzazione.');
    }
    return data.id;
  }

  private async sincronizzaEvento(
    client: SupabaseClient,
    id: string,
    idUtente: string,
    idDiarioRemoto: string
  ): Promise<void> {
    const evento = await this.archivio.ottieniEventoLocale({ id });
    if (!evento || evento.idUtente !== idUtente) {
      throw new Error('Evento locale non disponibile per la sincronizzazione.');
    }

    const { error } = await client.from('evento_diario').upsert(
      {
        id: evento.id,
        diario_id: idDiarioRemoto,
        owner_id: idUtente,
        stato: evento.stato,
        payload_cifrato: evento.payload_cifrato,
        iv: evento.iv,
        versione_algoritmo: evento.versione_algoritmo,
      },
      { onConflict: 'id' }
    );

    if (error) {
      throw new Error('Errore durante la sincronizzazione dell’evento del diario.');
    }
  }

  private async sincronizzaAllegato(
    client: SupabaseClient,
    id: string,
    idUtente: string
  ): Promise<void> {
    const allegato = await this.archivio.ottieniAllegatoLocale({ id });
    if (!allegato || allegato.idUtente !== idUtente) {
      throw new Error('Allegato locale non disponibile per la sincronizzazione.');
    }

    const evento = await this.archivio.ottieniEventoLocale({ id: allegato.idEntita });
    if (!evento || evento.syncStatus !== 'synced') {
      throw new Error('L’evento associato deve essere sincronizzato prima dell’allegato.');
    }

    const storagePath = `${idUtente}/${allegato.id}.enc`;
    const blobCifrato = new Blob([allegato.contenuto_cifrato], {
      type: 'application/octet-stream',
    });
    if (blobCifrato.size > MAX_ALLEGATO_CIFRATO_BYTES) {
      throw new Error('L’allegato cifrato supera il limite massimo consentito di 50 MiB.');
    }

    const { error: erroreUpload } = await client.storage
      .from(BUCKET_ALLEGATI_DIARIO)
      .upload(storagePath, blobCifrato, {
        contentType: 'application/octet-stream',
        upsert: true,
      });
    if (erroreUpload) {
      throw new Error('Errore durante il caricamento dell’allegato cifrato.');
    }

    const { error } = await client.from('allegato_diario').upsert(
      {
        id: allegato.id,
        owner_id: idUtente,
        entita_id: allegato.idEntita,
        tipo_entita: allegato.tipoEntita,
        storage_path: storagePath,
        metadati_cifrati: allegato.metadati_cifrati,
        iv_metadati: allegato.iv_metadati,
        iv_contenuto: allegato.iv_contenuto,
        dimensione_bytes: allegato.dimensioneBytes,
        versione_algoritmo: allegato.versione_algoritmo,
      },
      { onConflict: 'id' }
    );
    if (error) {
      throw new Error('Errore durante la registrazione dei metadati dell’allegato.');
    }
  }
}
