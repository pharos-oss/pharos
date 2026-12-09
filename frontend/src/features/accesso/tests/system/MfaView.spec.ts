import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { push, accesso } = vi.hoisted(() => ({
  push: vi.fn(),
  accesso: { statoMfa: vi.fn(), avviaAttivazioneMfa: vi.fn(), verificaCodiceMfa: vi.fn() },
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))
vi.mock('../../../../core/composizione', () => ({ gestoreAccesso: accesso }))
vi.mock('../../../../core/supabase/client', () => ({ getSupabaseClient: vi.fn(), supabase: null }))

import MfaView from '../../views/MfaView.vue'

function monta() {
  return mount(MfaView, { global: { plugins: [PrimeVue] } })
}

describe('MfaView (verifica in due passaggi del CDF)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('TC-UNIT-600.01 — al primo accesso mostra QR e chiave, poi verifica il codice e porta all’area CDF', async () => {
    accesso.statoMfa.mockResolvedValue({ attivo: false })
    accesso.avviaAttivazioneMfa.mockResolvedValue({ fattoreId: 'f1', qrCode: 'data:image/svg+xml;utf8,<svg/>', segreto: 'ABCDEF' })
    accesso.verificaCodiceMfa.mockResolvedValue(undefined)
    const w = monta()
    await flushPromises()

    expect(w.find('[data-testid="attivazione-mfa"]').exists()).toBe(true)
    expect(w.get('[data-testid="segreto-mfa"]').text()).toBe('ABCDEF')

    await w.get('[data-testid="mfa-codice"]').setValue('123456')
    await w.get('form').trigger('submit')
    await flushPromises()

    expect(accesso.verificaCodiceMfa).toHaveBeenCalledWith('f1', '123456')
    expect(push).toHaveBeenCalledWith('/cdf')
  })

  it('TC-UNIT-600.02 — se il secondo fattore è già attivo chiede solo il codice, senza QR', async () => {
    accesso.statoMfa.mockResolvedValue({ attivo: true, fattoreId: 'f9' })
    const w = monta()
    await flushPromises()
    expect(w.find('[data-testid="attivazione-mfa"]').exists()).toBe(false)
    expect(accesso.avviaAttivazioneMfa).not.toHaveBeenCalled()
    expect(w.find('[data-testid="mfa-codice"]').exists()).toBe(true)
  })

  it('TC-UNIT-600.03 — con un codice sbagliato mostra l’errore e non cambia pagina', async () => {
    accesso.statoMfa.mockResolvedValue({ attivo: true, fattoreId: 'f9' })
    accesso.verificaCodiceMfa.mockRejectedValue(new Error('Codice non valido o scaduto. Riprova.'))
    const w = monta()
    await flushPromises()
    await w.get('[data-testid="mfa-codice"]').setValue('000000')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.get('[data-testid="errore-mfa"]').text()).toContain('Codice non valido')
    expect(push).not.toHaveBeenCalled()
  })
})
