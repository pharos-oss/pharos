import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../../core/supabase/client', () => ({ getSupabaseClient: vi.fn(), supabase: null }))

import SbloccoDiario from '../../components/SbloccoDiario.vue'
import { ErroreDiario } from '../../services/gestoreSbloccoDiario'

function gestoreFinto(stato: 'assente' | 'presente') {
  return {
    stato: vi.fn().mockResolvedValue(stato),
    sblocca: vi.fn().mockResolvedValue(undefined),
    crea: vi.fn().mockResolvedValue('AAAA-BBBB-CCCC'),
    completaCreazione: vi.fn(),
  }
}
const monta = (g: ReturnType<typeof gestoreFinto>) =>
  mount(SbloccoDiario, { props: { gestore: g as never }, global: { plugins: [PrimeVue] } })

describe('SbloccoDiario', () => {
  it('TC-UNIT-601.01 — diario esistente: chiede la passphrase e sblocca', async () => {
    const g = gestoreFinto('presente')
    const w = monta(g)
    await flushPromises()
    await w.get('#sblocco-passphrase').setValue('la-mia-passphrase')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(g.sblocca).toHaveBeenCalledWith('la-mia-passphrase')
    expect(w.emitted('sbloccato')).toHaveLength(1)
  })

  it('TC-UNIT-601.02 — passphrase errata: mostra l’errore e non sblocca', async () => {
    const g = gestoreFinto('presente')
    g.sblocca.mockRejectedValue(new ErroreDiario('Password errata!'))
    const w = monta(g)
    await flushPromises()
    await w.get('#sblocco-passphrase').setValue('sbagliata')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.get('[data-testid="errore-diario"]').text()).toContain('Password errata!')
    expect(w.emitted('sbloccato')).toBeUndefined()
  })

  it('TC-UNIT-601.03 — primo uso: passphrase diverse → errore, nulla creato', async () => {
    const g = gestoreFinto('assente')
    const w = monta(g)
    await flushPromises()
    await w.get('#sblocco-passphrase').setValue('una-passphrase-1')
    await w.get('#sblocco-conferma').setValue('una-passphrase-2')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(g.crea).not.toHaveBeenCalled()
    expect(w.get('[data-testid="errore-diario"]').text()).toContain('non coincidono')
  })
})
