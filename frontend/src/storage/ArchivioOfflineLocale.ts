import Dexie, { type Table } from 'dexie';
import {
  CodiceErroreInvio,
  StatoSegnalazione,
  err,
  ok,
  type BozzaSegnalazioneLocale,
  type ErroreInvio,
  type EventoDiarioLocale,
  type Result,
  type TipologiaSegnalazione,
  type UUID,
} from '../types/segnalazione';

export interface RisultatoVerificaEventi {
  readonly eventiValidi: readonly EventoDiarioLocale[];
  readonly eventiMancantiIds: readonly UUID[];
  readonly eventiGiaSegnalatiIds: readonly UUID[];
}

export interface InputSalvataggioBozza {
  readonly id?: UUID;
  readonly tipologia: TipologiaSegnalazione | null;
  readonly descrizione: string;
  readonly eventiIds: readonly UUID[];
}

class PharosDexieDatabase extends Dexie {
  public eventiDiario!: Table<EventoDiarioLocale, UUID>;
  public bozzeSegnalazione!: Table<BozzaSegnalazioneLocale, UUID>;

  public constructor(nomeDb: string) {
    super(nomeDb);

    this.version(1).stores({
      eventiDiario: 'id, dataOraEvento, giaSegnalato, aggiornatoIl',
      bozzeSegnalazione: 'id, aggiornataIl',
    });
  }
}

/**
 * Archivio locale offline-first basato su IndexedDB (Dexie.js).
 * Espone le operazioni sugli eventi del diario e sulle bozze necessarie a RF_GU_05.
 */
export class ArchivioOfflineLocale {
  private readonly db: PharosDexieDatabase;

  public constructor(nomeDb = 'PharosArchivioLocale') {
    this.db = new PharosDexieDatabase(nomeDb);
  }

  /**
   * Recupera gli eventi selezionati dall'utente e verifica che siano ancora tutti
   * presenti nel diario locale e non già associati a un'altra pratica.
   */
  public async verificaERecuperaEventiSelezionati(
    eventiIds: readonly UUID[],
  ): Promise<Result<readonly EventoDiarioLocale[], ErroreInvio>> {
    if (eventiIds.length === 0) {
      return ok([]);
    }

    const idsUnivoci = Array.from(new Set(eventiIds));
    const trovati = await this.db.eventiDiario.bulkGet(idsUnivoci);

    const eventiValidi: EventoDiarioLocale[] = [];
    const eventiMancantiIds: UUID[] = [];
    const eventiGiaSegnalatiIds: UUID[] = [];

    idsUnivoci.forEach((idAtteso, index) => {
      const record = trovati[index];
      if (!record) {
        eventiMancantiIds.push(idAtteso);
        return;
      }
      if (record.giaSegnalato) {
        eventiGiaSegnalatiIds.push(idAtteso);
        return;
      }
      eventiValidi.push(record);
    });

    if (eventiMancantiIds.length > 0) {
      return err({
        codice: CodiceErroreInvio.EVENTO_RIMOSSO_DAL_DIARIO,
        messaggio:
          'Uno o più eventi selezionati sono stati rimossi dal diario prima della conferma. Aggiorna la selezione per procedere.',
        dettagli: {
          eventoId: eventiMancantiIds[0],
        },
      });
    }

    if (eventiGiaSegnalatiIds.length > 0) {
      return err({
        codice: CodiceErroreInvio.EVENTO_GIA_ASSOCIATO,
        messaggio:
          'Uno o più eventi selezionati risultano già inclusi in una precedente segnalazione.',
        dettagli: {
          eventoId: eventiGiaSegnalatiIds[0],
        },
      });
    }

    // Ordine cronologico crescente come richiesto da SC_CDF_01
    const ordinatiCronologicamente = [...eventiValidi].sort((a, b) =>
      a.dataOraEvento.localeCompare(b.dataOraEvento),
    );

    return ok(ordinatiCronologicamente);
  }

  /**
   * Marca gli eventi inclusi in una segnalazione inviata affinché non possano
   * essere riutilizzati né eliminati impropriamente (RF_GU_03, TF_INV_13).
   */
  public async marcaEventiComeSegnalati(eventiIds: readonly UUID[]): Promise<void> {
    if (eventiIds.length === 0) {
      return;
    }
    const now = new Date().toISOString();
    await this.db.transaction('rw', this.db.eventiDiario, async () => {
      for (const id of eventiIds) {
        await this.db.eventiDiario.update(id, {
          giaSegnalato: true,
          aggiornatoIl: now,
        });
      }
    });
  }

  /**
   * Recupera una singola bozza per id (SC_U_06).
   */
  public async ottieniBozza(
    bozzaId: UUID,
  ): Promise<BozzaSegnalazioneLocale | undefined> {
    return this.db.bozzeSegnalazione.get(bozzaId);
  }

  /**
   * Restituisce tutte le bozze ordinate dalla più recente.
   */
  public async elencaBozze(): Promise<readonly BozzaSegnalazioneLocale[]> {
    return this.db.bozzeSegnalazione
      .orderBy('aggiornataIl')
      .reverse()
      .toArray();
  }

  /**
   * Salva o aggiorna localmente una bozza di segnalazione.
   * Usato sia per il salvataggio volontario sia per preservare i dati su errore 5xx/rete.
   */
  public async salvaBozzaLocale(
    input: InputSalvataggioBozza,
  ): Promise<BozzaSegnalazioneLocale> {
    const now = new Date().toISOString();
    const id = input.id ?? globalThis.crypto.randomUUID();
    const esistente = input.id
      ? await this.db.bozzeSegnalazione.get(input.id)
      : undefined;

    const bozza: BozzaSegnalazioneLocale = {
      id,
      tipologia: input.tipologia,
      descrizione: input.descrizione,
      eventiIds: [...input.eventiIds],
      stato: StatoSegnalazione.BOZZA,
      creataIl: esistente?.creataIl ?? now,
      aggiornataIl: now,
    };

    await this.db.bozzeSegnalazione.put(bozza);
    return bozza;
  }

  /**
   * Elimina definitivamente la bozza locale dopo l'inoltro confermato al CDF (RF_GU_05, SC_U_06).
   */
  public async eliminaBozza(bozzaId: UUID): Promise<void> {
    await this.db.bozzeSegnalazione.delete(bozzaId);
  }

  /**
   * Finalizza atomicamente lo stato locale post-invio:
   * marca gli eventi come segnalati ed elimina l'eventuale bozza associata.
   */
  public async finalizzaInvioLocale(
    eventiIds: readonly UUID[],
    bozzaId?: UUID,
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.db.transaction(
      'rw',
      this.db.eventiDiario,
      this.db.bozzeSegnalazione,
      async () => {
        for (const id of eventiIds) {
          await this.db.eventiDiario.update(id, {
            giaSegnalato: true,
            aggiornatoIl: now,
          });
        }
        if (bozzaId) {
          await this.db.bozzeSegnalazione.delete(bozzaId);
        }
      },
    );
  }

  /**
   * Helper per popolare o resettare l'archivio nei test automatici (Vitest + fake-indexeddb).
   */
  public async inserisciEventoDiarioPerTest(
    evento: EventoDiarioLocale,
  ): Promise<void> {
    await this.db.eventiDiario.put(evento);
  }

  public async rimuoviEventoDiarioPerTest(eventoId: UUID): Promise<void> {
    await this.db.eventiDiario.delete(eventoId);
  }

  public async chiudi(): Promise<void> {
    this.db.close();
  }
}