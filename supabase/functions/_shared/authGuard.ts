import { createClient } from 'npm:@supabase/supabase-js@2';

export type EsitoAuthCdf =
  | { ok: true; userId: string }
  | { ok: false; status: number; codice: string; messaggio: string };

function decodificaPayloadJwt(token: string): Record<string, unknown> | null {
  try {
    const parti = token.split('.');
    if (parti.length !== 3) return null;
    const base64 = parti[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function erroreAuth(status: number, codice: string, messaggio: string): EsitoAuthCdf {
  return { ok: false, status, codice, messaggio };
}

function estraiTokenBearer(req: Request): string | null {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice('Bearer '.length).trim();
}

function creaClientSupabaseUtente(jwt: string) {
  return createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false },
    },
  );
}

function verificaRuoloEMfaCdf(
  appMetadata: Record<string, unknown> | undefined,
  jwt: string,
): EsitoAuthCdf | null {
  if (appMetadata?.ruolo !== 'CDF') {
    return erroreAuth(
      403,
      'RUOLO_NON_AUTORIZZATO',
      'Accesso riservato esclusivamente al Consigliere di Fiducia.',
    );
  }

  const claims = decodificaPayloadJwt(jwt);
  if (claims?.aal !== 'aal2') {
    return erroreAuth(
      403,
      'MFA_RICHIESTA',
      'Autenticazione a due fattori (MFA) obbligatoria per l’area CDF.',
    );
  }

  return null;
}

/**
 * Verifica JWT valido, ruolo `CDF` in `app_metadata` e livello MFA `aal2`.
 */
export async function verificaAuthCdfMfa(req: Request): Promise<EsitoAuthCdf> {
  const jwt = estraiTokenBearer(req);
  if (jwt === null) {
    return erroreAuth(401, 'TOKEN_MANCANTE', 'Autenticazione richiesta.');
  }

  const supabase = creaClientSupabaseUtente(jwt);
  const { data, error } = await supabase.auth.getUser(jwt);
  if (error || !data?.user) {
    return erroreAuth(401, 'SESSIONE_NON_VALIDA', 'Sessione scaduta o non valida.');
  }

  const errorePermessi = verificaRuoloEMfaCdf(data.user.app_metadata, jwt);
  if (errorePermessi) {
    return errorePermessi;
  }

  return { ok: true, userId: data.user.id };
}
