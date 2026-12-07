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
    this.validaTuttiAllegati(input.allegati);

    const recordEvento = await this.creaRecordEventoCifrato(input);
    await this.inserisciEventoSuDb(recordEvento);
    await this.caricaAllegati(recordEvento.id, input.allegati, input.dekDiario);

    return recordEvento;
  }

  private validaTuttiAllegati(allegati: File[]): void {
    for (const file of allegati) {
      const check = validaAllegato(file);
      if (!check.valido) {
        throw new Error(check.errore);
      }
    }
  }

  private async creaRecordEventoCifrato(
    input: RegistraEventoInput
  ): Promise<EventoDiarioLocale> {
    const payload = await this.cryptoProvider.cifraEvento(input.evento, input.dekDiario);

    return {
      id: crypto.randomUUID(),
      diario_id: input.diarioId,
      stato: 'REGISTRATO',
      payload_cifrato: payload.payload_cifrato,
      iv: payload.iv,
      versione_algoritmo: payload.versione_algoritmo,
      data_creazione: new Date().toISOString(),
      sincronizzato: true,
    };
  }

  private async inserisciEventoSuDb(record: EventoDiarioLocale): Promise<void> {
    const { error } = await this.supabase.from('evento_diario').insert({
      id: record.id,
      diario_id: record.diario_id,
      stato: record.stato,
      payload_cifrato: record.payload_cifrato,
      iv: record.iv,
      versione_algoritmo: record.versione_algoritmo,
      data_creazione: record.data_creazione,
    });

    if (error) {
      throw new Error('Errore durante il salvataggio dell’evento nel diario. Riprova.');
    }
  }

  private async caricaAllegati(
    eventoId: string,
    allegati: File[],
    dekDiario: CryptoKey
  ): Promise<void> {
    for (const file of allegati) {
      await this.caricaSingoloAllegato(eventoId, file, dekDiario);
    }
  }

  private async caricaSingoloAllegato(
    eventoId: string,
    file: File,
    dekDiario: CryptoKey
  ): Promise<void> {
    const enc = await this.cryptoProvider.cifraAllegato(file, dekDiario);
    const storagePathUuid = crypto.randomUUID();

    const signedUrl = await this.richiediSignedUrl(storagePathUuid, file.size);
    await this.eseguiUploadBinario(signedUrl, enc.blobCifrato);
    await this.inserisciMetadatiAllegato(eventoId, storagePathUuid, file.size, enc.metadatiCifrati);
  }

  private async richiediSignedUrl(
    storagePathUuid: string,
    dimensioneBytes: number
  ): Promise<string> {
    const { data, error } = await this.supabase.functions.invoke('allegati-prepara-upload', {
      body: {
        storage_path_uuid: storagePathUuid,
        dimensione_bytes: dimensioneBytes,
      },
    });

    if (error || !data?.signedUrl) {
      throw new Error('Impossibile preparare il caricamento dell’allegato cifrato.');
    }

    return data.signedUrl as string;
  }

  private async eseguiUploadBinario(signedUrl: string, blobCifrato: Blob): Promise<void> {
    const response = await fetch(signedUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: blobCifrato,
    });

    if (!response.ok) {
      throw new Error(`Upload allegato fallito (HTTP ${response.status}).`);
    }
  }

  private async inserisciMetadatiAllegato(
    eventoId: string,
    storagePathUuid: string,
    dimensioneBytes: number,
    metadati: { payload_cifrato: string; iv: string; versione_algoritmo: string }
  ): Promise<void> {
    const { error } = await this.supabase.from('allegato').insert({
      id: crypto.randomUUID(),
      evento_diario_id: eventoId,
      storage_path_uuid: storagePathUuid,
      dimensione_bytes: dimensioneBytes,
      metadati_cifrati: metadati.payload_cifrato,
      iv: metadati.iv,
      versione_algoritmo: metadati.versione_algoritmo,
    });

    if (error) {
      throw new Error('Errore durante la registrazione dei metadati dell’allegato.');
    }
  }
}