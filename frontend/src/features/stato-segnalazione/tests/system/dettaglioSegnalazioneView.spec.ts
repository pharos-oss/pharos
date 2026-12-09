import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GestoreIntegrazioni } from '../../../invio-integrazioni/services/gestoreIntegrazioni.ts'
import type { GestoreConsultazioneSegnalazioni } from '../../services/gestoreConsultazioneSegnalazioni.ts'
import type { DettaglioSegnalazione } from '../../types/statoSegnalazione.ts'
import DettaglioSegnalazioneView from '../../views/dettaglioSegnalazioneView.vue'

vi.mock('../../../../core/supabase/client', () => ({
  getSupabaseClient: vi.fn(),
  supabase: null,
}))

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }))

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { idPratica: 'p-1' } }),
  useRouter: () => ({ replace }),
}))

function creaDettaglio(overrides: Partial<DettaglioSegnalazione> = {}): DettaglioSegnalazione {
  return {
    id: 'p-1',
    codicePratica: '#SGN-2026-0042',
    tipologia: 'MOLESTIE_MORALI_MOBBING',
    statoCorrente: 'IN_LAVORAZIONE',
    solaLettura: false,
    dataInvio: '2026-11-05T10:22:00Z',
    numeroAllegati: 3,
    cronologia: [
      {
        id: 's3',
        stato: 'IN_LAVORAZIONE',
        data: '2026-11-12T08:45:00Z',
        corrente: true,
        note: [
          {
            id: 'n2',
            testo: 'Colloquio conoscitivo fissato per il 20/11 alle ore 10:00.',
            dataInserimento: '2026-11-12T08:45:00Z',
          },
        ],
      },
      {
        id: 's2',
        stato: 'PRESA_IN_CARICO',
        data: '2026-11-08T13:30:00Z',
        corrente: false,
        note: [
          {
            id: 'n1',
            testo: null,
            motivoNonLeggibile: 'DIARIO_BLOCCATO',
            dataInserimento: '2026-11-08T13:31:00Z',
          },
        ],
      },
      { id: 's1', stato: 'INVIATA', data: '2026-11-05T10:22:00Z', corrente: false, note: [] },
    ],
    ...overrides,
  }
}

function monta(ottieniDettaglio: GestoreConsultazioneSegnalazioni['ottieniDettaglio']) {
  const gestore = { ottieniDettaglio } as unknown as GestoreConsultazioneSegnalazioni
  return mount(DettaglioSegnalazioneView, {
    props: { gestoreConsultazione: gestore },
    global: { plugins: [PrimeVue] },
  })
}

