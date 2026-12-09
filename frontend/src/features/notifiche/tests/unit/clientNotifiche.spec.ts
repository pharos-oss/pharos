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
  it('TC-UNIT-509.01 — carica lo storico all’avvio', async () => {
    const c = new ClientNotifiche(finto([n('1'), n('2', true)]).t)
    await c.avvia()
    expect(c.elenco).toHaveLength(2)
    expect(c.nonLette).toBe(1)
  })

  it('TC-UNIT-509.02 — riceve una nuova notifica in tempo reale', async () => {
    const f = finto()
    const c = new ClientNotifiche(f.t)
    await c.avvia()
    f.emetti(n('3'))
    expect(c.elenco[0]?.id).toBe('3')
  })

  it('TC-UNIT-509.03 — non duplica una notifica già presente', async () => {
    const f = finto([n('1')])
    const c = new ClientNotifiche(f.t)
    await c.avvia()
    f.emetti(n('1'))
    expect(c.elenco).toHaveLength(1)
  })
})
