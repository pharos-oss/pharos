import { describe, expect, it } from 'vitest'
import {
  categoriePresenti,
  filtraServizi,
  hrefMappa,
  hrefTelefono,
  ordinaServizi,
  SERVIZI_EMERGENZA_INCORPORATI,
  serviziNazionali,
  urlHttpSicuro,
} from '../../domain/rubrica'
import type { ServizioTerritoriale } from '../../types/rubrica'

function servizio(parziale: Partial<ServizioTerritoriale>): ServizioTerritoriale {
  return {
    id: 'x',
    nome: 'Servizio',
    categoria: 'CENTRO_ANTIVIOLENZA',
    descrizione: null,
    indirizzo: null,
    ambito: 'NAZIONALE',
    telefono: '1522',
    email: null,
    url: null,
    aggiornatoIl: '2026-12-10T00:00:00Z',
    ...parziale,
  }
}

const padova = servizio({ id: 'a', nome: 'Centro Padova', ambito: 'Padova', indirizzo: 'Via Roma 1, Padova' })
const roma = servizio({ id: 'b', nome: 'Sportello Città', categoria: 'SUPPORTO_PSICOLOGICO', ambito: 'Roma' })
const nazionale = servizio({ id: 'c', nome: 'Linea 1522', categoria: 'EMERGENZA_NAZIONALE' })

describe('dominio rubrica servizi', () => {
  it('TC-UNIT-507.12 — ordina mettendo prima i servizi di emergenza', () => {
    expect(ordinaServizi([roma, padova, nazionale]).map((s) => s.id)).toEqual(['c', 'a', 'b'])
  })

  it('TC-UNIT-507.13 — filtra per testo ignorando maiuscole e accenti', () => {
    expect(filtraServizi([padova, roma], { testo: 'citta', categoria: null })).toEqual([roma])
    expect(filtraServizi([padova, roma], { testo: 'PADOVA', categoria: null })).toEqual([padova])
  })

  it('TC-UNIT-507.14 — filtra per categoria e restituisce vuoto se non c’è corrispondenza', () => {
    expect(filtraServizi([padova, roma], { testo: '', categoria: 'SUPPORTO_PSICOLOGICO' })).toEqual([roma])
    expect(filtraServizi([padova], { testo: 'Napoli', categoria: null })).toEqual([])
  })

  it('TC-UNIT-507.15 — individua i servizi nazionali e le categorie presenti', () => {
    expect(serviziNazionali([padova, roma, nazionale])).toEqual([nazionale])
    expect(categoriePresenti([roma, nazionale])).toEqual(['EMERGENZA_NAZIONALE', 'SUPPORTO_PSICOLOGICO'])
  })

  it('TC-UNIT-507.16 — costruisce i link telefono e mappa', () => {
    expect(hrefTelefono('+39 049 123-456')).toBe('tel:+39049123456')
    expect(hrefTelefono('1522')).toBe('tel:1522')
    expect(hrefMappa('Via Roma 1, Padova')).toBe(
      'https://www.openstreetmap.org/search?query=Via%20Roma%201%2C%20Padova'
    )
  })

  it('TC-UNIT-507.17 — i numeri di emergenza incorporati sono nazionali e hanno un telefono', () => {
    expect(SERVIZI_EMERGENZA_INCORPORATI.map((s) => s.telefono)).toEqual(['1522', '112'])
    expect(SERVIZI_EMERGENZA_INCORPORATI.every((s) => s.ambito === 'NAZIONALE')).toBe(true)
  })
})

describe('urlHttpSicuro', () => {
  it('TC-UNIT-507.18 — accetta solo indirizzi http e https', () => {
    expect(urlHttpSicuro('https://www.1522.eu')).toBe('https://www.1522.eu')
    expect(urlHttpSicuro('http://example.org')).toBe('http://example.org')
    expect(urlHttpSicuro('javascript:alert(1)')).toBeNull()
    expect(urlHttpSicuro('data:text/html,x')).toBeNull()
    expect(urlHttpSicuro('www.senza-schema.it')).toBeNull()
    expect(urlHttpSicuro('')).toBeNull()
    expect(urlHttpSicuro(null)).toBeNull()
  })
})
