/**
 * Configurazione dei test di sistema (TC-SYS-xxx).
 * I test girano contro lo stack Docker già avviato (docker compose --env-file .env.docker up -d --build --wait).
 * Le chiavi vanno passate come variabili d'ambiente: sono quelle di `.env.docker`.
 */
function richiesta(nome: string): string {
  const valore = process.env[nome];
  if (!valore) {
    throw new Error(`Variabile d'ambiente mancante: ${nome} (vedi e2e/sistema/README.md)`);
  }
  return valore;
}

export const SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? 'http://127.0.0.1:54321';
export const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? 'http://127.0.0.1:54324';

export function chiaveAnon(): string {
  return richiesta('E2E_SUPABASE_ANON_KEY');
}

export function chiaveServiceRole(): string {
  return richiesta('E2E_SUPABASE_SERVICE_ROLE_KEY');
}

/** Account del seed (`supabase/seed.sql`). */
export const UTENTE = {
  id: '10000000-0000-4000-8000-000000000001',
  email: 'giulia.rossi@studenti.unisa.it',
} as const;

export const CDF = {
  id: '20000000-0000-4000-8000-000000000001',
  email: 'elena.bianchi@unisa.it',
} as const;

export const PASSWORD_SEED = 'PharosTest2026!';
