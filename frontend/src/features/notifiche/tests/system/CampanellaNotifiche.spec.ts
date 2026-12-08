import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NotificaClient, TrasportoNotifiche } from '../../services/clientNotifiche'
import type { TrasportoPreferenze } from '../../services/preferenzeNotifiche'
import { useSessioneStore } from '../../../../core/stores/sessione'

const { push } = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))
vi.mock('../../../../core/supabase/client', () => ({ getSupabaseClient: vi.fn(), supabase: null }))

import CampanellaNotifiche from '../../components/CampanellaNotifiche.vue'

const NUOVA: NotificaClient = {
  id: 'n1', tipo: 'PRESA_IN_CARICO', idPratica: 'p-1',
  messaggioGenerico: 'La tua segnalazione è stata presa in carico.', dataInvio: '2026-12-08T17:55:00Z', letta: false,
}
const VECCHIA: NotificaClient = { ...NUOVA, id: 'n2', tipo: 'CHIUSURA', letta: true }

function trasporti(elenco: NotificaClient[]) {
  const segnaLetta = vi.fn().mockResolvedValue(undefined)
  const imposta = vi.fn().mockResolvedValue(undefined)
  const trasporto: TrasportoNotifiche = {
    sottoscrivi: vi.fn().mockReturnValue(() => undefined),
    elenca: vi.fn().mockResolvedValue(elenco),
    segnaLetta,
  }
  const trasportoPreferenze: TrasportoPreferenze = { leggi: vi.fn().mockResolvedValue(false), imposta }
  return { trasporto, trasportoPreferenze, segnaLetta, imposta }
}

describe('CampanellaNotifiche', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('mostra il numero di notifiche non lette sul pulsante', async () => {
    const t = trasporti([NUOVA, VECCHIA])
    const w = mount(CampanellaNotifiche, { props: t })
    await flushPromises()
    expect(w.get('[data-testid="badge-notifiche"]').text()).toBe('1')
  })

  it('senza notifiche non mostra il numero e dice che non ce ne sono', async () => {
    const w = mount(CampanellaNotifiche, { props: trasporti([]) })
    await flushPromises()
    expect(w.find('[data-testid="badge-notifiche"]').exists()).toBe(false)
    await w.get('[data-testid="btn-notifiche"]').trigger('click')
    expect(w.get('[data-testid="nessuna-notifica"]').text()).toContain('Nessuna notifica')
  })

  it('aprendo una notifica la segna come letta e porta alla pratica', async () => {
    const t = trasporti([NUOVA])
    const w = mount(CampanellaNotifiche, { props: t })
    await flushPromises()
    await w.get('[data-testid="btn-notifiche"]').trigger('click')
    await w.get('[data-testid="notifica-n1"]').trigger('click')
    await flushPromises()
    expect(t.segnaLetta).toHaveBeenCalledWith('n1')
    expect(push).toHaveBeenCalledWith('/pratiche/p-1')
    expect(w.find('[data-testid="badge-notifiche"]').exists()).toBe(false)
  })

  it('per il CDF una notifica porta al dettaglio nella sua area', async () => {
    const t = trasporti([{ ...NUOVA, tipo: 'NUOVA_SEGNALAZIONE', idPratica: 'p-9' }])
    useSessioneStore().impostaSessioneUtente({ idUtente: 'cdf-1', ruolo: 'CDF' })
    const w = mount(CampanellaNotifiche, { props: t })
    await flushPromises()
    await w.get('[data-testid="btn-notifiche"]').trigger('click')
    await w.get('[data-testid="notifica-n1"]').trigger('click')
    await flushPromises()
    expect(t.segnaLetta).toHaveBeenCalledWith('n1')
    expect(push).toHaveBeenCalledWith('/cdf/pratiche/p-9')
  })

  it('la variante scura usa colori leggibili sull\'intestazione scura', async () => {
    const w = mount(CampanellaNotifiche, { props: { ...trasporti([]), variante: 'scura' } })
    await flushPromises()
    expect(w.get('[data-testid="btn-notifiche"]').classes()).toContain('text-white')
  })

  it("permette di attivare le e-mail dal pannello", async () => {
    const t = trasporti([])
    const w = mount(CampanellaNotifiche, { props: t })
    await flushPromises()
    await w.get('[data-testid="btn-notifiche"]').trigger('click')
    await w.get('[data-testid="check-email"]').setValue(true)
    await flushPromises()
    expect(t.imposta).toHaveBeenCalledWith(true)
  })

  it('se il caricamento fallisce mostra un messaggio invece di rompere la pagina', async () => {
    const t = trasporti([])
    t.trasporto.elenca = vi.fn().mockRejectedValue(new Error('rete'))
    const w = mount(CampanellaNotifiche, { props: t })
    await flushPromises()
    await w.get('[data-testid="btn-notifiche"]').trigger('click')
    expect(w.get('[data-testid="errore-notifiche"]').text()).toContain('non disponibili')
  })
})
