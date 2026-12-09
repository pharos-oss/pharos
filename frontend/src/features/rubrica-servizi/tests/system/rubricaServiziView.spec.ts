import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import { describe, expect, it, vi } from 'vitest'
import { GestoreRubrica } from '../../services/gestoreRubrica.ts'
import RubricaServiziView from '../../views/rubricaServiziView.vue'
import type { ServizioTerritoriale } from '../../types/rubrica.ts'

vi.mock('../../../../core/supabase/client', () => ({ getSupabaseClient: vi.fn() }))

const base = {
  descrizione: null,
  email: null,
  url: null,
  aggiornatoIl: '2026-12-10T00:00:00Z',
}
const nazionale: ServizioTerritoriale = {
  ...base, id: 'n', nome: 'Linea 1522', categoria: 'EMERGENZA_NAZIONALE', indirizzo: null, ambito: 'NAZIONALE', telefono: '1522',
}
const padova: ServizioTerritoriale = {
  ...base, id: 'p', nome: 'Centro Padova', categoria: 'CENTRO_ANTIVIOLENZA', indirizzo: 'Via Roma 1', ambito: 'Padova', telefono: '049 1',
}

function monta(remoto: () => Promise<ServizioTerritoriale[]>, copia: ServizioTerritoriale[] = []) {
  const gestoreRubrica = new GestoreRubrica({
    remoto: { elenca: remoto },
    archivio: { salva: async () => undefined, leggi: async () => copia },
  })
  return mount(RubricaServiziView, {
    props: { gestoreRubrica },
    global: { plugins: [PrimeVue] },
  })
}

describe('rubricaServiziView', () => {
  it('TC-UNIT-602.01 — mostra schede, avviso privacy e azioni di contatto', async () => {
    const w = monta(async () => [nazionale, padova])
    await flushPromises()
    expect(w.findAll('[data-testid="scheda-servizio"]')).toHaveLength(2)
    expect(w.find('[data-testid="avviso-privacy"]').exists()).toBe(true)
    expect(w.find('[data-testid="azione-chiama"]').attributes('href')).toBe('tel:1522')
    expect(w.find('[data-testid="azione-mappa"]').attributes('rel')).toBe('noopener noreferrer')
  })

  it('TC-UNIT-602.02 — la ricerca senza risultati propone i contatti nazionali', async () => {
    const w = monta(async () => [nazionale, padova])
    await flushPromises()
    await w.find('[data-testid="ricerca-servizi"]').setValue('Napoli')
    expect(w.find('[data-testid="nessun-risultato"]').exists()).toBe(true)
    const schede = w.findAll('[data-testid="scheda-servizio"]')
    expect(schede).toHaveLength(1)
    expect(schede[0].text()).toContain('Linea 1522')
  })

  it('TC-UNIT-602.03 — il filtro per categoria restringe l’elenco', async () => {
    const w = monta(async () => [nazionale, padova])
    await flushPromises()
    const chip = w.findAll('[data-testid="chip-categoria"]').find((c) => c.text() === 'Centri antiviolenza')!
    await chip.trigger('click')
    expect(chip.attributes('aria-pressed')).toBe('true')
    expect(w.findAll('[data-testid="scheda-servizio"]')).toHaveLength(1)
  })

  it('TC-UNIT-602.04 — offline mostra l’avviso e la copia salvata senza il link mappa', async () => {
    const w = monta(async () => Promise.reject(new Error('offline')), [padova])
    await flushPromises()
    expect(w.find('[data-testid="avviso-offline"]').exists()).toBe(true)
    expect(w.findAll('[data-testid="scheda-servizio"]')).toHaveLength(1)
    expect(w.find('[data-testid="azione-mappa"]').exists()).toBe(false)
  })

  it('TC-UNIT-602.05 — senza rete né copia mostra i numeri di emergenza', async () => {
    const w = monta(async () => Promise.reject(new Error('offline')))
    await flushPromises()
    expect(w.find('[data-testid="avviso-emergenza"]').exists()).toBe(true)
    expect(w.text()).toContain('1522')
    expect(w.text()).toContain('112')
  })

  it('TC-UNIT-602.06 — annuncia agli screen reader il numero di risultati della ricerca', async () => {
    const w = monta(async () => [nazionale, padova])
    await flushPromises()
    expect(w.find('[data-testid="annuncio-risultati"]').text()).toBe('2 servizi trovati.')
    await w.find('[data-testid="ricerca-servizi"]').setValue('inesistente')
    expect(w.find('[data-testid="annuncio-risultati"]').text()).toBe('Nessun servizio trovato.')
  })

  it('TC-UNIT-602.07 — il sito web con schema non http(s) non diventa un link', async () => {
    const w = monta(async () => [{ ...padova, url: 'javascript:alert(1)' }])
    await flushPromises()
    expect(w.find('[data-testid="azione-sito"]').exists()).toBe(false)
  })
})
