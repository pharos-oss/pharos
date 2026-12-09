import { assertEquals, assertExists } from 'jsr:@std/assert@1';
import {
  decodificaPayloadJwt,
  verificaAuthCdfMfa,
} from '../../functions/_shared/authGuard.ts';
import {
  creaContestoSupabaseCdf,
  creaHandlerPostCdf,
  inviaNotificaConFallback,
  mappaErroreRpcCdf,
} from '../../functions/_shared/cdfPostEndpoint.ts';
import { registraLogTecnico } from '../../functions/_shared/logTecnico.ts';

function creaJwtConClaims(claims: Record<string, unknown>): string {
  const payload = btoa(JSON.stringify(claims))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `hdr.${payload}.sig`;
}

function richiestaConBearer(token?: string, method = 'POST', body?: string): Request {
  return new Request('http://localhost/cdf-endpoint', {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body,
  });
}

// --- authGuard: decodificaPayloadJwt e verificaAuthCdfMfa --------------------------------

Deno.test('TC-INT-API-100.01 — decodificaPayloadJwt gestisce JWT validi, senza padding, incompleti e malformati', () => {
  const jwt = creaJwtConClaims({ sub: 'cdf-1', aal: 'aal2' });
  assertEquals(decodificaPayloadJwt(jwt)?.aal, 'aal2');
  assertEquals(decodificaPayloadJwt('solo-due.parti'), null);
  assertEquals(decodificaPayloadJwt('hdr.@@@.sig'), null);
});

Deno.test('TC-INT-API-100.02 — verificaAuthCdfMfa: 401 se manca Bearer token o sessione non valida', async () => {
  const senzaToken = await verificaAuthCdfMfa(richiestaConBearer());
  assertEquals(senzaToken, {
    ok: false,
    status: 401,
    codice: 'TOKEN_MANCANTE',
    messaggio: 'Autenticazione richiesta.',
  });

  const nonValido = await verificaAuthCdfMfa(
    richiestaConBearer('tok'),
    () => Promise.resolve(null),
  );
  assertEquals(nonValido, {
    ok: false,
    status: 401,
    codice: 'SESSIONE_NON_VALIDA',
    messaggio: 'Sessione scaduta o non valida.',
  });
});

Deno.test('TC-INT-API-101.01 — verificaAuthCdfMfa: 403 se ruolo non CDF oppure MFA non aal2', async () => {
  const jwtAal1 = creaJwtConClaims({ aal: 'aal1' });
  const ruoloUtente = await verificaAuthCdfMfa(
    richiestaConBearer(jwtAal1),
    () => Promise.resolve({ id: 'u1', app_metadata: { ruolo: 'UTENTE' } }),
  );
  assertEquals(ruoloUtente.ok, false);
  if (!ruoloUtente.ok) {
    assertEquals(ruoloUtente.status, 403);
    assertEquals(ruoloUtente.codice, 'RUOLO_NON_AUTORIZZATO');
  }

  const mfaMancante = await verificaAuthCdfMfa(
    richiestaConBearer(jwtAal1),
    () => Promise.resolve({ id: 'cdf-1', app_metadata: { ruolo: 'CDF' } }),
  );
  assertEquals(mfaMancante.ok, false);
  if (!mfaMancante.ok) {
    assertEquals(mfaMancante.status, 403);
    assertEquals(mfaMancante.codice, 'MFA_RICHIESTA');
  }
});

Deno.test('TC-INT-API-101.02 — verificaAuthCdfMfa: ok per CDF con aal2', async () => {
  const jwtAal2 = creaJwtConClaims({ aal: 'aal2' });
  const esito = await verificaAuthCdfMfa(
    richiestaConBearer(jwtAal2),
    () => Promise.resolve({ id: 'cdf-42', app_metadata: { ruolo: 'CDF' } }),
  );
  assertEquals(esito, { ok: true, userId: 'cdf-42' });
});

// --- logTecnico: solo metadati privi di PII ------------------------------------------------

Deno.test('TC-INT-API-102.01 — registraLogTecnico emette JSON INFO/ERROR privo di PII', async () => {
  const logEmessi: string[] = [];
  const originale = console.info;
  console.info = (msg?: unknown) => logEmessi.push(String(msg));
  try {
    await registraLogTecnico({ endpoint: 'pratica-chiudi', status: 200, durataMs: 12 });
    await registraLogTecnico({ endpoint: 'pratica-chiudi', status: 500, durataMs: 45 });
  } finally {
    console.info = originale;
  }

  assertEquals(logEmessi.length, 2);
  const okLog = JSON.parse(logEmessi[0]);
  const errLog = JSON.parse(logEmessi[1]);
  assertEquals(okLog.livello, 'INFO');
  assertEquals(okLog.endpoint, 'pratica-chiudi');
  assertEquals(errLog.livello, 'ERROR');
  assertExists(errLog.timestamp);
});

// --- cdfPostEndpoint: mappa errori, fallback notifica, wrapper POST e contesto ------------

