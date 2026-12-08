import { createClient } from 'npm:@supabase/supabase-js@2';

export type EsitoAuthCdf =
  | { ok: true; userId: string }
  | { ok: false; status: number; codice: string; messaggio: string };

export interface UtenteAutenticato {
  id: string;
  app_metadata?: Record<string, unknown>;
}

/** Recupera l'utente associato al JWT; `null` se il token non è valido o è scaduto. */
export type RecuperaUtente = (jwt: string) => Promise<UtenteAutenticato | null>;

/** Decodifica un segmento Base64URL ripristinando il padding `=` mancante. */
function decodificaBase64Url(segmento: string): string {
  const base64 = segmento.replace(/-/g, '+').replace(/_/g, '/');
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const binario = atob(base64 + padding);
  return new TextDecoder().decode(Uint8Array.from(binario, (c) => c.charCodeAt(0)));
}

export function decodificaPayloadJwt(token: string): Record<string, unknown> | null {
  try {
    const parti = token.split('.');
    if (parti.length !== 3) return null;
    return JSON.parse(decodificaBase64Url(parti[1])) as Record<string, unknown>;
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

async function recuperaUtenteSupabase(jwt: string): Promise<UtenteAutenticato | null> {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false },
    },
  );
  const { data, error } = await supabase.auth.getUser(jwt);
  if (error || !data?.user) return null;
  return { id: data.user.id, app_metadata: data.user.app_metadata };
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

/** Autentica la richiesta (Bearer + utente valido) e ne restituisce il JWT. */
async function autenticaRichiesta(
  req: Request,
  recuperaUtente: RecuperaUtente,
): Promise<{ jwt: string; utente: UtenteAutenticato } | EsitoAuthCdf> {
  const jwt = estraiTokenBearer(req);
  if (jwt === null) {
    return erroreAuth(401, 'TOKEN_MANCANTE', 'Autenticazione richiesta.');
  }

  const utente = await recuperaUtente(jwt);
  if (!utente) {
    return erroreAuth(401, 'SESSIONE_NON_VALIDA', 'Sessione scaduta o non valida.');
  }

  return { jwt, utente };
}

/**
 * Verifica JWT valido, ruolo `CDF` in `app_metadata` e livello MFA `aal2`.
 * `recuperaUtente` è iniettabile per poter testare la logica senza rete.
 */
export async function verificaAuthCdfMfa(
  req: Request,
  recuperaUtente: RecuperaUtente = recuperaUtenteSupabase,
): Promise<EsitoAuthCdf> {
  const autenticata = await autenticaRichiesta(req, recuperaUtente);
  if ('ok' in autenticata) {
    return autenticata;
  }

  const errorePermessi = verificaRuoloEMfaCdf(autenticata.utente.app_metadata, autenticata.jwt);
  if (errorePermessi) {
    return errorePermessi;
  }

  return { ok: true, userId: autenticata.utente.id };
}

/**
 * Verifica JWT valido e ruolo `UTENTE` in `app_metadata` (RF_GU_06).
 * L'identità dell'utente è sempre quella del token: mai un identificativo del client.
 */
export async function verificaAuthUtente(
  req: Request,
  recuperaUtente: RecuperaUtente = recuperaUtenteSupabase,
): Promise<EsitoAuthCdf> {
  const autenticata = await autenticaRichiesta(req, recuperaUtente);
  if ('ok' in autenticata) {
    return autenticata;
  }

  if (autenticata.utente.app_metadata?.ruolo !== 'UTENTE') {
    return erroreAuth(
      403,
      'RUOLO_NON_AUTORIZZATO',
      'Accesso riservato agli utenti che hanno inviato segnalazioni.',
    );
  }

  return { ok: true, userId: autenticata.utente.id };
}
