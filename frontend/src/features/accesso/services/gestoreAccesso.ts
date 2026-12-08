import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { RuoloSistema } from '../../../core/stores/sessione'

const RUOLI: readonly RuoloSistema[] = ['UTENTE', 'CDF', 'AUDIT_AUTORIZZATO']

/** Parte dello store di sessione usata dall'accesso (permette di testare senza Pinia). */
export interface SessioneAccesso {
  impostaSessioneUtente(params: { idUtente: string; ruolo: RuoloSistema }): void
  azzeraSessione(): void
}

export class ErroreAccesso extends Error {}

/** Dati per attivare il secondo fattore: QR da inquadrare con l'app di autenticazione e chiave a mano. */
export interface AttivazioneMfa {
  fattoreId: string
  qrCode: string
  segreto: string
}

/** Secondo fattore del CDF: già attivo (basta il codice) oppure da attivare. */
export type StatoMfa = { attivo: true; fattoreId: string } | { attivo: false }

/** Il ruolo è deciso dal server (`app_metadata.ruolo`): l'utente non può modificarlo. */
export function ruoloDaUtente(utente: Pick<User, 'app_metadata'>): RuoloSistema | null {
  const ruolo = utente.app_metadata?.ruolo
  return RUOLI.includes(ruolo as RuoloSistema) ? (ruolo as RuoloSistema) : null
}

/** Pagina di partenza dopo l'accesso, in base al ruolo. */
export function paginaIniziale(ruolo: RuoloSistema): string {
  return ruolo === 'CDF' ? '/cdf' : '/segnalazioni/nuova'
}

export class GestoreAccesso {
  #ripristino: Promise<void> | null = null

  constructor(
    private readonly client: Pick<SupabaseClient, 'auth'> | null,
    private readonly sessione: SessioneAccesso,
  ) {}

  /** Accesso con credenziali istituzionali. Messaggio d'errore volutamente generico. */
  async accedi(email: string, password: string): Promise<RuoloSistema> {
    if (!this.client) throw new ErroreAccesso('Servizio non configurato: riprova più tardi.')
    const { data, error } = await this.client.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error || !data.user) throw new ErroreAccesso('Credenziali non valide.')
    const ruolo = ruoloDaUtente(data.user)
    if (!ruolo) {
      await this.client.auth.signOut()
      throw new ErroreAccesso('Questo account non è abilitato a usare Pharos.')
    }
    this.sessione.impostaSessioneUtente({ idUtente: data.user.id, ruolo })
    return ruolo
  }

  /** Vero se la sessione ha già superato il secondo fattore (livello aal2). */
  async mfaCompletata(): Promise<boolean> {
    if (!this.client) return false
    const { data, error } = await this.client.auth.mfa.getAuthenticatorAssuranceLevel()
    return !error && data?.currentLevel === 'aal2'
  }

  /** Controlla se l'account ha già un'app di autenticazione collegata e confermata. */
  async statoMfa(): Promise<StatoMfa> {
    if (!this.client) throw new ErroreAccesso('Servizio non configurato: riprova più tardi.')
    const { data, error } = await this.client.auth.mfa.listFactors()
    if (error) throw new ErroreAccesso('Impossibile leggere lo stato della verifica in due passaggi.')
    const confermato = data.totp[0]
    return confermato ? { attivo: true, fattoreId: confermato.id } : { attivo: false }
  }

  /** Prepara l'attivazione: scarta i tentativi lasciati a metà e ne crea uno nuovo. */
  async avviaAttivazioneMfa(): Promise<AttivazioneMfa> {
    if (!this.client) throw new ErroreAccesso('Servizio non configurato: riprova più tardi.')
    const { data: fattori } = await this.client.auth.mfa.listFactors()
    for (const f of fattori?.all ?? []) {
      if (f.factor_type === 'totp' && f.status === 'unverified') {
        await this.client.auth.mfa.unenroll({ factorId: f.id })
      }
    }
    const { data, error } = await this.client.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Pharos',
    })
    if (error || !data) throw new ErroreAccesso('Impossibile avviare l’attivazione. Riprova.')
    return { fattoreId: data.id, qrCode: data.totp.qr_code, segreto: data.totp.secret }
  }

  /** Verifica il codice a 6 cifre: se è giusto la sessione passa al livello aal2. */
  async verificaCodiceMfa(fattoreId: string, codice: string): Promise<void> {
    if (!this.client) throw new ErroreAccesso('Servizio non configurato: riprova più tardi.')
    const { error } = await this.client.auth.mfa.challengeAndVerify({
      factorId: fattoreId,
      code: codice.replace(/\s/g, ''),
    })
    if (error) throw new ErroreAccesso('Codice non valido o scaduto. Riprova.')
  }

  /** Esce e svuota lo stato in memoria (compresa la chiave del diario). */
  async esci(): Promise<void> {
    this.sessione.azzeraSessione()
    if (this.client) await this.client.auth.signOut()
  }

  /** Al caricamento della pagina riprende l'eventuale sessione salvata dal browser. Eseguito una volta sola. */
  ripristina(): Promise<void> {
    this.#ripristino ??= this.#leggiSessione()
    return this.#ripristino
  }

  async #leggiSessione(): Promise<void> {
    if (!this.client) return
    const { data } = await this.client.auth.getSession()
    const utente = data.session?.user
    const ruolo = utente ? ruoloDaUtente(utente) : null
    if (utente && ruolo) this.sessione.impostaSessioneUtente({ idUtente: utente.id, ruolo })
  }
}

export interface DatiRotta {
  path: string
  meta: { pubblica?: boolean; area?: string; mfa?: boolean }
}

export const PAGINA_MFA = '/accesso/mfa'

/**
 * Regola di accesso alle pagine: senza accesso si va su /accesso; l'area CDF è solo per il CDF,
 * le altre pagine solo per l'utente. L'autorizzazione vera resta sul server (RLS e Edge Function).
 */
export function destinazioneConsentita(
  rotta: DatiRotta,
  ruolo: RuoloSistema | null,
  mfaCompletata: boolean,
): true | string {
  if (rotta.meta.pubblica) {
    if (!ruolo || rotta.path !== '/accesso') return true
    // L'account di audit non ha pagine in quest'app: resta su /accesso (altrimenti rimbalza all'infinito).
    if (ruolo === 'AUDIT_AUTORIZZATO') return true
    return ruolo === 'CDF' && !mfaCompletata ? PAGINA_MFA : paginaIniziale(ruolo)
  }
  if (!ruolo) return '/accesso'
  // Pagina del secondo fattore: solo per il CDF che non l'ha ancora superato.
  if (rotta.meta.mfa) {
    if (ruolo !== 'CDF') return paginaIniziale(ruolo)
    return mfaCompletata ? '/cdf' : true
  }
  const areaCdf = rotta.meta.area === 'cdf'
  // L'area CDF richiede anche il secondo fattore (il server lo pretende: livello aal2).
  if (areaCdf && ruolo === 'CDF' && !mfaCompletata) return PAGINA_MFA
  if (areaCdf && ruolo !== 'CDF') return paginaIniziale(ruolo)
  if (!areaCdf && ruolo === 'CDF') return '/cdf'
  if (ruolo === 'AUDIT_AUTORIZZATO') return '/accesso'
  return true
}
