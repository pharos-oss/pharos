// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ArchivioOfflineLocale } from './archivioOfflineLocale'
import { GestoreCifraturaClient } from './gestoreCifraturaClient'
import { ProviderChiaveInMemoria } from './providerChiave'
import { RepositorioDiarioInMemoria } from './repository'
import { aBytea, daBytea, type RigaAllegato, type RigaEvento } from './serializzazione'
import { ServizioDiarioClient } from './servizioDiarioClient'
import { CodaSincronizzazione } from './sincronizzazione'
import { SincronizzatoreSupabase, type ApiDiarioRemota } from './sincronizzatoreSupabase'

function apiFinta(opzioni: { giu?: () => boolean } = {}) {
  const eventi: RigaEvento[] = []
  const allegati: RigaAllegato[] = []
  const file = new Map<string, Uint8Array>()
  const eliminati: string[] = []
  const api: ApiDiarioRemota = {
    salvaEvento: (r, a) => {
      if (opzioni.giu?.()) return Promise.reject(new Error('rete assente'))
      eventi.push(r)
      allegati.push(...a)
      return Promise.resolve()
    },
    eliminaEvento: (id) => {
      eliminati.push(id)
      return Promise.resolve()
    },
    caricaContenutoAllegato: (id, byte) => {
      file.set(id, byte)
      return Promise.resolve()
    },
  }
  return { api, eventi, allegati, file, eliminati }
}

function sistema(opzioni: { online?: () => boolean; giu?: () => boolean } = {}) {
  const finta = apiFinta(opzioni)
  const coda = new CodaSincronizzazione(new SincronizzatoreSupabase(finta.api), opzioni.online ?? (() => true))
  const servizio = new ServizioDiarioClient({
    cifratura: new GestoreCifraturaClient(new ProviderChiaveInMemoria()),
    archivio: new ArchivioOfflineLocale(new RepositorioDiarioInMemoria(), coda),
  })
  return { ...finta, coda, servizio }
}

const nuovo = () => ({
  data: '2026-12-05',
  ora: '10:00',
  luogo: 'Aula riservata Rossi',
  descrizione: 'Testo MOLTO riservato',
  allegati: [
    { nomeFile: 'prova1.png', formato: 'image/png', contenuto: new TextEncoder().encode('PIXEL-SEGRETI-1') },
    { nomeFile: 'prova2.pdf', formato: 'application/pdf', contenuto: new TextEncoder().encode('PDF-SEGRETO-2') },
  ],
})

describe('sincronizzazione verso Supabase (copia cifrata)', () => {
  it('bytea: andata e ritorno', () => {
    const b = Uint8Array.from([0, 1, 254, 255])
    expect(aBytea(b)).toBe('\\x0001feff')
    expect(daBytea(aBytea(b))).toEqual(b)
    expect(() => daBytea('0001')).toThrow()
  })

  it('al salvataggio invia righe e file e nulla in chiaro', async () => {
    const s = sistema()
    await s.servizio.aggiungiEvento(nuovo())
    expect(s.eventi).toHaveLength(1)
    expect(s.allegati).toHaveLength(2)
    expect(s.file.size).toBe(2)
    const tutto = JSON.stringify([s.eventi, s.allegati]) + [...s.file.values()].map((v) => String.fromCharCode(...v)).join('')
    for (const segreto of ['riservato', 'Rossi', 'prova1', 'prova2', 'png', 'PIXEL-SEGRETI', 'PDF-SEGRETO']) {
      expect(tutto).not.toContain(segreto)
    }
    expect(s.eventi[0]?.versione_algoritmo).toBe(1)
    expect(daBytea(s.eventi[0]?.iv ?? '').byteLength).toBe(12)
    expect(s.allegati.every((a) => a.id_evento === s.eventi[0]?.id)).toBe(true)
  })

  it('offline accoda, alla riconnessione sincronizza', async () => {
    let online = false
    const s = sistema({ online: () => online })
    await s.servizio.aggiungiEvento(nuovo())
    expect(s.eventi).toHaveLength(0)
    expect(s.coda.inAttesa).toBe(1)
    online = true
    await s.coda.svuota()
    expect(s.eventi).toHaveLength(1)
    expect(s.coda.inAttesa).toBe(0)
  })

  it('con il server giù l’operazione resta in coda e non si perde', async () => {
    let giu = true
    const s = sistema({ giu: () => giu })
    await s.servizio.aggiungiEvento(nuovo())
    expect(s.coda.inAttesa).toBe(1)
    giu = false
    await s.coda.svuota()
    expect(s.eventi).toHaveLength(1)
    expect(s.coda.inAttesa).toBe(0)
  })
})
