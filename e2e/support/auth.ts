import { CDF, PASSWORD_SEED, SUPABASE_URL, UTENTE, chiaveAnon, chiaveServiceRole } from './env';
import { codiceTotp } from './totp';

interface SessioneAuth {
  access_token: string;
}

async function chiamaAuth<T>(
  percorso: string,
  init: { metodo?: string; token?: string; corpo?: unknown; admin?: boolean },
): Promise<{ status: number; json: T }> {
  const chiave = init.admin ? chiaveServiceRole() : chiaveAnon();
  const risposta = await fetch(`${SUPABASE_URL}/auth/v1${percorso}`, {
    method: init.metodo ?? 'POST',
    headers: {
      apikey: chiave,
      Authorization: `Bearer ${init.token ?? chiave}`,
      'Content-Type': 'application/json',
    },
    body: init.corpo === undefined ? undefined : JSON.stringify(init.corpo),
  });
  const testo = await risposta.text();
  return { status: risposta.status, json: (testo ? JSON.parse(testo) : {}) as T };
}

async function accedi(email: string): Promise<string> {
  const { status, json } = await chiamaAuth<SessioneAuth>('/token?grant_type=password', {
    corpo: { email, password: PASSWORD_SEED },
  });
  if (status !== 200) throw new Error(`Login fallito per ${email}: HTTP ${status}`);
  return json.access_token;
}

/** Token dell'utente standard (ruolo UTENTE, livello aal1). */
export function tokenUtente(): Promise<string> {
  return accedi(UTENTE.email);
}

/**
 * Token del CDF con MFA completata (aal2), come richiesto da `verificaAuthCdfMfa`.
 * Rimuove i fattori esistenti dell'account di test, ne registra uno nuovo e lo verifica con un codice TOTP.
 */
export async function tokenCdfAal2(): Promise<string> {
  const tokenPassword = await accedi(CDF.email);

  const esistenti = await chiamaAuth<Array<{ id: string }> | { factors?: Array<{ id: string }> }>(
    `/admin/users/${CDF.id}/factors`,
    { metodo: 'GET', admin: true },
  );
  const elenco = Array.isArray(esistenti.json) ? esistenti.json : (esistenti.json.factors ?? []);
  for (const fattore of elenco) {
    await chiamaAuth(`/admin/users/${CDF.id}/factors/${fattore.id}`, { metodo: 'DELETE', admin: true });
  }

  const iscrizione = await chiamaAuth<{ id: string; totp: { secret: string } }>('/factors', {
    token: tokenPassword,
    corpo: { factor_type: 'totp', friendly_name: `e2e-${Date.now()}`, issuer: 'e2e' },
  });
  if (iscrizione.status !== 200) throw new Error(`Enroll TOTP fallito: HTTP ${iscrizione.status}`);

  const sfida = await chiamaAuth<{ id: string }>(`/factors/${iscrizione.json.id}/challenge`, {
    token: tokenPassword,
    corpo: {},
  });
  if (sfida.status !== 200) throw new Error(`Challenge TOTP fallita: HTTP ${sfida.status}`);

  const verifica = await chiamaAuth<SessioneAuth>(`/factors/${iscrizione.json.id}/verify`, {
    token: tokenPassword,
    corpo: { challenge_id: sfida.json.id, code: codiceTotp(iscrizione.json.totp.secret) },
  });
  if (verifica.status !== 200) throw new Error(`Verifica TOTP fallita: HTTP ${verifica.status}`);
  return verifica.json.access_token;
}

export interface RispostaFunzione {
  status: number;
  json: Record<string, unknown>;
}

/** Invoca un'Edge Function dell'area CDF con il token indicato. */
export async function invocaFunzione(
  nome: string,
  token: string,
  corpo: unknown,
): Promise<RispostaFunzione> {
  const risposta = await fetch(`${SUPABASE_URL}/functions/v1/${nome}`, {
    method: 'POST',
    headers: {
      apikey: chiaveAnon(),
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(corpo),
  });
  const testo = await risposta.text();
  let json: Record<string, unknown> = {};
  try {
    json = testo ? (JSON.parse(testo) as Record<string, unknown>) : {};
  } catch {
    json = { _testo: testo };
  }
  return { status: risposta.status, json };
}
