import type { SupabaseClient } from '@supabase/supabase-js'
import {
  ErroreCifraturaClient,
  type BundleChiaveDiario,
  type GestoreCifraturaClient,
} from '../../../core/crypto/gestoreCifraturaClient'

export type StatoDiario = 'assente' | 'presente'

export class ErroreDiario extends Error {}

/** Parte dello store di sessione usata qui (permette di testare senza Pinia). */
export interface SessioneDiario {
  idUtente: string | null
  notificaDiarioSbloccato(): void
}

/**
 * Crea o sblocca il diario personale. La chiave del diario nasce e resta nel browser:
 * al server va solo il "bundle" cifrato con la passphrase (e con la Recovery Key).
 */
export class GestoreSbloccoDiario {
  #bundle: BundleChiaveDiario | null = null

  constructor(
    private readonly client: Pick<SupabaseClient, 'from'> | null,
    private readonly cifratore: Pick<
      GestoreCifraturaClient,
      'inizializzaChiaveDiario' | 'sbloccaConPassphrase' | 'blocca'
    >,
    private readonly sessione: SessioneDiario,
  ) {}

  private idUtente(): string {
    if (!this.client || !this.sessione.idUtente) {
      throw new ErroreDiario('Sessione non disponibile: accedi di nuovo.')
    }
    return this.sessione.idUtente
  }

  /** Il diario esiste già sul server? In quel caso si sblocca, altrimenti si crea. */
  async stato(): Promise<StatoDiario> {
    const idUtente = this.idUtente()
    const { data, error } = await this.client!
      .from('diario')
      .select('key_bundle')
      .eq('owner_id', idUtente)
      .maybeSingle()
    if (error) throw new ErroreDiario('Impossibile leggere il diario: riprova tra poco.')
    this.#bundle = (data?.key_bundle as BundleChiaveDiario | undefined) ?? null
    return this.#bundle ? 'presente' : 'assente'
  }

  async sblocca(passphrase: string): Promise<void> {
    if (!this.#bundle) await this.stato()
    if (!this.#bundle) throw new ErroreDiario('Diario non trovato.')
    try {
      await this.cifratore.sbloccaConPassphrase({ passphrase, bundle: this.#bundle })
    } catch {
      throw new ErroreDiario('Password errata!')
    }
    this.sessione.notificaDiarioSbloccato()
  }

  /**
   * Crea il diario. Restituisce la Recovery Key, da mostrare una sola volta.
   * Il diario risulta sbloccato solo dopo `completaCreazione()`, cioè quando l'utente l'ha salvata.
   */
  async crea(passphrase: string): Promise<string> {
    const idUtente = this.idUtente()
    let risultato
    try {
      risultato = await this.cifratore.inizializzaChiaveDiario({ passphrase })
    } catch (e) {
      throw new ErroreDiario(
        e instanceof ErroreCifraturaClient ? e.message : 'Creazione del diario non riuscita.',
      )
    }
    const { error } = await this.client!.from('diario').insert({
      owner_id: idUtente,
      cifrato: true,
      key_bundle: risultato.bundle,
    })
    if (error) {
      this.cifratore.blocca()
      throw new ErroreDiario('Impossibile salvare il diario: riprova tra poco.')
    }
    return risultato.recoveryKeyFormattata
  }

  completaCreazione(): void {
    this.sessione.notificaDiarioSbloccato()
  }
}
