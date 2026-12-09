import { describe, expect, it, vi } from 'vitest'
import { SERVIZI_EMERGENZA_INCORPORATI } from '../../domain/rubrica'
import { GestoreRubrica } from '../../services/gestoreRubrica'
import type { ServizioTerritoriale } from '../../types/rubrica'

const uno: ServizioTerritoriale = {
  id: '1',
  nome: 'Centro',
  categoria: 'CENTRO_ANTIVIOLENZA',
  descrizione: null,
  indirizzo: null,
  ambito: 'Padova',
  telefono: '049',
  email: null,
  url: null,
  aggiornatoIl: '2026-12-10T00:00:00Z',
}

function crea(opzioni: { remoto?: () => Promise<ServizioTerritoriale[]>; copia?: ServizioTerritoriale[]; salvaFallisce?: boolean }) {
  const salva = vi.fn(async () => {
    if (opzioni.salvaFallisce) throw new Error('quota')
  })
  const gestore = new GestoreRubrica({
    remoto: { elenca: opzioni.remoto ?? (async () => [uno]) },
    archivio: { salva, leggi: async () => opzioni.copia ?? [] },
  })
  return { gestore, salva }
}

describe('GestoreRubrica', () => {
  it('TC-UNIT-507.06 — con la rete mostra l’elenco e lo salva per l’uso offline', async () => {
    const { gestore, salva } = crea({})
    expect(await gestore.carica()).toEqual({ servizi: [uno], fonte: 'RETE' })
    expect(salva).toHaveBeenCalledWith([uno])
  })

  it('TC-UNIT-507.07 — un errore di salvataggio locale non nasconde l’elenco scaricato', async () => {
    const { gestore } = crea({ salvaFallisce: true })
    expect((await gestore.carica()).fonte).toBe('RETE')
  })

  it('TC-UNIT-507.08 — senza connessione usa l’ultima copia salvata', async () => {
    const { gestore } = crea({ remoto: async () => Promise.reject(new Error('offline')), copia: [uno] })
    expect(await gestore.carica()).toEqual({ servizi: [uno], fonte: 'OFFLINE' })
  })

  it('TC-UNIT-507.09 — senza rete né copia mostra i numeri di emergenza incorporati', async () => {
    const { gestore } = crea({ remoto: async () => Promise.reject(new Error('offline')) })
    expect(await gestore.carica()).toEqual({
      servizi: [...SERVIZI_EMERGENZA_INCORPORATI],
      fonte: 'EMERGENZA',
    })
  })

  it('TC-UNIT-507.10 — un elenco remoto vuoto azzera la copia locale e mostra i numeri di emergenza', async () => {
    const { gestore, salva } = crea({ remoto: async () => [], copia: [uno] })
    expect(await gestore.carica()).toEqual({
      servizi: [...SERVIZI_EMERGENZA_INCORPORATI],
      fonte: 'EMERGENZA',
    })
    expect(salva).toHaveBeenCalledWith([])
  })

  it('TC-UNIT-507.11 — con la rete il salvataggio sostituisce la copia anche se contiene meno servizi', async () => {
    const { gestore, salva } = crea({ remoto: async () => [uno], copia: [uno, { ...uno, id: '2' }] })
    await gestore.carica()
    expect(salva).toHaveBeenCalledWith([uno])
  })
})
