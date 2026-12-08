import type { SupabaseClient } from '@supabase/supabase-js';
import {
  gestoreCifraturaClient,
  type GestoreCifraturaClient,
} from '../../../core/crypto/gestoreCifraturaClient';
import {
  archivioOfflineLocale,
  type ArchivioOfflineLocale,
} from '../../../core/storage/archivioOfflineLocale';
import {
  CifratoreE2EEAdattatore,
  CaricatoreAllegatiSupabase,
  BUCKET_ALLEGATI_SEGNALAZIONI,
  LettoreDiarioLocale,
  caricaChiavePubblicaCdfAttiva,
} from '../../segnalazione/services/adattatoriSegnalazioneSupabase';
import type {
  CaricamentoAllegatoE2EEPortInput,
  EventoDiarioSelezionabile as EventoDiarioCompleto,
  PayloadCifratoE2EE,
  RichiestaCifraturaE2EEPort,
  RiferimentoAllegatoCaricato,
} from '../../segnalazione/types/segnalazione';
import { getSupabaseClient } from '../../../core/supabase/client';
import { validaIntegrazione } from '../domain/integrazioneValidator';
import type {
  InvioIntegrazioneInput,
  RisultatoInvioIntegrazione,
} from '../types/integrazione';

export interface CifratoreIntegrazioni {
  cifraE2EE(richiesta: RichiestaCifraturaE2EEPort): Promise<PayloadCifratoE2EE>;
}

export interface LettoreDiarioIntegrazioni {
  ottieniTuttiEventi(idUtente: string): Promise<EventoDiarioCompleto[]>;
  ottieniEventiPerIds(parametri: {
    idUtente: string;
    eventiIds: string[];
  }): Promise<EventoDiarioCompleto[]>;
  ottieniAllegatiPerEventi(parametri: {
    idUtente: string;
    eventiIds: string[];
  }): Promise<AllegatoDiarioIntegrazione[]>;
}

export interface AllegatoDiarioIntegrazione {
  eventoId: string;
  allegato: {
    id: string;
    nomeFile: string;
    mimeType: string;
    dimensioneBytes: number;
    file: Blob;
  };
}

export interface CaricatoreAllegatiIntegrazioni {
  cifraECaricaAllegato(input: CaricamentoAllegatoE2EEPortInput): Promise<RiferimentoAllegatoCaricato>;
}

interface AllegatoIntegrazioneBody extends RiferimentoAllegatoCaricato {
  eventoId: string | null;
  nomeFile: string;
  mimeType: string;
}

interface AllegatoIntegrazionePayload extends RiferimentoAllegatoCaricato {
  nomeFile: string;
  mimeType: string;
}

interface EventoIntegrazionePayload extends Omit<EventoDiarioCompleto, 'allegati'> {
  allegati: AllegatoIntegrazionePayload[];
}

interface ContenutoIntegrazioneCifrato {
  notaEsplicativa: string;
  eventiDiario: EventoIntegrazionePayload[];
  nuoviAllegati: AllegatoIntegrazionePayload[];
  inviataIl: string;
}

interface RichiestaEdgeIntegrazione {
  idPratica: string;
  payloadCifrato: PayloadCifratoE2EE;
  eventiDiarioIds: string[];
  allegatiRiferimenti: AllegatoIntegrazioneBody[];
}

