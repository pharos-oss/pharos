import { describe, expect, it, vi } from 'vitest'
import {
  destinazioneConsentita,
  ErroreAccesso,
  GestoreAccesso,
  PAGINA_MFA,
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
  const paginaMfa = { path: '/accesso/mfa', meta: { mfa: true } }

  it('senza accesso porta su /accesso', () => {
    expect(destinazioneConsentita(privata, null, true)).toBe('/accesso')
    expect(destinazioneConsentita(cdf, null, false)).toBe('/accesso')
    expect(destinazioneConsentita(paginaMfa, null, false)).toBe('/accesso')
    expect(destinazioneConsentita(accesso, null, false)).toBe(true)
  })
  it("l'utente vede le sue pagine ma non l'area CDF né la pagina del secondo fattore", () => {
    expect(destinazioneConsentita(privata, 'UTENTE', true)).toBe(true)
    expect(destinazioneConsentita(cdf, 'UTENTE', true)).toBe(paginaIniziale('UTENTE'))
    expect(destinazioneConsentita(paginaMfa, 'UTENTE', true)).toBe(paginaIniziale('UTENTE'))
  })
  it("il CDF con secondo fattore superato vede l'area CDF e non le pagine dell'utente", () => {
    expect(destinazioneConsentita(cdf, 'CDF', true)).toBe(true)
    expect(destinazioneConsentita(privata, 'CDF', true)).toBe('/cdf')
  })
  it('il CDF senza secondo fattore viene mandato alla verifica in due passaggi', () => {
    expect(destinazioneConsentita(cdf, 'CDF', false)).toBe(PAGINA_MFA)
    expect(destinazioneConsentita(accesso, 'CDF', false)).toBe(PAGINA_MFA)
    expect(destinazioneConsentita(paginaMfa, 'CDF', false)).toBe(true)
  })
  it('il CDF che ha già superato il secondo fattore non rivede la pagina di verifica', () => {
    expect(destinazioneConsentita(paginaMfa, 'CDF', true)).toBe('/cdf')
    expect(destinazioneConsentita(accesso, 'CDF', true)).toBe('/cdf')
  })
  it('chi è già dentro e apre /accesso viene portato alla sua pagina', () => {
    expect(destinazioneConsentita(accesso, 'UTENTE', true)).toBe(paginaIniziale('UTENTE'))
  })
  it("l'account di audit non ha ancora pagine e resta fuori", () => {
    expect(destinazioneConsentita(privata, 'AUDIT_AUTORIZZATO', true)).toBe('/accesso')
  })
  it("l'account di audit su /accesso non viene rimbalzato in un giro infinito", () => {
    expect(destinazioneConsentita(accesso, 'AUDIT_AUTORIZZATO', true)).toBe(true)
  })
})

describe('GestoreAccesso: secondo fattore (TOTP) del CDF', () => {
  function clientMfa(mfa: Record<string, unknown>) {
    return { auth: { mfa } } as unknown as ConstructorParameters<typeof GestoreAccesso>[0]
  }

  it('mfaCompletata è vera solo con livello aal2', async () => {
    const aal = (currentLevel: string) =>
      clientMfa({ getAuthenticatorAssuranceLevel: vi.fn().mockResolvedValue({ data: { currentLevel }, error: null }) })
    expect(await new GestoreAccesso(aal('aal2'), sessioneFinta()).mfaCompletata()).toBe(true)
    expect(await new GestoreAccesso(aal('aal1'), sessioneFinta()).mfaCompletata()).toBe(false)
    expect(await new GestoreAccesso(null, sessioneFinta()).mfaCompletata()).toBe(false)
  })

  it('statoMfa riconosce un fattore già confermato', async () => {
    const g = new GestoreAccesso(
      clientMfa({ listFactors: vi.fn().mockResolvedValue({ data: { totp: [{ id: 'f1' }], all: [] }, error: null }) }),
      sessioneFinta(),
    )
    expect(await g.statoMfa()).toEqual({ attivo: true, fattoreId: 'f1' })
  })

  it('statoMfa segnala che va attivato se non ci sono fattori confermati', async () => {
    const g = new GestoreAccesso(
      clientMfa({ listFactors: vi.fn().mockResolvedValue({ data: { totp: [], all: [] }, error: null }) }),
      sessioneFinta(),
    )
    expect(await g.statoMfa()).toEqual({ attivo: false })
  })

  it("l'attivazione scarta i tentativi a metà e restituisce QR e chiave", async () => {
    const unenroll = vi.fn().mockResolvedValue({ data: {}, error: null })
    const enroll = vi.fn().mockResolvedValue({
      data: { id: 'nuovo', totp: { qr_code: 'data:image/svg+xml;utf8,<svg/>', secret: 'ABCDEF' } },
      error: null,
    })
    const g = new GestoreAccesso(
      clientMfa({
        listFactors: vi.fn().mockResolvedValue({
          data: { totp: [], all: [{ id: 'vecchio', factor_type: 'totp', status: 'unverified' }] },
          error: null,
        }),
        unenroll,
        enroll,
      }),
      sessioneFinta(),
    )
    expect(await g.avviaAttivazioneMfa()).toEqual({
      fattoreId: 'nuovo',
      qrCode: 'data:image/svg+xml;utf8,<svg/>',
      segreto: 'ABCDEF',
    })
    expect(unenroll).toHaveBeenCalledWith({ factorId: 'vecchio' })
  })

  it('verificaCodiceMfa toglie gli spazi dal codice e segnala un codice sbagliato', async () => {
    const challengeAndVerify = vi
      .fn()
      .mockResolvedValueOnce({ data: {}, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'invalid' } })
    const g = new GestoreAccesso(clientMfa({ challengeAndVerify }), sessioneFinta())
    await g.verificaCodiceMfa('f1', '123 456')
    expect(challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f1', code: '123456' })
    await expect(g.verificaCodiceMfa('f1', '000000')).rejects.toBeInstanceOf(ErroreAccesso)
  })
})
