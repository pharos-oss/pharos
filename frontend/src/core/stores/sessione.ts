import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { gestoreCifraturaClient } from '../crypto/gestoreCifraturaClient'
import { supabase } from '../supabase/client'

export type RuoloSistema = 'UTENTE' | 'CDF' | 'AUDIT_AUTORIZZATO'

const DEFAULT_INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000 // 15 minuti
const DEFAULT_PANIC_EXIT_URL = 'https://www.google.it'

function isChiaveAuthSupabase(chiave: string): boolean {
  return chiave.startsWith('sb-') || chiave.includes('supabase')
}

function pulisciStorageBrowser(): void {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (isChiaveAuthSupabase(key)) {
        window.localStorage.removeItem(key)
      }
    }
    window.sessionStorage.clear()
  } catch {
    // Ignora eventuali errori di storage in contesti ristretti per garantire uscita immediata
  }
}

function risolviUrlPanicExit(urlUscita?: string): string {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
  return urlUscita || env?.VITE_PANIC_EXIT_URL || DEFAULT_PANIC_EXIT_URL
}

/**
 * Store Pinia per la gestione della sessione autenticata e dello stato
 * della chiave crittografica del Diario in RAM.
 *
 * Conformità ADR-002 (§4.6):
 * - Nessuna CryptoKey né testo decifrato viene salvato in localStorage/sessionStorage/cookie.
 * - La DEK_Diario vive esclusivamente in `gestoreCifraturaClient` (RAM, extractable = false)
 *   e viene azzerata automaticamente per inattività, logout o Panic Button.
 */
export const useSessioneStore = defineStore('sessione', () => {
  const idUtente = ref<string | null>(null)
  const idDiario = ref<string | null>(null)
  const ruolo = ref<RuoloSistema | null>(null)
  const diarioSbloccato = ref(false)

  let timerInattivita: ReturnType<typeof setTimeout> | null = null
  let timeoutInattivitaMs = DEFAULT_INACTIVITY_TIMEOUT_MS

  const isAutenticato = computed(() => idUtente.value !== null)

  function impostaSessioneUtente(params: {
    idUtente: string
    idDiario?: string | null
    ruolo: RuoloSistema
  }): void {
    idUtente.value = params.idUtente
    idDiario.value = params.idDiario ?? params.idUtente
    ruolo.value = params.ruolo
    diarioSbloccato.value = gestoreCifraturaClient.isSbloccato()
  }

  function notificaDiarioSbloccato(): void {
    diarioSbloccato.value = gestoreCifraturaClient.isSbloccato()
    if (diarioSbloccato.value) {
      riavviaTimerInattivita()
    }
  }

  function registraAttivita(): void {
    if (diarioSbloccato.value) {
      riavviaTimerInattivita()
    }
  }

  function impostaTimeoutInattivita(ms: number): void {
    timeoutInattivitaMs = ms
    if (diarioSbloccato.value) {
      riavviaTimerInattivita()
    }
  }

  function bloccaDiario(): void {
    cancellaTimerInattivita()
    gestoreCifraturaClient.blocca()
    diarioSbloccato.value = false
  }

  function azzeraSessione(): void {
    bloccaDiario()
    idUtente.value = null
    idDiario.value = null
    ruolo.value = null
  }

  /**
   * Panic Button (ADR-002 §4.6 — uscita < 200 ms):
   * 1. Azzera store in RAM (CryptoKey e stato sessione);
   * 2. Chiude canali Realtime e pulisce sincronamente i token Supabase Auth dallo storage;
   * 3. Reindirizza con `window.location.replace(...)` verso sito neutro.
   * I record su IndexedDB restano cifrati a riposo.
   */
  function attivaPanicButton(urlUscita?: string): void {
    azzeraSessione()

    if (supabase) {
      void supabase.removeAllChannels()
    }

    if (typeof window === 'undefined') {
      return
    }

    pulisciStorageBrowser()
    window.location.replace(risolviUrlPanicExit(urlUscita))
  }

  function riavviaTimerInattivita(): void {
    cancellaTimerInattivita()
    timerInattivita = setTimeout(() => {
      bloccaDiario()
    }, timeoutInattivitaMs)
  }

  function cancellaTimerInattivita(): void {
    if (timerInattivita !== null) {
      clearTimeout(timerInattivita)
      timerInattivita = null
    }
  }

  return {
    idUtente,
    idDiario,
    ruolo,
    diarioSbloccato,
    isAutenticato,
    impostaSessioneUtente,
    notificaDiarioSbloccato,
    registraAttivita,
    impostaTimeoutInattivita,
    bloccaDiario,
    azzeraSessione,
    attivaPanicButton,
  }
})
