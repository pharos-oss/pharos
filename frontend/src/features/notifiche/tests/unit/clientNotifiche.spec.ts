import { describe, expect, it } from 'vitest'
import { ClientNotifiche, type NotificaClient, type TrasportoNotifiche } from '../../services/clientNotifiche'

const n = (id: string, letta = false): NotificaClient => ({
  id, tipo: 'AGGIORNAMENTO', idPratica: 'p1', messaggioGenerico: 'x', dataInvio: '2026-12-04T10:00:00Z', letta,
})

function finto(iniziali: NotificaClient[] = []) {
  let push: (x: NotificaClient) => void = () => {}
  let annullata = false
  const t: TrasportoNotifiche = {
    elenca: async () => iniziali,
    sottoscrivi: (cb) => { push = cb; return () => { annullata = true } },
    segnaLetta: async () => {},
  }
  return { t, emetti: (x: NotificaClient) => push(x), annullata: () => annullata }
}

describe('ClientNotifiche', () => {
  it('carica lo storico all’avvio', async () => {
    const c = new ClientNotifiche(finto([n('1'), n('2', true)]).t)
    await c.avvia()
    expect(c.elenco).toHaveLength(2)
    expect(c.nonLette).toBe(1)
  })

  it('riceve una nuova notifica in tempo reale', async () => {
    const f = finto()
    const c = new ClientNotifiche(f.t)
    await c.avvia()
    f.emetti(n('3'))
    expect(c.elenco[0]?.id).toBe('3')
  })

  it('non duplica una notifica già presente', async () => {
    const f = finto([n('1')])
    const c = new ClientNotifiche(f.t)
    await c.avvia()
    f.emetti(n('1'))
    expect(c.elenco).toHaveLength(1)
  })

  it('non perde una notifica arrivata mentre si carica lo storico', async () => {
    let push: (x: NotificaClient) => void = () => {}
    const t: TrasportoNotifiche = {
      sottoscrivi: (cb) => { push = cb; return () => {} },
      elenca: async () => { push(n('nuova')); return [n('1')] },
      segnaLetta: async () => {},
    }
    const c = new ClientNotifiche(t)
    await c.avvia()
    expect(c.elenco.map((x) => x.id)).toEqual(['nuova', '1'])
  })

  it('dopo una riconnessione del canale riallinea l’elenco', async () => {
    let riconnetti: () => void = () => {}
    let storico = [n('1')]
    const t: TrasportoNotifiche = {
      sottoscrivi: (_cb, onRiconnesso) => { riconnetti = onRiconnesso ?? (() => {}); return () => {} },
      elenca: async () => storico,
      segnaLetta: async () => {},
    }
    const c = new ClientNotifiche(t)
    await c.avvia()
    storico = [n('2'), n('1')]
    riconnetti()
    await new Promise((r) => setTimeout(r))
    expect(c.elenco.map((x) => x.id)).toEqual(['2', '1'])
  })

  it('non segna come letta in locale se il trasporto fallisce', async () => {
    const t: TrasportoNotifiche = {
      sottoscrivi: () => () => {},
      elenca: async () => [n('1')],
      segnaLetta: async () => { throw new Error('no') },
    }
    const c = new ClientNotifiche(t)
    await c.avvia()
    await expect(c.segnaLetta('1')).rejects.toThrow('no')
    expect(c.nonLette).toBe(1)
  })

  it('segna come letta', async () => {
    const c = new ClientNotifiche(finto([n('1')]).t)
    await c.avvia()
    await c.segnaLetta('1')
    expect(c.nonLette).toBe(0)
  })

  it('ferma annulla la sottoscrizione', async () => {
    const f = finto()
    const c = new ClientNotifiche(f.t)
    await c.avvia()
    c.ferma()
    expect(f.annullata()).toBe(true)
  })

  it('un secondo avvia() chiude prima la sottoscrizione precedente', async () => {
    const f = finto()
    const c = new ClientNotifiche(f.t)
    await c.avvia()
    expect(f.annullata()).toBe(false)
    await c.avvia()
    expect(f.annullata()).toBe(true)
  })
})
