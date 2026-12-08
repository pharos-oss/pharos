import { describe, expect, it, vi } from 'vitest'
import {
  destinazioneConsentita,
  ErroreAccesso,
  GestoreAccesso,
  paginaIniziale,
  ruoloDaUtente,
} from '../../services/gestoreAccesso'

function sessioneFinta() {
  return { impostaSessioneUtente: vi.fn(), azzeraSessione: vi.fn() }
}

function clientFinto(opzioni: {
  accesso?: { data: { user: unknown }; error: unknown }
  sessione?: unknown
}) {
  return {
    auth: {
      signInWithPassword: vi.fn().mockResolvedValue(opzioni.accesso),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      getSession: vi.fn().mockResolvedValue({ data: { session: opzioni.sessione ?? null } }),
    },
  }
}

const utente = (ruolo: string | undefined) => ({ id: 'u1', app_metadata: { ruolo } })

describe('ruoloDaUtente', () => {
  it('legge il ruolo da app_metadata', () => {
    expect(ruoloDaUtente(utente('CDF') as never)).toBe('CDF')
  })
  it('rifiuta ruoli mancanti o sconosciuti', () => {
    expect(ruoloDaUtente(utente(undefined) as never)).toBeNull()
    expect(ruoloDaUtente(utente('ADMIN') as never)).toBeNull()
  })
})

describe('GestoreAccesso.accedi', () => {
  it('con credenziali valide imposta la sessione e restituisce il ruolo', async () => {
    const sessione = sessioneFinta()
    const client = clientFinto({ accesso: { data: { user: utente('UTENTE') }, error: null } })
    const ruolo = await new GestoreAccesso(client as never, sessione).accedi(' a@b.it ', 'pw')
    expect(ruolo).toBe('UTENTE')
    expect(client.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.it', password: 'pw' })
    expect(sessione.impostaSessioneUtente).toHaveBeenCalledWith({ idUtente: 'u1', ruolo: 'UTENTE' })
  })

  it('con credenziali errate dà un messaggio generico e non imposta la sessione', async () => {
    const sessione = sessioneFinta()
    const client = clientFinto({ accesso: { data: { user: null }, error: new Error('Invalid login') } })
    await expect(new GestoreAccesso(client as never, sessione).accedi('a@b.it', 'x')).rejects.toThrow(
      new ErroreAccesso('Credenziali non valide.'),
    )
    expect(sessione.impostaSessioneUtente).not.toHaveBeenCalled()
  })

  it('un account senza ruolo valido viene disconnesso', async () => {
    const sessione = sessioneFinta()
    const client = clientFinto({ accesso: { data: { user: utente(undefined) }, error: null } })
    await expect(new GestoreAccesso(client as never, sessione).accedi('a@b.it', 'x')).rejects.toBeInstanceOf(
      ErroreAccesso,
    )
    expect(client.auth.signOut).toHaveBeenCalled()
    expect(sessione.impostaSessioneUtente).not.toHaveBeenCalled()
  })

  it('senza client Supabase configurato dà un errore chiaro', async () => {
    await expect(new GestoreAccesso(null, sessioneFinta()).accedi('a@b.it', 'x')).rejects.toBeInstanceOf(
      ErroreAccesso,
    )
  })
})

describe('GestoreAccesso.esci e ripristina', () => {
  it('esci azzera lo stato in memoria e chiude la sessione Supabase', async () => {
    const sessione = sessioneFinta()
    const client = clientFinto({})
    await new GestoreAccesso(client as never, sessione).esci()
    expect(sessione.azzeraSessione).toHaveBeenCalled()
    expect(client.auth.signOut).toHaveBeenCalled()
  })

  it('ripristina riprende la sessione del browser, una sola volta', async () => {
    const sessione = sessioneFinta()
    const client = clientFinto({ sessione: { user: utente('CDF') } })
    const gestore = new GestoreAccesso(client as never, sessione)
    await gestore.ripristina()
    await gestore.ripristina()
    expect(client.auth.getSession).toHaveBeenCalledTimes(1)
    expect(sessione.impostaSessioneUtente).toHaveBeenCalledWith({ idUtente: 'u1', ruolo: 'CDF' })
  })

  it('ripristina senza sessione salvata non imposta nulla', async () => {
    const sessione = sessioneFinta()
    await new GestoreAccesso(clientFinto({}) as never, sessione).ripristina()
    expect(sessione.impostaSessioneUtente).not.toHaveBeenCalled()
  })
})

describe('destinazioneConsentita', () => {
  const privata = { path: '/pratiche', meta: {} }
  const cdf = { path: '/cdf', meta: { area: 'cdf' } }
  const accesso = { path: '/accesso', meta: { pubblica: true } }

  it('senza accesso porta su /accesso', () => {
    expect(destinazioneConsentita(privata, null)).toBe('/accesso')
    expect(destinazioneConsentita(cdf, null)).toBe('/accesso')
    expect(destinazioneConsentita(accesso, null)).toBe(true)
  })
  it("l'utente vede le sue pagine ma non l'area CDF", () => {
    expect(destinazioneConsentita(privata, 'UTENTE')).toBe(true)
    expect(destinazioneConsentita(cdf, 'UTENTE')).toBe(paginaIniziale('UTENTE'))
  })
  it("il CDF vede l'area CDF e non le pagine dell'utente", () => {
    expect(destinazioneConsentita(cdf, 'CDF')).toBe(true)
    expect(destinazioneConsentita(privata, 'CDF')).toBe('/cdf')
  })
  it('chi è già dentro e apre /accesso viene portato alla sua pagina', () => {
    expect(destinazioneConsentita(accesso, 'CDF')).toBe('/cdf')
  })
  it("l'account di audit non ha ancora pagine e resta fuori", () => {
    expect(destinazioneConsentita(privata, 'AUDIT_AUTORIZZATO')).toBe('/accesso')
  })
})
