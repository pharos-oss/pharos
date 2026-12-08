import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GestoreConsultazioneSegnalazioni } from '../../services/gestoreConsultazioneSegnalazioni'
import type { VoceElenco } from '../../types/statoSegnalazione'
import ElencoSegnalazioniView from '../../views/elencoSegnalazioniView.vue'

vi.mock('../../../../core/supabase/client', () => ({
  getSupabaseClient: vi.fn(),
  supabase: null,
}))

const { push, query } = vi.hoisted(() => ({
  push: vi.fn(),
  query: { value: {} as Record<string, string> },
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: query.value }),
  useRouter: () => ({ push }),
}))

const VOCI: VoceElenco[] = [
  {
    tipo: 'PRATICA',
    id: 'p-1',
    codicePratica: 'PH-2026-AAA111',
    tipologia: 'STALKING',
    stato: 'IN_LAVORAZIONE',
    solaLettura: false,
    data: '2026-11-05T10:22:00Z',
  },
  {
    tipo: 'PRATICA',
    id: 'p-2',
    codicePratica: 'PH-2026-BBB222',
    tipologia: 'ALTRO',
    stato: 'ARCHIVIATA',
    solaLettura: true,
    data: '2026-10-01T10:22:00Z',
  },
  { tipo: 'BOZZA', id: 'b-1', data: '2026-11-10T09:00:00Z' },
]

function monta(ottieniElenco: GestoreConsultazioneSegnalazioni['ottieniElenco']) {
  const gestore = { ottieniElenco } as unknown as GestoreConsultazioneSegnalazioni
  return mount(ElencoSegnalazioniView, {
    props: { gestoreConsultazione: gestore, idUtente: 'u-1' },
    global: { plugins: [PrimeVue, createPinia()] },
  })
}

describe('ElencoSegnalazioniView (UC_04 passo 2 / RF_GU_06)', () => {
  beforeEach(() => {
    push.mockClear()
    query.value = {}
  })

  it('TC-UNIT-520.01 — mostra pratiche con stato e bozze con data di ultimo salvataggio', async () => {
    const wrapper = monta(vi.fn().mockResolvedValue(VOCI))
    await flushPromises()

    const pratiche = wrapper.findAll('[data-testid="voce-pratica"]')
    expect(pratiche).toHaveLength(2)
    expect(pratiche[0].text()).toContain('PH-2026-AAA111')
    expect(pratiche[0].text()).toContain('Stalking')
    expect(pratiche[0].text()).toContain('In lavorazione')
    expect(pratiche[1].text()).toContain('Archiviata')
    expect(pratiche[1].text()).toContain('Sola lettura')

    const bozza = wrapper.get('[data-testid="voce-bozza"]')
    expect(bozza.text()).toContain('Bozza')
    expect(bozza.text()).toContain('10/11/2026')
  })

  it('TC-UNIT-520.02 — apre il dettaglio della pratica selezionata', async () => {
    const wrapper = monta(vi.fn().mockResolvedValue(VOCI))
    await flushPromises()

    await wrapper.findAll('[data-testid="voce-pratica"]')[0].trigger('click')

    expect(push).toHaveBeenCalledWith({
      name: 'dettaglio-segnalazione',
      params: { idPratica: 'p-1' },
    })
  })

  it('TC-UNIT-520.03 — indica che non ci sono segnalazioni quando l’elenco è vuoto', async () => {
    const wrapper = monta(vi.fn().mockResolvedValue([]))
    await flushPromises()

    expect(wrapper.find('[data-testid="elenco-vuoto"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="voce-pratica"]').exists()).toBe(false)
  })

  it('TC-UNIT-520.04 — mostra un errore se il caricamento fallisce e permette di riprovare', async () => {
    const ottieniElenco = vi
      .fn()
      .mockRejectedValueOnce(new Error('rete'))
      .mockResolvedValueOnce(VOCI)
    const wrapper = monta(ottieniElenco)
    await flushPromises()

    expect(wrapper.find('[data-testid="errore-caricamento-elenco"]').exists()).toBe(true)

    await wrapper.get('[data-testid="aggiorna-elenco"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="errore-caricamento-elenco"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="voce-pratica"]')).toHaveLength(2)
  })

  it('TC-UNIT-520.05 — mostra l’avviso se si arriva dopo un errore nel dettaglio (UC_04 4.a2)', async () => {
    query.value = { errore: 'dettaglio' }
    const wrapper = monta(vi.fn().mockResolvedValue(VOCI))
    await flushPromises()

    expect(wrapper.find('[data-testid="avviso-errore-dettaglio"]').exists()).toBe(true)
  })

  it('TC-UNIT-520.06 — passa l’identificativo dell’utente al gestore', async () => {
    const ottieniElenco = vi.fn().mockResolvedValue([])
    monta(ottieniElenco)
    await flushPromises()
    expect(ottieniElenco).toHaveBeenCalledWith('u-1')
  })
})
