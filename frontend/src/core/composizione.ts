import { supabase } from './supabase/client'
import { useSessioneStore } from './stores/sessione'
import type { Router } from 'vue-router'
import {
  destinazioneConsentita,
  GestoreAccesso,
} from '../features/accesso/services/gestoreAccesso'

/**
 * Composition root: qui si creano i servizi condivisi dall'app e si collegano a Supabase e allo store.
 * Le viste importano da qui invece di costruire le dipendenze da sole.
 * Va importato solo dopo che Pinia è stato installato (dentro viste e guardie, non a livello di modulo).
 */
let accesso: GestoreAccesso | null = null

export const gestoreAccesso = {
  get istanza(): GestoreAccesso {
    return (accesso ??= new GestoreAccesso(supabase, useSessioneStore()))
  },
  accedi: (email: string, password: string) => gestoreAccesso.istanza.accedi(email, password),
  esci: () => gestoreAccesso.istanza.esci(),
  mfaCompletata: () => gestoreAccesso.istanza.mfaCompletata(),
  statoMfa: () => gestoreAccesso.istanza.statoMfa(),
  avviaAttivazioneMfa: () => gestoreAccesso.istanza.avviaAttivazioneMfa(),
  verificaCodiceMfa: (fattoreId: string, codice: string) =>
    gestoreAccesso.istanza.verificaCodiceMfa(fattoreId, codice),
  ripristina: () => gestoreAccesso.istanza.ripristina(),
}

/** Blocca le pagine riservate: prima ripristina la sessione del browser, poi applica la regola di accesso. */
export function installaGuardiaAccesso(router: Router): void {
  router.beforeEach(async (to) => {
    await gestoreAccesso.ripristina()
    const ruolo = useSessioneStore().ruolo
    // Il controllo del secondo fattore serve solo al CDF: agli altri non si chiede nulla.
    const mfaCompletata = ruolo === 'CDF' ? await gestoreAccesso.mfaCompletata() : true
    const esito = destinazioneConsentita(
      {
        path: to.path,
        meta: {
          pubblica: to.meta.pubblica as boolean | undefined,
          area: to.meta.area as string | undefined,
          mfa: to.meta.mfa as boolean | undefined,
        },
      },
      ruolo,
      mfaCompletata,
    )
    return esito === true ? true : esito
  })
}
