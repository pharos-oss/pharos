import {
  AMBITO_NAZIONALE,
  type CategoriaServizio,
  type FiltriRubrica,
  type ServizioTerritoriale,
} from '../types/rubrica'

interface PresentazioneCategoria {
  etichetta: string
  /** Icona PrimeIcons mostrata nel cerchio colorato. */
  icona: string
  /** Colori del cerchio (testo scuro su sfondo chiaro: contrasto AA). */
  classiIcona: string
}

/** Etichette e icone come nella sezione «Centri e servizi di supporto» di MU_03. */
export const PRESENTAZIONE_CATEGORIE: Record<CategoriaServizio, PresentazioneCategoria> = {
  EMERGENZA_NAZIONALE: { etichetta: 'Emergenza', icona: 'pi-phone', classiIcona: 'bg-green-100 text-green-800' },
  FORZE_ORDINE: { etichetta: 'Forze dell’ordine', icona: 'pi-shield', classiIcona: 'bg-red-100 text-red-800' },
  CENTRO_ANTIVIOLENZA: { etichetta: 'Centri antiviolenza', icona: 'pi-map-marker', classiIcona: 'bg-blue-100 text-blue-800' },
  SUPPORTO_PSICOLOGICO: { etichetta: 'Supporto psicologico', icona: 'pi-heart', classiIcona: 'bg-violet-100 text-violet-800' },
  ATENEI_CDF: { etichetta: 'Ateneo', icona: 'pi-graduation-cap', classiIcona: 'bg-violet-100 text-violet-800' },
}

/** Ordine di presentazione: prima ciò che serve subito in una emergenza. */
const ORDINE_CATEGORIE: readonly CategoriaServizio[] = [
  'EMERGENZA_NAZIONALE',
  'FORZE_ORDINE',
  'CENTRO_ANTIVIOLENZA',
  'SUPPORTO_PSICOLOGICO',
  'ATENEI_CDF',
]

/**
 * Numeri di emergenza incorporati nell'app: restano disponibili anche se l'elenco non si può
 * scaricare e non c'è alcuna copia sul dispositivo (edge case «servizio non disponibile»).
 */
export const SERVIZI_EMERGENZA_INCORPORATI: readonly ServizioTerritoriale[] = [
  {
    id: 'emergenza-1522',
    nome: 'Numero Antiviolenza e Stalking 1522',
    categoria: 'EMERGENZA_NAZIONALE',
    descrizione: 'Attivo 24/7 — Gratuito',
    indirizzo: null,
    ambito: AMBITO_NAZIONALE,
    telefono: '1522',
    email: null,
    url: 'https://www.1522.eu',
    aggiornatoIl: '2026-12-10T00:00:00Z',
  },
  {
    id: 'emergenza-112',
    nome: 'Numero Unico di Emergenza 112',
    categoria: 'FORZE_ORDINE',
    descrizione: 'Forze dell’ordine e soccorso — Attivo 24/7',
    indirizzo: null,
    ambito: AMBITO_NAZIONALE,
    telefono: '112',
    email: null,
    url: null,
    aggiornatoIl: '2026-12-10T00:00:00Z',
  },
]

function normalizza(testo: string): string {
  return testo
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

function corrispondeAlTesto(servizio: ServizioTerritoriale, testo: string): boolean {
  if (testo === '') {
    return true
  }
  const contenuto = [servizio.nome, servizio.descrizione, servizio.indirizzo, servizio.ambito]
    .filter((v): v is string => v !== null)
    .map(normalizza)
    .join(' ')
  return testo.split(/\s+/).every((parola) => contenuto.includes(parola))
}

/** Ordina per categoria (emergenza per prima), poi per nome. */
export function ordinaServizi(servizi: readonly ServizioTerritoriale[]): ServizioTerritoriale[] {
  return [...servizi].sort(
    (a, b) =>
      ORDINE_CATEGORIE.indexOf(a.categoria) - ORDINE_CATEGORIE.indexOf(b.categoria) ||
      a.nome.localeCompare(b.nome, 'it')
  )
}

export function filtraServizi(
  servizi: readonly ServizioTerritoriale[],
  filtri: FiltriRubrica
): ServizioTerritoriale[] {
  const testo = normalizza(filtri.testo)
  return ordinaServizi(
    servizi.filter(
      (s) =>
        (filtri.categoria === null || s.categoria === filtri.categoria) &&
        corrispondeAlTesto(s, testo)
    )
  )
}

/**
 * Contatti alternativi quando in una zona non c'è nessun risultato:
 * i servizi nazionali, raggiungibili da ovunque.
 */
export function serviziNazionali(servizi: readonly ServizioTerritoriale[]): ServizioTerritoriale[] {
  return ordinaServizi(servizi.filter((s) => s.ambito === AMBITO_NAZIONALE))
}

/** Categorie effettivamente presenti nell'elenco, nell'ordine di presentazione. */
export function categoriePresenti(servizi: readonly ServizioTerritoriale[]): CategoriaServizio[] {
  const presenti = new Set(servizi.map((s) => s.categoria))
  return ORDINE_CATEGORIE.filter((c) => presenti.has(c))
}

/** Link `tel:` con soli cifre e `+` (i numeri brevi come 1522 restano validi). */
export function hrefTelefono(telefono: string): string {
  return `tel:${telefono.replace(/[^\d+]/g, '')}`
}

/**
 * Ricerca dell'indirizzo su OpenStreetMap: è l'utente a decidere di aprirla e viene inviato
 * solo l'indirizzo della struttura, mai dati sull'utente.
 */
export function hrefMappa(indirizzo: string): string {
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(indirizzo)}`
}

/**
 * Un sito web è mostrato come link solo se è un indirizzo http(s): schemi come `javascript:` o
 * `data:` vengono scartati, anche se arrivassero dal server o da una copia locale alterata.
 */
export function urlHttpSicuro(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const { protocol } = new URL(url)
    return protocol === 'https:' || protocol === 'http:' ? url : null
  } catch {
    return null
  }
}