describe('DettaglioSegnalazioneView (MU_06 / SC_U_05)', () => {
  beforeEach(() => {
    replace.mockClear()
    setActivePinia(createPinia())
  })

  it('TC-UNIT-603.01 — mostra stato, codice, riepilogo e cronologia con le note del CDF', async () => {
    const ottieniDettaglio = vi.fn().mockResolvedValue(creaDettaglio())
    const wrapper = monta(ottieniDettaglio)
    await flushPromises()

    expect(ottieniDettaglio).toHaveBeenCalledWith('p-1')
    expect(wrapper.get('[data-testid="badge-stato"]').text()).toBe('In lavorazione')
    expect(wrapper.get('[data-testid="codice-pratica"]').text()).toBe('#SGN-2026-0042')
    expect(wrapper.get('[data-testid="tipologia"]').text()).toBe('Molestie morali / Mobbing')
    expect(wrapper.get('[data-testid="data-invio"]').text()).toBe('05/11/2026')
    expect(wrapper.get('[data-testid="numero-allegati"]').text()).toBe('3 allegati')

    const voci = wrapper.findAll('[data-testid="voce-cronologia"]')
    expect(voci).toHaveLength(3)
    expect(voci[0].text()).toContain('In lavorazione')
    expect(voci[0].text()).toContain('Colloquio conoscitivo fissato per il 20/11 alle ore 10:00.')
    expect(voci[0].attributes('aria-current')).toBe('step')
    expect(voci[2].text()).toContain('Inviata')
  })

  it('TC-UNIT-603.02 — indica che la nota non è leggibile quando il diario è bloccato', async () => {
    const wrapper = monta(vi.fn().mockResolvedValue(creaDettaglio()))
    await flushPromises()

    const nonLeggibile = wrapper.get('[data-testid="nota-non-leggibile"]')
    expect(nonLeggibile.text()).toContain('Sblocca il diario')
  })

  it('TC-UNIT-603.03 — con note illeggibili offre lo sblocco del diario nella pagina', async () => {
    const wrapper = monta(vi.fn().mockResolvedValue(creaDettaglio()))
    await flushPromises()

    const sblocco = wrapper.get('[data-testid="sblocco-note"]')
    expect(sblocco.text()).toContain('non si trovano nel diario')
    expect(wrapper.find('[data-testid="sblocco-diario"]').exists()).toBe(true)
  })

  it('TC-UNIT-603.04 — senza note illeggibili non mostra lo sblocco', async () => {
    const dettaglio = creaDettaglio({
      cronologia: [{ id: 's1', stato: 'INVIATA', data: '2026-11-05T10:22:00Z', corrente: true, note: [] }],
    })
    const wrapper = monta(vi.fn().mockResolvedValue(dettaglio))
    await flushPromises()
    expect(wrapper.find('[data-testid="sblocco-note"]').exists()).toBe(false)
  })

  it('TC-UNIT-603.05 — usa il singolare per un solo allegato', async () => {
    const wrapper = monta(vi.fn().mockResolvedValue(creaDettaglio({ numeroAllegati: 1 })))
    await flushPromises()
    expect(wrapper.get('[data-testid="numero-allegati"]').text()).toBe('1 allegato')
  })

  it('TC-UNIT-603.06 — segnala la sola lettura per una segnalazione archiviata', async () => {
    const wrapper = monta(
      vi.fn().mockResolvedValue(creaDettaglio({ statoCorrente: 'ARCHIVIATA', solaLettura: true }))
    )
    await flushPromises()

    expect(wrapper.get('[data-testid="avviso-sola-lettura"]').text()).toContain('archiviata')
  })

  it('TC-UNIT-603.07 — non mostra l’avviso di sola lettura per una pratica in lavorazione', async () => {
    const wrapper = monta(vi.fn().mockResolvedValue(creaDettaglio()))
    await flushPromises()
    expect(wrapper.find('[data-testid="avviso-sola-lettura"]').exists()).toBe(false)
  })

  it('TC-UNIT-603.08 — reindirizza all’elenco con avviso se il dettaglio non si carica (UC_04 4.a2)', async () => {
    monta(vi.fn().mockRejectedValue(new Error('rete')))
    await flushPromises()

    expect(replace).toHaveBeenCalledWith({ name: 'pratiche-utente', query: { errore: 'dettaglio' } })
  })

  it('TC-UNIT-603.09 — torna all’elenco con il pulsante indietro, senza errore', async () => {
    const wrapper = monta(vi.fn().mockResolvedValue(creaDettaglio()))
    await flushPromises()

    await wrapper.get('[data-testid="indietro"]').trigger('click')

    expect(replace).toHaveBeenCalledWith({ name: 'pratiche-utente', query: undefined })
  })

  it('TC-UNIT-603.10 — ricarica i dati con il pulsante Aggiorna', async () => {
    const ottieniDettaglio = vi.fn().mockResolvedValue(creaDettaglio())
    const wrapper = monta(ottieniDettaglio)
    await flushPromises()

    await wrapper.get('[data-testid="aggiorna-dettaglio"]').trigger('click')
    await flushPromises()

    expect(ottieniDettaglio).toHaveBeenCalledTimes(2)
  })

  it('TC-UNIT-603.11 — mostra il modulo di risposta solo mentre la pratica è in attesa di integrazioni', async () => {
    const gestoreIntegrazioni = {
      inviaIntegrazione: vi.fn(),
    } as unknown as GestoreIntegrazioni
    const richiesta = creaDettaglio({
      statoCorrente: 'IN_ATTESA_INTEGRAZIONI',
      cronologia: [
        {
          id: 's4',
          stato: 'IN_ATTESA_INTEGRAZIONI',
          data: '2026-11-15T08:45:00Z',
          corrente: true,
          note: [
            {
              id: 'n3',
              testo: 'Invia la documentazione richiesta.',
              dataInserimento: '2026-11-15T08:45:00Z',
            },
          ],
        },
      ],
    })
    const wrapper = mount(DettaglioSegnalazioneView, {
      props: {
        gestoreConsultazione: {
          ottieniDettaglio: vi.fn().mockResolvedValue(richiesta),
        } as unknown as GestoreConsultazioneSegnalazioni,
        gestoreIntegrazioni,
        idUtente: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        chiavePubblicaCDF: {} as CryptoKey,
        keyVersionId: 'cdf-key-v1',
        eventiDiario: [],
      },
      global: { plugins: [PrimeVue] },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Rispondi alla richiesta di integrazioni')
    expect(wrapper.text()).toContain('Invia la documentazione richiesta.')
    expect(wrapper.find('[data-testid="invio-integrazioni-form"]').exists()).toBe(true)
  })
})
