import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gestoreCifraturaClient } from '../../../crypto/gestoreCifraturaClient'

const removeAllChannelsMock = vi.fn()

vi.mock('../../../supabase/client', () => ({
  supabase: {
    removeAllChannels: () => removeAllChannelsMock(),
  },
}))

import { useSessioneStore } from '../../sessione'

function creaMockStorage(): Storage {
  const store = new Map<string, string>()

  return new Proxy(
    {
      get length() {
        return store.size
      },
      clear() {
        store.clear()
      },
      getItem(key: string) {
        return store.get(key) ?? null
      },
      key(index: number) {
        return Array.from(store.keys())[index] ?? null
      },
      removeItem(key: string) {
        store.delete(key)
      },
      setItem(key: string, value: string) {
        store.set(key, value)
      },
    } as Storage,
    {
      ownKeys() {
        return Array.from(store.keys())
      },
      getOwnPropertyDescriptor(_target, prop) {
        if (typeof prop === 'string' && store.has(prop)) {
          return { enumerable: true, configurable: true, value: store.get(prop) }
        }
        return undefined
      },
    }
  )
}

function installaMockStorage(): { local: Storage; session: Storage } {
  const local = creaMockStorage()
  const session = creaMockStorage()
  Object.defineProperty(window, 'localStorage', {
    value: local,
    configurable: true,
    writable: true,
  })
  Object.defineProperty(window, 'sessionStorage', {
    value: session,
    configurable: true,
    writable: true,
  })
  return { local, session }
}

describe('useSessioneStore — stato sessione e igiene chiave in RAM', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    gestoreCifraturaClient.blocca()
    installaMockStorage()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    gestoreCifraturaClient.blocca()
  })

  it('parte in stato non autenticato con diario bloccato', () => {
    const store = useSessioneStore()

    expect(store.idUtente).toBeNull()
    expect(store.idDiario).toBeNull()
    expect(store.ruolo).toBeNull()
    expect(store.diarioSbloccato).toBe(false)
    expect(store.isAutenticato).toBe(false)
  })

  it('impostaSessioneUtente salva identità, ruolo e default idDiario = idUtente', () => {
    const store = useSessioneStore()

    store.impostaSessioneUtente({ idUtente: 'u-1', ruolo: 'UTENTE' })

    expect(store.idUtente).toBe('u-1')
    expect(store.idDiario).toBe('u-1')
    expect(store.ruolo).toBe('UTENTE')
    expect(store.isAutenticato).toBe(true)
    expect(store.diarioSbloccato).toBe(false)
  })

  it('impostaSessioneUtente rispetta un idDiario esplicito e riflette lo stato sbloccato', () => {
    vi.spyOn(gestoreCifraturaClient, 'isSbloccato').mockReturnValue(true)
    const store = useSessioneStore()

    store.impostaSessioneUtente({
      idUtente: 'u-1',
      idDiario: 'diario-42',
      ruolo: 'UTENTE',
    })

    expect(store.idDiario).toBe('diario-42')
    expect(store.diarioSbloccato).toBe(true)
  })

  it('blocca automaticamente il diario allo scadere del timeout di inattività', () => {
    vi.spyOn(gestoreCifraturaClient, 'isSbloccato').mockReturnValue(true)
    const bloccaSpy = vi.spyOn(gestoreCifraturaClient, 'blocca')
    const store = useSessioneStore()

    store.impostaTimeoutInattivita(5_000)
    store.notificaDiarioSbloccato()
    expect(store.diarioSbloccato).toBe(true)

    vi.advanceTimersByTime(4_999)
    expect(store.diarioSbloccato).toBe(true)
    expect(bloccaSpy).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(store.diarioSbloccato).toBe(false)
    expect(bloccaSpy).toHaveBeenCalledTimes(1)
  })

  it('registraAttivita rinnova il timer di inattività quando il diario è sbloccato', () => {
    vi.spyOn(gestoreCifraturaClient, 'isSbloccato').mockReturnValue(true)
    const bloccaSpy = vi.spyOn(gestoreCifraturaClient, 'blocca')
    const store = useSessioneStore()

    store.impostaTimeoutInattivita(5_000)
    store.notificaDiarioSbloccato()

    vi.advanceTimersByTime(4_000)
    store.registraAttivita()

    vi.advanceTimersByTime(4_000)
    expect(store.diarioSbloccato).toBe(true)
    expect(bloccaSpy).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1_000)
    expect(store.diarioSbloccato).toBe(false)
    expect(bloccaSpy).toHaveBeenCalledTimes(1)
  })

  it('bloccaDiario azzera la chiave in RAM mantenendo la sessione autenticata', () => {
    vi.spyOn(gestoreCifraturaClient, 'isSbloccato').mockReturnValue(true)
    const bloccaSpy = vi.spyOn(gestoreCifraturaClient, 'blocca')
    const store = useSessioneStore()

    store.impostaSessioneUtente({ idUtente: 'u-1', ruolo: 'UTENTE' })
    store.notificaDiarioSbloccato()
    store.bloccaDiario()

    expect(bloccaSpy).toHaveBeenCalledTimes(1)
    expect(store.diarioSbloccato).toBe(false)
    expect(store.isAutenticato).toBe(true)
    expect(store.idUtente).toBe('u-1')
  })

  it('azzeraSessione blocca il diario e pulisce tutti i metadati di sessione', () => {
    vi.spyOn(gestoreCifraturaClient, 'isSbloccato').mockReturnValue(true)
    const bloccaSpy = vi.spyOn(gestoreCifraturaClient, 'blocca')
    const store = useSessioneStore()

    store.impostaSessioneUtente({ idUtente: 'u-1', idDiario: 'd-1', ruolo: 'UTENTE' })
    store.azzeraSessione()

    expect(bloccaSpy).toHaveBeenCalledTimes(1)
    expect(store.idUtente).toBeNull()
    expect(store.idDiario).toBeNull()
    expect(store.ruolo).toBeNull()
    expect(store.diarioSbloccato).toBe(false)
    expect(store.isAutenticato).toBe(false)
  })
})

