import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
const supabaseUrl = env?.VITE_SUPABASE_URL
const supabaseAnonKey = env?.VITE_SUPABASE_ANON_KEY

let cachedClient: SupabaseClient | null = null

/**
 * Restituisce l'istanza singleton del client Supabase.
 * Lancia un errore esplicito se le variabili d'ambiente non sono configurate.
 */
export function getSupabaseClient(): SupabaseClient {
  if (cachedClient) {
    return cachedClient
  }

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      'Configurazione Supabase mancante: verificare VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.'
    )
  }

  cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })

  return cachedClient
}

/**
 * Istanza condivisa se configurata nell'ambiente corrente (altrimenti null,
 * utile per consentire il funzionamento offline-first senza crash all'avvio).
 */
export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey ? getSupabaseClient() : null
