import type { SupabaseClient } from '@supabase/supabase-js';
import { validaIntegrazione } from '../domain/integrazioneValidator';
import type {
  ContenutoIntegrazioneInChiaro,
  InvioIntegrazioneInput,
  RisultatoInvioIntegrazione,
} from '../types/integrazione';

export interface AllegatoCifratoPayload {
  nomeFile: string;
  mimeType: string;
  dimensioneBytes: number;
  contenutoCifratoBase64: string;
  iv: string;
}

export interface PayloadIntegrazioneCifrato {
  payload_cifrato: string;
  iv: string;
  versione_algoritmo: string;
  allegati_cifrati: AllegatoCifratoPayload[];
}

/**
 * Adattatore da collegare a `GestoreCifraturaClient` presente in `dev` (PR #132).
 */
export interface CifratoreIntegrazioni {
  cifraIntegrazione(
    contenuto: ContenutoIntegrazioneInChiaro
  ): Promise<PayloadIntegrazioneCifrato>;
}

interface RichiestaEdgeIntegrazione {
  idPratica: string;
  payload: PayloadIntegrazioneCifrato;
}

export class GestoreIntegrazioni {
  constructor(
    private readonly supabase: SupabaseClient,
    private readonly cifratore: CifratoreIntegrazioni
  ) {}

  async inviaIntegrazione(
    input: InvioIntegrazioneInput
  ): Promise<RisultatoInvioIntegrazione> {
    const esitoValidazione = validaIntegrazione(input.statoCorrente, input.contenuto);
    if (!esitoValidazione.valido) {
      throw new Error(esitoValidazione.errore);
    }

    const payload = await this.cifratore.cifraIntegrazione(input.contenuto);
    return this.invocaInvioEdge({ idPratica: input.idPratica, payload });
  }

  private async invocaInvioEdge(
    richiesta: RichiestaEdgeIntegrazione
  ): Promise<RisultatoInvioIntegrazione> {
    const { data, error } = await this.supabase.functions.invoke<RisultatoInvioIntegrazione>(
      'invia-integrazione-pratica',
      {
        method: 'POST',
        body: {
          idPratica: richiesta.idPratica,
          payload_cifrato: richiesta.payload.payload_cifrato,
          iv: richiesta.payload.iv,
          versione_algoritmo: richiesta.payload.versione_algoritmo,
          allegati_cifrati: richiesta.payload.allegati_cifrati,
        },
      }
    );

    if (error || !data) {
      throw new Error(
        'Invio delle integrazioni non riuscito. I tuoi dati sono ancora nel modulo: riprova.'
      );
    }

    return data;
  }
}