Deno.test('TC-INT-API-301.10 — mappaErroreRpcCdf mappa P0002, 42501, 22023 e fallback 500', () => {
  assertEquals(mappaErroreRpcCdf({ code: 'P0002' }, 'default').status, 404);
  assertEquals(mappaErroreRpcCdf({ code: '42501' }, 'default').status, 403);
  assertEquals(mappaErroreRpcCdf({ code: '22023' }, 'default', 'msg 400'), {
    status: 400,
    codice: 'PAYLOAD_NON_VALIDO',
    messaggio: 'msg 400',
  });
  assertEquals(mappaErroreRpcCdf({ code: 'XX000' }, 'default 500'), {
    status: 500,
    codice: 'ERRORE_AUDIT_O_PERSISTENZA',
    messaggio: 'default 500',
  });
});

Deno.test('TC-INT-API-303.10 — inviaNotificaConFallback gestisce successo primario, fallback e doppio errore', async () => {
  assertEquals(
    await inviaNotificaConFallback(
      async () => true,
      async () => false,
      {},
      {},
    ),
    true,
  );

  assertEquals(
    await inviaNotificaConFallback(
      async () => {
        throw new Error('rete');
      },
      async () => true,
      {},
      {},
    ),
    true,
  );

  assertEquals(
    await inviaNotificaConFallback(
      async () => false,
      async () => {
        throw new Error('db');
      },
      {},
      {},
    ),
    false,
  );
});

Deno.test('TC-INT-API-300.25 — creaHandlerPostCdf gestisce OPTIONS, 405, auth err, JSON malformato e catch 500', async () => {
  const logStatus: number[] = [];
  const handler = creaHandlerPostCdf({
    autenticaCdf: async (req) =>
      req.headers.get('Authorization') === 'Bearer ok'
        ? { ok: true, userId: 'cdf-1' }
        : { ok: false, status: 403, codice: 'MFA_RICHIESTA', messaggio: 'Serve MFA' },
    registraLog: async (s) => {
      logStatus.push(s);
    },
    gestisci: async (_cdfId, body) => {
      if ((body as { esplodi?: boolean }).esplodi) {
        throw new Error('errore imprevisto');
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });

  const opt = await handler(new Request('http://localhost/x', { method: 'OPTIONS' }));
  assertEquals(opt.status, 200);

  const get = await handler(new Request('http://localhost/x', { method: 'GET' }));
  assertEquals(get.status, 405);

  const noAuth = await handler(new Request('http://localhost/x', { method: 'POST', body: '{}' }));
  assertEquals(noAuth.status, 403);

  const badJson = await handler(richiestaConBearer('ok', 'POST', '{malformato'));
  assertEquals(badJson.status, 400);

  const crash = await handler(
    richiestaConBearer('ok', 'POST', JSON.stringify({ esplodi: true })),
  );
  assertEquals(crash.status, 500);

  const ok = await handler(richiestaConBearer('ok', 'POST', JSON.stringify({ ok: true })));
  assertEquals(ok.status, 200);
  assertEquals(logStatus, [405, 403, 400, 500]);
});

Deno.test('TC-INT-API-300.26 — creaContestoSupabaseCdf inizializza logger e inviaNotificaCieca con env e fetch simulato', async () => {
  const prevUrl = Deno.env.get('SUPABASE_URL');
  const prevService = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const prevSecret = Deno.env.get('SUPABASE_SECRET_KEY');
  const fetchOriginale = globalThis.fetch;
  const infoOriginale = console.info;

  try {
    Deno.env.delete('SUPABASE_URL');
    Deno.env.delete('SUPABASE_SECRET_KEY');
    Deno.env.set('SUPABASE_URL', 'http://127.0.0.1:54321');
    Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'dummy-service-role');

    const ctxSenzaSecret = creaContestoSupabaseCdf('pratica-chiudi');
    assertEquals(await ctxSenzaSecret.inviaNotificaCieca({ a: 'CHIUSA' }), false);

    Deno.env.set('SUPABASE_SECRET_KEY', 'sb_secret_test');
    const ctx = creaContestoSupabaseCdf('pratica-chiudi');

    globalThis.fetch = async () => new Response('ok', { status: 200 });
    assertEquals(await ctx.inviaNotificaCieca({ a: 'CHIUSA' }), true);

    const logEmessi: string[] = [];
    console.info = (msg?: unknown) => logEmessi.push(String(msg));
    await ctx.creaLoggerRichiesta()(204);
    assertEquals(JSON.parse(logEmessi[0]).status, 204);
  } finally {
    globalThis.fetch = fetchOriginale;
    console.info = infoOriginale;
    if (prevUrl !== undefined) Deno.env.set('SUPABASE_URL', prevUrl);
    else Deno.env.delete('SUPABASE_URL');
    if (prevService !== undefined) Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', prevService);
    else Deno.env.delete('SUPABASE_SERVICE_ROLE_KEY');
    if (prevSecret !== undefined) Deno.env.set('SUPABASE_SECRET_KEY', prevSecret);
    else Deno.env.delete('SUPABASE_SECRET_KEY');
  }
});
