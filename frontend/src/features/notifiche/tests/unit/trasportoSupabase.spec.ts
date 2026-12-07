import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { preferenzeSupabase, trasportoSupabase } from '../../services/trasportoSupabase'

const riga = {
  id: 'n1', tipo: 'CHIUSURA', id_pratica: 'p1', messaggio_generico: 'x', creata_il: '2026-12-04T10:00:00Z', letta: false,
}
const comeDb = (d: unknown) => d as SupabaseClient

describe('trasportoSupabase (RF_GU_07)', () => {
  it('elenca: legge dalla tabella notifiche e converte le colonne', async () => {
    const order = vi.fn().mockResolvedValue({ data: [riga], error: null })
    const from = vi.fn(() => ({ select: () => ({ order }) }))
    const elenco = await trasportoSupabase(comeDb({ from }), 'u1').elenca()

    expect(from).toHaveBeenCalledWith('notifiche')
    expect(order).toHaveBeenCalledWith('creata_il', { ascending: false })
    expect(elenco).toEqual([
      { id: 'n1', tipo: 'CHIUSURA', idPratica: 'p1', messaggioGenerico: 'x', creataIl: '2026-12-04T10:00:00Z', letta: false },
    ])
  })

  it('elenca: propaga l’errore del database', async () => {
    const db = { from: () => ({ select: () => ({ order: async () => ({ data: null, error: new Error('rls') }) }) }) }
    await expect(trasportoSupabase(comeDb(db), 'u1').elenca()).rejects.toThrow('rls')
  })

  it('sottoscrivi: filtra sul destinatario, converte gli INSERT e chiude il canale', () => {
    let callback: (p: { new: unknown }) => void = () => {}
    let filtro: unknown
    const canale = { id: 'canale' }
    const chain = {
      on: (_ev: string, f: unknown, cb: typeof callback) => { filtro = f; callback = cb; return chain },
      subscribe: () => canale,
    }
    const removeChannel = vi.fn()
    const db = { channel: vi.fn(() => chain), removeChannel }
    const ricevute: unknown[] = []

    const annulla = trasportoSupabase(comeDb(db), 'u1').sottoscrivi((n) => ricevute.push(n))
    expect(db.channel).toHaveBeenCalledWith('notifiche:u1')
    expect(filtro).toMatchObject({ event: 'INSERT', table: 'notifiche', filter: 'id_destinatario=eq.u1' })

    callback({ new: riga })
    expect(ricevute).toEqual([expect.objectContaining({ id: 'n1', idPratica: 'p1' })])

    annulla()
    expect(removeChannel).toHaveBeenCalledWith(canale)
  })

  it('segnaLetta: aggiorna solo la colonna letta della notifica indicata', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn(() => ({ eq }))
    await trasportoSupabase(comeDb({ from: () => ({ update }) }), 'u1').segnaLetta('n1')
    expect(update).toHaveBeenCalledWith({ letta: true })
    expect(eq).toHaveBeenCalledWith('id', 'n1')
  })

  it('segnaLetta: propaga l’errore', async () => {
    const db = { from: () => ({ update: () => ({ eq: async () => ({ error: new Error('no') }) }) }) }
    await expect(trasportoSupabase(comeDb(db), 'u1').segnaLetta('n1')).rejects.toThrow('no')
  })
})

describe('preferenzeSupabase (RF_GU_07, opt-in e-mail)', () => {
  const lettura = (data: unknown, error: Error | null = null) => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error }) }) }) }),
  })

  it('leggi: nessuna riga = disattivata', async () => {
    expect(await preferenzeSupabase(comeDb(lettura(null)), 'u1').leggi()).toBe(false)
  })

  it('leggi: riga con email_attiva = true', async () => {
    expect(await preferenzeSupabase(comeDb(lettura({ email_attiva: true })), 'u1').leggi()).toBe(true)
  })

  it('leggi: propaga l’errore', async () => {
    await expect(preferenzeSupabase(comeDb(lettura(null, new Error('rls'))), 'u1').leggi()).rejects.toThrow('rls')
  })

  it('imposta: scrive la riga dell’utente con upsert', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null })
    await preferenzeSupabase(comeDb({ from: () => ({ upsert }) }), 'u1').imposta(true)
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ id_utente: 'u1', email_attiva: true }))
  })

  it('imposta: propaga l’errore', async () => {
    const db = { from: () => ({ upsert: async () => ({ error: new Error('no') }) }) }
    await expect(preferenzeSupabase(comeDb(db), 'u1').imposta(false)).rejects.toThrow('no')
  })
})
