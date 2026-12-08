import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { RuoloSistema } from '../../../core/stores/sessione'

const RUOLI: readonly RuoloSistema[] = ['UTENTE', 'CDF', 'AUDIT_AUTORIZZATO']

/** Parte dello store di sessione usata dall'accesso (permette di testare senza Pinia). */
export interface SessioneAccesso {
  impostaSessioneUtente(params: { idUtente: string; ruolo: RuoloSistema }): void
  azzeraSessione(): void
}

export class ErroreAccesso extends Error {}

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
  meta: { pubblica?: boolean; area?: string }
}

/**
 * Regola di accesso alle pagine: senza accesso si va su /accesso; l'area CDF è solo per il CDF,
 * le altre pagine solo per l'utente. L'autorizzazione vera resta sul server (RLS e Edge Function).
 */
export function destinazioneConsentita(
  rotta: DatiRotta,
  ruolo: RuoloSistema | null,
): true | string {
  if (rotta.meta.pubblica) return ruolo && rotta.path === '/accesso' ? paginaIniziale(ruolo) : true
  if (!ruolo) return '/accesso'
  const areaCdf = rotta.meta.area === 'cdf'
  if (areaCdf && ruolo !== 'CDF') return paginaIniziale(ruolo)
  if (!areaCdf && ruolo === 'CDF') return '/cdf'
  if (ruolo === 'AUDIT_AUTORIZZATO') return '/accesso'
  return true
}
