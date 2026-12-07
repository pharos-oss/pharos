import type { SupabaseClient } from '@supabase/supabase-js';
import { filtraEventiRimossi, validaBozza } from '../domain/bozzaValidator';
import type {
  BozzaInChiaro,
  CryptoBozzaProvider,
  RiepilogoBozza,
  RigaBozzaDb,
  RisultatoRipresaBozza,
  RisultatoSalvataggioBozza,
  SalvaBozzaInput,
} from '../types/bozza';

interface RecordUpsertBozza {
  id: string;
  utente_id: string;
  stato: 'BOZZA';
  payload_cifrato: string;
  iv: string;
  versione_algoritmo: string;
  updated_at: string;
}

interface FiltroBozza {
  id: string;
}

export class GestoreBozze {
  constructor(
    private readonly supabase: SupabaseClient,
    private readonly cryptoProvider: CryptoBozzaProvider
  ) {}

  async salvaBozza(input: SalvaBozzaInput): Promise<RisultatoSalvataggioBozza> {
    const check = validaBozza(input.contenuto);
    if (!check.valido) {
      throw new Error(check.errore);
    }

    const cifrato = await this.cryptoProvider.cifraBozza(input.contenuto, input.dekUtente);
    const id = input.bozzaId ?? crypto.randomUUID();
    const ultimoSalvataggio = new Date().toISOString();

    await this.eseguiUpsertBozza({
      id,
      utente_id: input.utenteId,
      stato: 'BOZZA',
      payload_cifrato: cifrato.payload_cifrato,
      iv: cifrato.iv,
      versione_algoritmo: cifrato.versione_algoritmo,
      updated_at: ultimoSalvataggio,
    });

    return { id, ultimoSalvataggio };
  }

  async elencaBozze(dekUtente: CryptoKey): Promise<RiepilogoBozza[]> {
    const righe = await this.caricaRigheBozze();
    return Promise.all(righe.map((riga) => this.decifraRigaBozza(riga, dekUtente)));
  }

  async riprendiBozza(bozzaId: string, dekUtente: CryptoKey): Promise<RisultatoRipresaBozza> {
    const riga = await this.caricaSingolaBozza({ id: bozzaId });
    const bozzaDecifrata = await this.decifraRigaBozza(riga, dekUtente);

    const esistentiIds = await this.recuperaEventiEsistenti(bozzaDecifrata.contenuto);
    const { validi, rimossi } = filtraEventiRimossi(
      bozzaDecifrata.contenuto.eventiDiarioIds,
      esistentiIds
    );

    return {
      bozza: {
        ...bozzaDecifrata,
        contenuto: { ...bozzaDecifrata.contenuto, eventiDiarioIds: validi },
      },
      eventiRimossiIds: rimossi,
    };
  }

  async eliminaBozza(bozzaId: string): Promise<void> {
    const { error } = await this.supabase
      .from('segnalazione')
      .delete()
      .eq('id', bozzaId)
      .eq('stato', 'BOZZA');

    if (error) {
      throw new Error('Impossibile eliminare la bozza.');
    }
  }

  private async eseguiUpsertBozza(record: RecordUpsertBozza): Promise<void> {
    const { error } = await this.supabase.from('segnalazione').upsert(record);

    if (error) {
      throw new Error(
        'Salvataggio della bozza non riuscito. I tuoi dati sono ancora nel modulo: riprova.'
      );
    }
  }

  private async caricaRigheBozze(): Promise<RigaBozzaDb[]> {
    const { data, error } = await this.supabase
      .from('segnalazione')
      .select('id, stato, payload_cifrato, iv, versione_algoritmo, updated_at')
      .eq('stato', 'BOZZA')
      .order('updated_at', { ascending: false });

    if (error) {
      throw new Error('Impossibile caricare le bozze salvate.');
    }

    return (data ?? []) as RigaBozzaDb[];
  }

  private async caricaSingolaBozza(filtro: FiltroBozza): Promise<RigaBozzaDb> {
    const { data, error } = await this.supabase
      .from('segnalazione')
      .select('id, stato, payload_cifrato, iv, versione_algoritmo, updated_at')
      .eq('id', filtro.id)
      .eq('stato', 'BOZZA')
      .single();

    if (error || !data) {
      throw new Error('Bozza non trovata o già inviata.');
    }

    return data as RigaBozzaDb;
  }

  private async decifraRigaBozza(
    riga: RigaBozzaDb,
    dekUtente: CryptoKey
  ): Promise<RiepilogoBozza> {
    const contenuto = await this.cryptoProvider.decifraBozza(
      {
        payload_cifrato: riga.payload_cifrato,
        iv: riga.iv,
        versione_algoritmo: riga.versione_algoritmo,
      },
      dekUtente
    );

    return {
      id: riga.id,
      stato: 'BOZZA',
      ultimoSalvataggio: riga.updated_at,
      contenuto,
    };
  }

  private async recuperaEventiEsistenti(contenuto: BozzaInChiaro): Promise<string[]> {
    if (contenuto.eventiDiarioIds.length === 0) return [];

    const { data, error } = await this.supabase
      .from('evento_diario')
      .select('id')
      .in('id', contenuto.eventiDiarioIds);

    if (error) {
      throw new Error('Impossibile verificare gli eventi del diario associati alla bozza.');
    }

    return (data ?? []).map((row) => row.id as string);
  }
}