describe('useSessioneStore — Panic Button (ADR-002 §4.6)', () => {
  let replaceSpy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    setActivePinia(createPinia())
    gestoreCifraturaClient.blocca()
    installaMockStorage()
    removeAllChannelsMock.mockClear()

    replaceSpy = vi.fn()
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      ...window.location,
      replace: replaceSpy,
    } as unknown as Location)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    gestoreCifraturaClient.blocca()
  })

  it('azzera RAM, rimuove token Supabase dallo storage ed esegue redirect immediato', () => {
    vi.spyOn(gestoreCifraturaClient, 'isSbloccato').mockReturnValue(true)
    const bloccaSpy = vi.spyOn(gestoreCifraturaClient, 'blocca')

    window.localStorage.setItem('sb-pharos-auth-token', 'jwt-segreto')
    window.localStorage.setItem('custom-supabase-cache', 'dati')
    window.localStorage.setItem('preferenza-tema', 'chiaro')
    window.sessionStorage.setItem('stato-temporaneo', 'attivo')

    const store = useSessioneStore()
    store.impostaSessioneUtente({ idUtente: 'u-1', ruolo: 'UTENTE' })
    store.attivaPanicButton('https://www.unisa.it')

    expect(bloccaSpy).toHaveBeenCalled()
    expect(removeAllChannelsMock).toHaveBeenCalledTimes(1)
    expect(store.isAutenticato).toBe(false)
    expect(store.diarioSbloccato).toBe(false)
    expect(window.localStorage.getItem('sb-pharos-auth-token')).toBeNull()
    expect(window.localStorage.getItem('custom-supabase-cache')).toBeNull()
    expect(window.localStorage.getItem('preferenza-tema')).toBe('chiaro')
    expect(window.sessionStorage.length).toBe(0)
    expect(replaceSpy).toHaveBeenCalledWith('https://www.unisa.it')
  })

  it('usa l’URL di uscita neutro predefinito se non specificato', () => {
    const store = useSessioneStore()
    store.attivaPanicButton()

    expect(replaceSpy).toHaveBeenCalledTimes(1)
    expect(replaceSpy.mock.calls[0]?.[0]).toMatch(/^https:\/\//)
  })

  it('garantisce comunque il redirect se lo storage browser solleva un errore', () => {
    vi.spyOn(window.sessionStorage, 'clear').mockImplementation(() => {
      throw new DOMException('SecurityError')
    })

    const store = useSessioneStore()
    expect(() => store.attivaPanicButton('https://www.google.it')).not.toThrow()
    expect(replaceSpy).toHaveBeenCalledWith('https://www.google.it')
  })
})
