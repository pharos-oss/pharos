import type { SupabaseClient } from '@supabase/supabase-js'
import {
  archivioOfflineLocale,
  type ArchivioOfflineLocale,
  type ServizioTerritorialeLocale,
} from '../../../core/storage/archivioOfflineLocale'
import { getSupabaseClient } from '../../../core/supabase/client'
import { urlHttpSicuro } from '../domain/rubrica'
import { GestoreRubrica } from './gestoreRubrica'
import {
  AMBITO_NAZIONALE,
  CATEGORIE_SERVIZIO,
  type ArchivioRubricaPort,
  type CategoriaServizio,
  type ServiziRemotiPort,
  type ServizioTerritoriale,
} from '../types/rubrica'

interface RigaServizio {
  id: string
  nome: string
  categoria: string
  descrizione: string | null
  indirizzo: string | null
  ambito: string | null
  telefono: string | null
  email: string | null
  url: string | null
  aggiornato_il: string
}

function isCategoria(valore: string): valore is CategoriaServizio {
  return (CATEGORIE_SERVIZIO as readonly string[]).includes(valore)
}

/** Ignora le righe con categoria sconosciuta, così una nuova categoria lato server non rompe la pagina. */
export function mappaRigaServizio(riga: RigaServizio): ServizioTerritoriale | null {
  if (!isCategoria(riga.categoria)) {
    return null
  }
  return {
    id: riga.id,
    nome: riga.nome,
    categoria: riga.categoria,
    descrizione: riga.descrizione,
    indirizzo: riga.indirizzo,
    ambito: riga.ambito ?? AMBITO_NAZIONALE,
    telefono: riga.telefono,
    email: riga.email,
    url: urlHttpSicuro(riga.url),
    aggiornatoIl: riga.aggiornato_il,
  }
}

/** Lettura dei servizi attivi (la RLS espone già solo quelli attivi). */
export class ServiziRemotiSupabase implements ServiziRemotiPort {
  private readonly clientProvider: () => SupabaseClient

  constructor(opzioni: { client?: SupabaseClient } = {}) {
    this.clientProvider = () => opzioni.client ?? getSupabaseClient()
  }

  async elenca(): Promise<ServizioTerritoriale[]> {
    const { data, error } = await this.clientProvider()
      .from('servizio_territoriale')
      .select('id, nome, categoria, descrizione, indirizzo, ambito, telefono, email, url, aggiornato_il')
      .eq('attivo', true)
      .order('nome')

    if (error || !data) {
      throw new Error('Elenco dei servizi territoriali non disponibile.')
    }

    return (data as RigaServizio[])
      .map(mappaRigaServizio)
      .filter((s): s is ServizioTerritoriale => s !== null)
  }
}

const vuotoComeNull = (valore: string | undefined): string | null =>
  valore === undefined || valore === '' ? null : valore

/** Copia locale della rubrica in IndexedDB (`servizi_territoriali`): sono dati pubblici, non cifrati. */
export class ArchivioRubricaLocale implements ArchivioRubricaPort {
  private readonly archivio: ArchivioOfflineLocale

  constructor(archivio: ArchivioOfflineLocale = archivioOfflineLocale) {
    this.archivio = archivio
  }

  async salva(servizi: ServizioTerritoriale[]): Promise<void> {
    await this.archivio.salvaRubricaOffline(
      servizi.map(
        (s): ServizioTerritorialeLocale => ({
          id: s.id,
          nome: s.nome,
          indirizzo: s.indirizzo ?? '',
          telefono: s.telefono ?? '',
          email: s.email ?? '',
          tipologia: s.categoria,
          aggiornatoIl: s.aggiornatoIl,
          descrizione: s.descrizione ?? '',
          url: s.url ?? '',
          ambito: s.ambito,
        })
      )
    )
  }

  async leggi(): Promise<ServizioTerritoriale[]> {
    const record = await this.archivio.ottieniRubricaOffline()
    return record.flatMap((r): ServizioTerritoriale[] =>
      isCategoria(r.tipologia)
        ? [
            {
              id: r.id,
              nome: r.nome,
              categoria: r.tipologia,
              descrizione: vuotoComeNull(r.descrizione),
              indirizzo: vuotoComeNull(r.indirizzo),
              ambito: r.ambito ?? AMBITO_NAZIONALE,
              telefono: vuotoComeNull(r.telefono),
              email: vuotoComeNull(r.email),
              url: urlHttpSicuro(r.url),
              aggiornatoIl: r.aggiornatoIl,
            },
          ]
        : []
    )
  }
}

/** Composition root della feature per l'ambiente browser/Supabase. */
export function creaGestoreRubricaSupabase(): GestoreRubrica {
  return new GestoreRubrica({
    remoto: new ServiziRemotiSupabase(),
    archivio: new ArchivioRubricaLocale(),
  })
}
