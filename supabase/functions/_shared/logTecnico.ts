import { getSupabaseAdmin } from './supabaseAdmin.ts';

export interface ParametriLogTecnico {
  readonly endpoint: string;
  readonly esitoHttp: number;
  readonly latenzaMs: number;
  readonly accountId?: string;
  readonly codiceErrore?: string;
}

async function calcolaTokenPseudonimo(accountId?: string): Promise<string> {
  const giornoUtc = new Date().toISOString().slice(0, 10);
  const salt = Deno.env.get('PHAROS_LOG_SALT') ?? 'pharos-local-log-salt-2026';
  const input = `${accountId ?? 'anonimo'}:${giornoUtc}:${salt}`;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

/**
 * LoggerApplicativo: registra esclusivamente telemetria tecnica pseudonimizzata
 * senza PII né contenuti applicativi (ADR-002 Sez. 4.5).
 */
export async function registraLogTecnico(
  params: ParametriLogTecnico,
): Promise<void> {
  try {
    const supabaseAdmin = getSupabaseAdmin();
    const tokenPseudonimo = await calcolaTokenPseudonimo(params.accountId);

    await supabaseAdmin.from('log_tecnico').insert({
      endpoint: params.endpoint,
      esito_http: params.esitoHttp,
      latenza_ms: Math.max(0, Math.round(params.latenzaMs)),
      token_pseudonimo: tokenPseudonimo,
      codice_errore: params.codiceErrore ?? null,
    });
  } catch {
    // Il logging tecnico non deve mai interrompere il flusso applicativo
  }
}