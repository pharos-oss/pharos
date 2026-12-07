import type { SupabaseClient } from '@supabase/supabase-js';
import { validaAllegato } from '../domain/allegatoValidator';
import type {
  CryptoDiarioProvider,
  EventoDiarioLocale,
  RegistraEventoInput,
} from '../types/diario.types';

export class GestoreDiario {
  constructor(
    private readonly supabase: SupabaseClient,
    private readonly cryptoProvider: CryptoDiarioProvider
  ) {}

  async registraEvento(input: RegistraEventoInput): Promise<EventoDiarioLocale> {
    // 1. Validazione allegati prima di cifrare o inviare (RNF_U_02)
    for (const file of input.allegati) {
      const check = validaAllegato(file);
      if (!check.valido) {
        throw new Error(check.errore);
      }
    }

    // 2. Cifratura client-side dell'evento (modulo #89)
    const payload = await this.cryptoProvider.cifraEvento(input.evento, input.dekDiario);
    const eventoId = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    const recordEvento: EventoDiarioLocale = {
      id: eventoId,
      diario_id: input.diarioId,
      stato: 'REGISTRATO',
      payload_cifrato: payload.payload_cifrato,
      iv: payload.iv,
      versione_algoritmo: payload.versione_algoritmo,
      data_creazione: nowIso,
      sincronizzato: true,
    };

    // 3. Salvataggio evento cifrato su Supabase (PostgREST + RLS)
    const { error: evErr } = await this.supabase.from('evento_diario').insert({
      id: recordEvento.id,
      diario_id: recordEvento.diario_id,
      stato: recordEvento.stato,
      payload_cifrato: recordEvento.payload_cifrato,
      iv: recordEvento.iv,
      versione_algoritmo: recordEvento.versione_algoritmo,
      data_creazione: recordEvento.data_creazione,
    });

    if (evErr) {
      throw new Error('Errore durante il salvataggio dell’evento nel diario. Riprova.');
    }

    // 4. Cifratura e upload di eventuali allegati tramite URL firmato
    for (const file of input.allegati) {
      const enc = await this.cryptoProvider.cifraAllegato(file, input.dekDiario);
      const allegatoId = crypto.randomUUID();
      const storagePathUuid = crypto.randomUUID();

      const { data: uploadInfo, error: fnErr } = await this.supabase.functions.invoke(
        'allegati-prepara-upload',
        {
          body: {
            storage_path_uuid: storagePathUuid,
            dimensione_bytes: file.size,
          },
        }
      );

      if (fnErr || !uploadInfo?.signedUrl) {
        throw new Error('Impossibile preparare il caricamento dell’allegato cifrato.');
      }

      const putRes = await fetch(uploadInfo.signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: enc.blobCifrato,
      });

      if (!putRes.ok) {
        throw new Error(`Upload allegato fallito (HTTP ${putRes.status}).`);
      }

      const { error: allErr } = await this.supabase.from('allegato').insert({
        id: allegatoId,
        evento_diario_id: eventoId,
        storage_path_uuid: storagePathUuid,
        dimensione_bytes: file.size,
        metadati_cifrati: enc.metadatiCifrati.payload_cifrato,
        iv: enc.metadatiCifrati.iv,
        versione_algoritmo: enc.metadatiCifrati.versione_algoritmo,
      });

      if (allErr) {
        throw new Error('Errore durante la registrazione dei metadati dell’allegato.');
      }
    }

    return recordEvento;
  }
}