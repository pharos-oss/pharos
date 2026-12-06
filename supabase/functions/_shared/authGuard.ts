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

/**
 * Verifica JWT valido, ruolo `CDF` in `app_metadata` e livello MFA `aal2`.
 */
export async function verificaAuthCdfMfa(req: Request): Promise<EsitoAuthCdf> {
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      codice: 'TOKEN_MANCANTE',
      messaggio: 'Autenticazione richiesta.',
    };
  }

  const jwt = authHeader.slice('Bearer '.length).trim();
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false },
    },
  );

  const { data, error } = await supabase.auth.getUser(jwt);
  if (error || !data?.user) {
    return {
      ok: false,
      status: 401,
      codice: 'SESSIONE_NON_VALIDA',
      messaggio: 'Sessione scaduta o non valida.',
    };
  }

  const ruolo = data.user.app_metadata?.ruolo;
  if (ruolo !== 'CDF') {
    return {
      ok: false,
      status: 403,
      codice: 'RUOLO_NON_AUTORIZZATO',
      messaggio: 'Accesso riservato esclusivamente al Consigliere di Fiducia.',
    };
  }

  const claims = decodificaPayloadJwt(jwt);
  if (claims?.aal !== 'aal2') {
    return {
      ok: false,
      status: 403,
      codice: 'MFA_RICHIESTA',
      messaggio: 'Autenticazione a due fattori (MFA) obbligatoria per l’area CDF.',
    };
  }

  return { ok: true, userId: data.user.id };
}
