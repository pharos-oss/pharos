/**
 * Tipi e porte per la rubrica dei servizi territoriali (RF_GU_11 / SC_U_04 / MU_03).
 *
 * Le porte isolano il servizio da Supabase e da IndexedDB per testarlo senza rete.
 */

export const CATEGORIE_SERVIZIO = [
  'EMERGENZA_NAZIONALE',
  'FORZE_ORDINE',
  'CENTRO_ANTIVIOLENZA',
  'SUPPORTO_PSICOLOGICO',
  'ATENEI_CDF',
] as const

export type CategoriaServizio = (typeof CATEGORIE_SERVIZIO)[number]

/** Area di competenza che indica un servizio valido in tutta Italia. */
export const AMBITO_NAZIONALE = 'NAZIONALE'

export interface ServizioTerritoriale {
  id: string
  nome: string
  categoria: CategoriaServizio
  descrizione: string | null
  indirizzo: string | null
  /** `NAZIONALE` oppure provincia/città di competenza. */
  ambito: string
  telefono: string | null
  email: string | null
  url: string | null
  aggiornatoIl: string
}

/**
 * Da dove arriva l'elenco mostrato:
 * - `RETE`: appena scaricato (e salvato per l'uso offline);
 * - `OFFLINE`: ultima copia salvata sul dispositivo;
 * - `EMERGENZA`: elenco non disponibile, solo i numeri di emergenza incorporati nell'app.
 */
export type FonteElenco = 'RETE' | 'OFFLINE' | 'EMERGENZA'

export interface EsitoCaricamentoRubrica {
  servizi: ServizioTerritoriale[]
  fonte: FonteElenco
}

export interface ServiziRemotiPort {
  elenca(): Promise<ServizioTerritoriale[]>
}

export interface ArchivioRubricaPort {
  salva(servizi: ServizioTerritoriale[]): Promise<void>
  leggi(): Promise<ServizioTerritoriale[]>
}

export interface FiltriRubrica {
  /** Testo libero: cerca nel nome, nella descrizione, nell'indirizzo e nell'area. */
  testo: string
  categoria: CategoriaServizio | null
}
