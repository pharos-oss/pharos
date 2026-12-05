import { HttpError } from './errors.ts';
import { getSupabaseAdmin } from './supabaseAdmin.ts';

export type RuoloSistema = 'UTENTE' | 'CDF' | 'AUDIT_AUTORIZZATO';

export interface ContestoAutenticato {
  readonly accountId: string;
  readonly ruolo: RuoloSistema;
  readonly aal: string;
  readonly attoreHash: string;
}

export interface OpzioniAuthGuard {
  readonly ruoliAmmessi: readonly RuoloSistema[];
  readonly richiediMfa?: boolean;
  readonly rateLimitKey?: string;
  readonly maxRichiesteMinuto?: number;
}

export interface BustaCifrataInput {
  readonly ciphertextB64?: unknown;
  readonly ivB64?: unknown;
  readonly wrappedDekCdfB64?: unknown;
  readonly wrappedDekUtenteB64?: unknown;
}

const rateLimitStore = new Map<string, number[]>();

function verificaRateLimit(chiave: string, maxPerMinuto: number): void {
  const ora = Date.now();
  const finestraMs = 60_000;
  const timestamps = (rateLimitStore.get(chiave) ?? []).filter(
    (t) => ora - t < finestraMs,
  );

  if (timestamps.length >= maxPerMinuto) {
    throw new HttpError(
      429,
      'RATE_LIMIT_EXCEEDED',
      'Troppe richieste ravvicinate. Riprova tra qualche istante.',
    );
  }

  timestamps.push(ora);
  rateLimitStore.set(chiave, timestamps);
}

function decodificaClaimsJwt(token: string): Record<string, unknown> {
  const parti = token.split('.');
  if (parti.length !== 3) {
    throw new HttpError(401, 'TOKEN_MALFORMATO', 'Token di sessione non valido.');
  }
  try {
    const base64 = parti[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const json = atob(padded);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    throw new HttpError(401, 'TOKEN_MALFORMATO', 'Impossibile decodificare il token JWT.');
  }
}

async function calcolaAttoreHash(accountId: string): Promise<string> {
  const pepper = Deno.env.get('PHAROS_AUDIT_PEPPER') ?? 'pharos-audit-pepper-2026';
  const bytes = new TextEncoder().encode(`${accountId}:${pepper}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * GestoreAccessiSicurezza: verifica JWT, ruolo autorevole, MFA TOTP (aal2)
 * e rate limiting per endpoint (ADR-002 Sez. 4.5, Flusso [F1]).
 */
export async function validaRichiesta(
  req: Request,
  opzioni: OpzioniAuthGuard,
): Promise<ContestoAutenticato> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new HttpError(
      401,
      'UNAUTHORIZED',
      'Token di autenticazione Bearer mancante.',
    );
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Token di autenticazione vuoto.');
  }

  const claims = decodificaClaimsJwt(token);
  const supabaseAdmin = getSupabaseAdmin();

  const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(
    token,
  );

  if (userError || !userData.user) {
    throw new HttpError(
      401,
      'INVALID_SESSION',
      'Sessione scaduta o non valida.',
    );
  }

  const user = userData.user;
  if (!user.email_confirmed_at) {
    throw new HttpError(
      403,
      'EMAIL_NON_VERIFICATA',
      'È necessario verificare il proprio indirizzo e-mail istituzionale.',
    );
  }

  let ruolo = user.app_metadata?.ruolo as RuoloSistema | undefined;
  if (!ruolo) {
    const { data: accountRow } = await supabaseAdmin
      .from('account_istituzionale')
      .select('ruolo')
      .eq('id', user.id)
      .single();
    ruolo = accountRow?.ruolo as RuoloSistema | undefined;
  }

  if (!ruolo || !opzioni.ruoliAmmessi.includes(ruolo)) {
    throw new HttpError(
      403,
      'FORBIDDEN_ROLE',
      'Il ruolo associato all’account non è autorizzato a eseguire questa operazione.',
    );
  }

  const aal = typeof claims.aal === 'string' ? claims.aal : 'aal1';
  const mfaObbligatoria =
    opzioni.richiediMfa ?? (ruolo === 'CDF' || ruolo === 'AUDIT_AUTORIZZATO');

  if (mfaObbligatoria && aal !== 'aal2') {
    throw new HttpError(
      403,
      'MFA_REQUIRED',
      'Autenticazione a due fattori (MFA TOTP - aal2) obbligatoria per questo profilo.',
    );
  }

  if (opzioni.rateLimitKey) {
    verificaRateLimit(
      `${opzioni.rateLimitKey}:${user.id}`,
      opzioni.maxRichiesteMinuto ?? 30,
    );
  }

  const attoreHash = await calcolaAttoreHash(user.id);

  return {
    accountId: user.id,
    ruolo,
    aal,
    attoreHash,
  };
}

const BASE64_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;

function isBase64Valido(valore: unknown, lunghezzaMinimaBytes: number): boolean {
  if (typeof valore !== 'string') return false;
  const trimmed = valore.trim();
  if (trimmed.length === 0 || trimmed.length % 4 !== 0) return false;
  if (!BASE64_REGEX.test(trimmed)) return false;

  try {
    const decoded = atob(trimmed);
    return decoded.length >= lunghezzaMinimaBytes;
  } catch {
    return false;
  }
}

/**
 * verificaTransitoCifrato: rifiuta qualsiasi payload in chiaro, vuoto o privo
 * di vettore di inizializzazione AES-GCM (12 byte) e chiavi DEK incapsulate (RNF_A_01).
 */
export function verificaTransitoCifrato(
  busta: BustaCifrataInput,
  opzioni: {
    richiediWrappedDekCdf?: boolean;
    richiediWrappedDekUtente?: boolean;
  } = {},
): void {
  // Ciphertext AES-256-GCM deve contenere almeno il tag di autenticazione da 16 byte + 1 byte di dati
  if (!isBase64Valido(busta.ciphertextB64, 17)) {
    throw new HttpError(
      400,
      'PAYLOAD_NON_CIFRATO',
      'Il contenuto deve essere cifrato lato client (AES-256-GCM) prima della trasmissione.',
    );
  }

  // IV AES-GCM standard: 12 byte (96 bit)
  if (!isBase64Valido(busta.ivB64, 12)) {
    throw new HttpError(
      400,
      'IV_NON_VALIDO',
      'Vettore di inizializzazione (IV) mancante o non conforme.',
    );
  }

  // RSA-2048 OAEP produce blocchi cifrati da 256 byte
  if (
    opzioni.richiediWrappedDekCdf &&
    !isBase64Valido(busta.wrappedDekCdfB64, 128)
  ) {
    throw new HttpError(
      400,
      'DEK_CDF_MANCANTE',
      'Chiave simmetrica incapsulata per il Consigliere di Fiducia mancante o non valida.',
    );
  }

  if (
    opzioni.richiediWrappedDekUtente &&
    !isBase64Valido(busta.wrappedDekUtenteB64, 128)
  ) {
    throw new HttpError(
      400,
      'DEK_UTENTE_MANCANTE',
      'Chiave simmetrica incapsulata per l’utente mancante o non valida.',
    );
  }
}