function uuid(): string {
  if (!globalThis.crypto?.randomUUID) {
    throw new Error('Web Crypto randomUUID non disponibile.');
  }
  return globalThis.crypto.randomUUID();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export class GestoreIntegrazioni {
  constructor(
    private readonly supabase: SupabaseClient,
    private readonly cifratore: CifratoreIntegrazioni,
    private readonly lettoreDiario: LettoreDiarioIntegrazioni,
    private readonly caricatoreAllegati: CaricatoreAllegatiIntegrazioni,
  ) {}

  async inviaIntegrazione(input: InvioIntegrazioneInput): Promise<RisultatoInvioIntegrazione> {
    const esitoValidazione = validaIntegrazione(input.statoCorrente, input.contenuto);
    if (!esitoValidazione.valido) {
      throw new Error(esitoValidazione.errore);
    }

    const eventi = await this.ottieniEventiSelezionati(input);
    const allegatiDiario = await this.lettoreDiario.ottieniAllegatiPerEventi({
      idUtente: input.idUtente,
      eventiIds: eventi.map((evento) => evento.id),
    });
    this.verificaAllegatiDiario(eventi, allegatiDiario);
    const allegati = await this.caricaAllegati(input, allegatiDiario);
    const eventiPayload = this.creaEventiPayload(eventi, allegati);

    let payloadCifrato: PayloadCifratoE2EE;
    try {
      const contenuto: ContenutoIntegrazioneCifrato = {
        notaEsplicativa: input.contenuto.notaEsplicativa.trim(),
        eventiDiario: eventiPayload,
        nuoviAllegati: allegati
          .filter((allegato) => allegato.eventoId === null)
          .map(({ eventoId: _eventoId, ...allegato }) => allegato),
        inviataIl: new Date().toISOString(),
      };
      payloadCifrato = await this.cifratore.cifraE2EE({
        dati: JSON.stringify(contenuto),
        chiavePubblicaCDF: input.chiavePubblicaCDF,
        keyVersionId: input.keyVersionId,
        includiCopiaUtente: false,
      });
    } catch (errore) {
      await this.rimuoviAllegatiCaricati(allegati, errore);
      throw errore;
    }

    return this.invocaInvioEdge({
      idPratica: input.idPratica,
      payloadCifrato,
      eventiDiarioIds: eventi.map((evento) => evento.id),
      allegatiRiferimenti: allegati,
    });
  }

  private async ottieniEventiSelezionati(
    input: InvioIntegrazioneInput,
  ): Promise<EventoDiarioCompleto[]> {
    const ids = input.contenuto.eventiDiario.map((evento) => evento.id);
    const eventi = await this.lettoreDiario.ottieniEventiPerIds({
      idUtente: input.idUtente,
      eventiIds: ids,
    });
    if (eventi.length !== ids.length || new Set(ids).size !== ids.length) {
      throw new Error('Uno o più eventi selezionati non sono più disponibili nel diario locale.');
    }
    return eventi;
  }

  private async caricaAllegati(
    input: InvioIntegrazioneInput,
    allegatiDiario: AllegatoDiarioIntegrazione[],
  ): Promise<AllegatoIntegrazioneBody[]> {
    const allegati: AllegatoIntegrazioneBody[] = [];
    try {
      const daCaricare = [
        ...allegatiDiario.map(({ eventoId, allegato }) => ({ eventoId, allegato })),
        ...input.contenuto.nuoviAllegati.map((file) => ({
          eventoId: null,
          allegato: {
            id: uuid(),
            nomeFile: file.name,
            mimeType: file.type,
            dimensioneBytes: file.size,
            file,
          },
        })),
      ];

      for (const { eventoId, allegato } of daCaricare) {
        const riferimento = await this.caricatoreAllegati.cifraECaricaAllegato({
          idUtente: input.idUtente,
          chiavePubblicaCDF: input.chiavePubblicaCDF,
          keyVersionId: input.keyVersionId,
          allegato,
          includiCopiaUtente: false,
        });
        allegati.push({
          ...riferimento,
          eventoId,
          nomeFile: allegato.nomeFile,
          mimeType: allegato.mimeType,
        });
      }
    } catch (errore) {
      await this.rimuoviAllegatiCaricati(allegati, errore);
      throw errore;
    }
    return allegati;
  }

  private verificaAllegatiDiario(
    eventi: EventoDiarioCompleto[],
    allegati: AllegatoDiarioIntegrazione[],
  ): void {
    for (const evento of eventi) {
      const attesi = evento.allegati.map((allegato) => allegato.id);
      const disponibili = allegati
        .filter((allegato) => allegato.eventoId === evento.id)
        .map((allegato) => allegato.allegato.id);
      if (
        attesi.length !== disponibili.length ||
        attesi.some((id) => !disponibili.includes(id))
      ) {
        throw new Error(
          'Uno o più allegati degli eventi selezionati non sono disponibili nel diario locale.',
        );
      }
    }
  }

  private creaEventiPayload(
    eventi: EventoDiarioCompleto[],
    allegati: AllegatoIntegrazioneBody[],
  ): EventoIntegrazionePayload[] {
    return eventi.map(({ allegati: _allegatiOriginali, ...evento }) => ({
      ...evento,
      allegati: allegati
        .filter((allegato) => allegato.eventoId === evento.id)
        .map(({ eventoId: _eventoId, ...allegato }) => allegato),
    }));
  }

  private async rimuoviAllegatiCaricati(
    allegati: RiferimentoAllegatoCaricato[],
    erroreOriginale: unknown,
  ): Promise<void> {
    if (allegati.length === 0) return;
    const { error } = await this.supabase.storage
      .from(BUCKET_ALLEGATI_SEGNALAZIONI)
      .remove(allegati.map((allegato) => allegato.storagePath));
    if (error) {
      throw new AggregateError(
        [erroreOriginale, error],
        'Invio fallito e impossibile rimuovere gli allegati cifrati non associati.',
      );
    }
  }

  private async invocaInvioEdge(
    richiesta: RichiestaEdgeIntegrazione,
  ): Promise<RisultatoInvioIntegrazione> {
    const riferimentiOpachi = richiesta.allegatiRiferimenti.map(
      ({ eventoId: _eventoId, nomeFile: _nomeFile, mimeType: _mimeType, ...riferimento }) =>
        riferimento,
    );
    const { data, error } = await this.supabase.functions.invoke<RisultatoInvioIntegrazione>(
      'segnalazione-integra',
      {
        method: 'POST',
        body: {
          idPratica: richiesta.idPratica,
          payloadCifrato: richiesta.payloadCifrato,
          eventiDiarioIds: richiesta.eventiDiarioIds,
          allegatiRiferimenti: riferimentiOpachi,
        },
      },
    );

    if (error) {
      const status = (error as { context?: { status?: number } }).context?.status;
      if (status === 400 || status === 401 || status === 403 || status === 404 || status === 409) {
        await this.rimuoviAllegatiCaricati(riferimentiOpachi, error);
      }
      if (status === 409) {
        throw new Error('La pratica non è più in attesa di integrazioni. Aggiorna il dettaglio.');
      }
      if (status === 401 || status === 403) {
        throw new Error('Sessione scaduta o non autorizzata. Accedi nuovamente per inviare.');
      }
      throw new Error(
        'Invio delle integrazioni non riuscito. I tuoi dati sono ancora nel modulo: riprova.',
      );
    }

    if (
      !data ||
      data.idPratica !== richiesta.idPratica ||
      data.statoCorrente !== 'IN_LAVORAZIONE' ||
      typeof data.dataInvio !== 'string' ||
      Number.isNaN(Date.parse(data.dataInvio)) ||
      typeof data.notificaCdfInviata !== 'boolean'
    ) {
      throw new Error(
        'Risposta del server non valida. Aggiorna il dettaglio prima di riprovare l’invio.',
      );
    }
    return data;
  }
}

export function creaGestoreIntegrazioniSupabase(
  client: SupabaseClient = getSupabaseClient(),
): {
  gestore: GestoreIntegrazioni;
  lettoreDiario: LettoreDiarioIntegrazioni;
  caricaChiavePubblica: typeof caricaChiavePubblicaCdfAttiva;
} {
  const lettoreDiarioLocale = new LettoreDiarioLocale();
  const lettoreDiario = new LettoreDiarioIntegrazioniAdattatore(lettoreDiarioLocale);
  return {
    gestore: new GestoreIntegrazioni(
      client,
      new CifratoreE2EEAdattatore(),
      lettoreDiario,
      new CaricatoreAllegatiSupabase({ client }),
    ),
    lettoreDiario,
    caricaChiavePubblica: caricaChiavePubblicaCdfAttiva,
  };
}

class LettoreDiarioIntegrazioniAdattatore implements LettoreDiarioIntegrazioni {
  constructor(
    private readonly lettoreDiario: LettoreDiarioLocale,
    private readonly archivio: ArchivioOfflineLocale = archivioOfflineLocale,
    private readonly cifratore: GestoreCifraturaClient = gestoreCifraturaClient,
  ) {}

  ottieniTuttiEventi(idUtente: string): Promise<EventoDiarioCompleto[]> {
    return this.lettoreDiario.ottieniTuttiEventi(idUtente);
  }

  ottieniEventiPerIds(parametri: {
    idUtente: string;
    eventiIds: string[];
  }): Promise<EventoDiarioCompleto[]> {
    return this.lettoreDiario.ottieniEventiPerIds(parametri);
  }

  async ottieniAllegatiPerEventi(parametri: {
    idUtente: string;
    eventiIds: string[];
  }): Promise<AllegatoDiarioIntegrazione[]> {
    if (parametri.eventiIds.length === 0) return [];
    if (!this.cifratore.isSbloccato()) {
      throw new Error('Sblocca il diario per includere gli allegati degli eventi selezionati.');
    }

    const record = (
      await Promise.all(
        parametri.eventiIds.map((idEntita) =>
          this.archivio.ottieniAllegatiPerEntita({ idEntita, tipoEntita: 'evento' }),
        ),
      )
    ).flat();
    const allegatiUtente = record.filter((allegato) => allegato.idUtente === parametri.idUtente);

    return Promise.all(
      allegatiUtente.map(async (allegato) => {
        const jsonMetadati = await this.cifratore.decifraLocaleAES({
          payload_cifrato: allegato.metadati_cifrati,
          iv: allegato.iv_metadati,
          versione_algoritmo: allegato.versione_algoritmo,
        });
        const metadati: unknown = JSON.parse(jsonMetadati);
        if (
          !isRecord(metadati) ||
          typeof metadati.nomeFile !== 'string' ||
          typeof metadati.mimeType !== 'string'
        ) {
          throw new Error('Metadati di un allegato del diario non validi.');
        }
        const contenuto = await this.cifratore.decifraAllegatoLocaleAES({
          contenuto_cifrato: allegato.contenuto_cifrato,
          iv: allegato.iv_contenuto,
          versione_algoritmo: allegato.versione_algoritmo,
        });
        return {
          eventoId: allegato.idEntita,
          allegato: {
            id: allegato.id,
            nomeFile: metadati.nomeFile,
            mimeType: metadati.mimeType,
            dimensioneBytes: allegato.dimensioneBytes,
            file: new Blob([contenuto], { type: metadati.mimeType }),
          },
        };
      }),
    );
  }
}
