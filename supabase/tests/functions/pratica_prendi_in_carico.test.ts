import {
  MESSAGGIO_NOTIFICA_PRESA_IN_CARICO,
  creaHandlerPresaInCarico,
  risolviSecretKeySupabase,
  validaRichiestaPresaInCarico,
  type DipendenzePresaInCarico,
  type ParametriFallbackNotificaDb,
  type PayloadNotificaTransizione,
  type RisultatoRpcPresaInCaricoSuccesso,
} from '../../functions/pratica-prendi-in-carico/presaInCarico.ts';

const ID_CDF = '20000000-0000-4000-8000-000000000001';
const ID_UTENTE = '10000000-0000-4000-8000-000000000001';
const ID_PRATICA = '11111111-1111-4111-8111-000000000001';
const ID_TRANSIZIONE = '33333333-3333-4333-8333-000000000001';

function assertEquals(actual: unknown, expected: unknown, msg?: string): void {
  if (actual !== expected) {
    throw new Error(
      `${msg ?? 'Asserzione fallita'}: atteso ${String(expected)}, ottenuto ${String(actual)}`,
    );
  }
}

function risultatoRpcSuccesso(): RisultatoRpcPresaInCaricoSuccesso {
  return {
    esito: 'SUCCESSO',
    id_pratica: ID_PRATICA,
    codice_pratica: 'PH-2026-ABC123',
    owner_id: ID_UTENTE,
    stato_precedente: 'INVIATA',
    stato_corrente: 'PRESA_IN_CARICO',
    id_transizione: ID_TRANSIZIONE,
    audit_id: 42,
    data_transizione: '2026-12-08T11:00:00.000Z',
  };
}

function creaDipendenzeMock(
  override: Partial<DipendenzePresaInCarico> = {},
): {
  dipendenze: DipendenzePresaInCarico;
  logStatus: number[];
  notificheInviate: PayloadNotificaTransizione[];
  fallbackChiamati: ParametriFallbackNotificaDb[];
} {
  const logStatus: number[] = [];
  const notificheInviate: PayloadNotificaTransizione[] = [];
  const fallbackChiamati: ParametriFallbackNotificaDb[] = [];

  const dipendenze: DipendenzePresaInCarico = {
    autenticaCdf: async () => ({ ok: true, userId: ID_CDF }),
    eseguiRpcPresaInCarico: async () => ({ data: risultatoRpcSuccesso(), error: null }),
    inviaNotificaCieca: async (payload) => {
      notificheInviate.push(payload);
      return true;
    },
    fallbackNotificaDb: async (parametri) => {
      fallbackChiamati.push(parametri);
      return true;
    },
    registraLog: async (status) => {
      logStatus.push(status);
    },
    ...override,
  };

  return { dipendenze, logStatus, notificheInviate, fallbackChiamati };
}

function creaRichiestaPost(body: unknown = { idPratica: ID_PRATICA }): Request {
  return new Request('http://localhost/pratica-prendi-in-carico', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer fake-jwt',
      'Content-Type': 'application/json',
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

// --- Test validazione input (RF_GCDF_03) ---

Deno.test('validaRichiestaPresaInCarico accetta un UUID v4 valido', () => {
  const esito = validaRichiestaPresaInCarico({ idPratica: `  ${ID_PRATICA}  ` });
  assertEquals(esito.valido, true);
  if (esito.valido) {
    assertEquals(esito.idPratica, ID_PRATICA);
  }
});

Deno.test('validaRichiestaPresaInCarico rifiuta body non oggetto o UUID non v4', () => {
  assertEquals(validaRichiestaPresaInCarico(null).valido, false);
  assertEquals(validaRichiestaPresaInCarico([]).valido, false);
  assertEquals(validaRichiestaPresaInCarico({}).valido, false);
  assertEquals(validaRichiestaPresaInCarico({ idPratica: 'non-un-uuid' }).valido, false);
  // UUID v1 (terzo gruppo inizia per 1, non 4)
  assertEquals(
    validaRichiestaPresaInCarico({ idPratica: '11111111-1111-1111-8111-000000000001' }).valido,
    false,
  );
});

// --- Test handler HTTP (RF_GCDF_03 / UC_CDF_01 / STD_01 / RNF_L_02) ---

Deno.test('handler risponde 200 al preflight CORS OPTIONS', async () => {
  const { dipendenze } = creaDipendenzeMock();
  const res = await creaHandlerPresaInCarico(dipendenze)(
    new Request('http://localhost/pratica-prendi-in-carico', { method: 'OPTIONS' }),
  );
  assertEquals(res.status, 200);
});

Deno.test('handler risponde 405 per metodi diversi da POST', async () => {
  const { dipendenze, logStatus } = creaDipendenzeMock();
  const res = await creaHandlerPresaInCarico(dipendenze)(
    new Request('http://localhost/pratica-prendi-in-carico', { method: 'GET' }),
  );
  assertEquals(res.status, 405);
  assertEquals(logStatus[0], 405);
});

Deno.test('handler propaga 401 e 403 (ruolo non CDF o MFA aal2 mancante)', async () => {
  const casi = [
    { status: 401, codice: 'TOKEN_MANCANTE', messaggio: 'Autenticazione richiesta.' },
    { status: 403, codice: 'RUOLO_NON_AUTORIZZATO', messaggio: 'Solo CDF.' },
    { status: 403, codice: 'MFA_RICHIESTA', messaggio: 'MFA obbligatoria.' },
  ] as const;

  for (const caso of casi) {
    const { dipendenze, logStatus } = creaDipendenzeMock({
      autenticaCdf: async () => ({ ok: false, ...caso }),
    });
    const res = await creaHandlerPresaInCarico(dipendenze)(creaRichiestaPost());
    assertEquals(res.status, caso.status);
    const body = await res.json();
    assertEquals(body.codice, caso.codice);
    assertEquals(logStatus[0], caso.status);
  }
});

Deno.test('handler risponde 400 per JSON malformato o idPratica non valido', async () => {
  const { dipendenze } = creaDipendenzeMock();
  const handler = creaHandlerPresaInCarico(dipendenze);

  const resJson = await handler(creaRichiestaPost('{json-rotto'));
  assertEquals(resJson.status, 400);
  assertEquals((await resJson.json()).codice, 'PAYLOAD_NON_VALIDO');

  const resUuid = await handler(creaRichiestaPost({ idPratica: 'invalido' }));
  assertEquals(resUuid.status, 400);
  assertEquals((await resUuid.json()).codice, 'ID_PRATICA_NON_VALIDO');
});

Deno.test('handler risponde 404 se la pratica non esiste (SQLSTATE P0002)', async () => {
  const { dipendenze, notificheInviate } = creaDipendenzeMock({
    eseguiRpcPresaInCarico: async () => ({
      data: null,
      error: { code: 'P0002', message: 'Pratica non trovata' },
    }),
  });

  const res = await creaHandlerPresaInCarico(dipendenze)(creaRichiestaPost());
  assertEquals(res.status, 404);
  assertEquals((await res.json()).codice, 'PRATICA_NON_TROVATA');
  assertEquals(notificheInviate.length, 0);
});

Deno.test('handler risponde 409 se la pratica è chiusa/archiviata (RNF_A_02) senza inviare notifiche', async () => {
  const { dipendenze, notificheInviate, fallbackChiamati } = creaDipendenzeMock({
    eseguiRpcPresaInCarico: async () => ({
      data: {
        esito: 'CONFLITTO',
        codice_conflitto: 'PRATICA_SOLA_LETTURA',
        audit_id: 43,
        id_pratica: ID_PRATICA,
        codice_pratica: 'PH-2026-ABC123',
        stato_corrente: 'ARCHIVIATA',
      },
      error: null,
    }),
  });

  const res = await creaHandlerPresaInCarico(dipendenze)(creaRichiestaPost());
  assertEquals(res.status, 409);
  assertEquals((await res.json()).codice, 'PRATICA_SOLA_LETTURA');
  assertEquals(notificheInviate.length, 0);
  assertEquals(fallbackChiamati.length, 0);
});

Deno.test('handler risponde 409 se la pratica è già presa in carico da un altro CDF', async () => {
  const { dipendenze, notificheInviate } = creaDipendenzeMock({
    eseguiRpcPresaInCarico: async () => ({
      data: {
        esito: 'CONFLITTO',
        codice_conflitto: 'PRATICA_GIA_PRESA_IN_CARICO',
        audit_id: 44,
        id_pratica: ID_PRATICA,
        codice_pratica: 'PH-2026-ABC123',
        stato_corrente: 'PRESA_IN_CARICO',
      },
      error: null,
    }),
  });

  const res = await creaHandlerPresaInCarico(dipendenze)(creaRichiestaPost());
  assertEquals(res.status, 409);
  assertEquals((await res.json()).codice, 'PRATICA_GIA_PRESA_IN_CARICO');
  assertEquals(notificheInviate.length, 0);
});

Deno.test('handler risponde 500 se la RPC atomica o l’Audit Log falliscono', async () => {
  const { dipendenze, notificheInviate } = creaDipendenzeMock({
    eseguiRpcPresaInCarico: async () => ({
      data: null,
      error: { code: 'XX000', message: 'Errore audit' },
    }),
  });

  const res = await creaHandlerPresaInCarico(dipendenze)(creaRichiestaPost());
  assertEquals(res.status, 500);
  assertEquals((await res.json()).codice, 'ERRORE_AUDIT_O_PERSISTENZA');
  assertEquals(notificheInviate.length, 0);
});

Deno.test('handler completa la presa in carico, invia notifica cieca e non espone owner_id al CDF', async () => {
  const { dipendenze, logStatus, notificheInviate, fallbackChiamati } = creaDipendenzeMock();

  const res = await creaHandlerPresaInCarico(dipendenze)(creaRichiestaPost());
  assertEquals(res.status, 200);
  assertEquals(logStatus[0], 200);

  const json = await res.json();
  assertEquals(json.idPratica, ID_PRATICA);
  assertEquals(json.codicePratica, 'PH-2026-ABC123');
  assertEquals(json.statoPrecedente, 'INVIATA');
  assertEquals(json.statoCorrente, 'PRESA_IN_CARICO');
  assertEquals(json.idTransizione, ID_TRANSIZIONE);
  assertEquals(json.auditId, 42);
  assertEquals(json.notificaInviata, true);

  // Invariante privacy: l'UUID del segnalante non deve mai comparire nella risposta al CDF
  const serializzato = JSON.stringify(json);
  assertEquals(serializzato.includes(ID_UTENTE), false);
  assertEquals('owner_id' in json, false);
  assertEquals('ownerId' in json, false);

  // Notifica cieca verso notifica-invia-cieca (RF_GU_07)
  assertEquals(notificheInviate.length, 1);
  assertEquals(notificheInviate[0].idUtente, ID_UTENTE);
  assertEquals(notificheInviate[0].idCdf, ID_CDF);
  assertEquals(notificheInviate[0].da, 'INVIATA');
  assertEquals(notificheInviate[0].a, 'PRESA_IN_CARICO');
  assertEquals(fallbackChiamati.length, 0);
});

Deno.test('handler usa fallback in-app DB con chiave di deduplica se notifica-invia-cieca non è raggiungibile', async () => {
  const { dipendenze, fallbackChiamati } = creaDipendenzeMock({
    inviaNotificaCieca: async () => {
      throw new Error('Funzione non disponibile');
    },
  });

  const res = await creaHandlerPresaInCarico(dipendenze)(creaRichiestaPost());
  assertEquals(res.status, 200);
  const json = await res.json();
  assertEquals(json.notificaInviata, true);
  assertEquals(fallbackChiamati.length, 1);
  assertEquals(fallbackChiamati[0].idUtente, ID_UTENTE);
  assertEquals(fallbackChiamati[0].idPratica, ID_PRATICA);
  assertEquals(fallbackChiamati[0].idTransizione, ID_TRANSIZIONE);
  assertEquals(
    fallbackChiamati[0].chiaveDeduplica,
    `${ID_TRANSIZIONE}:${ID_UTENTE}:PRESA_IN_CARICO`,
  );
  assertEquals(MESSAGGIO_NOTIFICA_PRESA_IN_CARICO, 'La tua segnalazione è stata presa in carico.');
});

Deno.test('risolviSecretKeySupabase legge default da SUPABASE_SECRET_KEYS o fallback a SUPABASE_SECRET_KEY', () => {
  assertEquals(
    risolviSecretKeySupabase((k) =>
      k === 'SUPABASE_SECRET_KEYS' ? JSON.stringify({ default: 'sb_secret_json' }) : undefined,
    ),
    'sb_secret_json',
  );
  assertEquals(
    risolviSecretKeySupabase((k) =>
      k === 'SUPABASE_SECRET_KEY' ? 'sb_secret_singola' : '{non-json',
    ),
    'sb_secret_singola',
  );
  assertEquals(risolviSecretKeySupabase(() => undefined), '');
});

Deno.test('handler mantiene 200 OK con notificaInviata=false se falliscono entrambi i canali notifica (DPD Observer)', async () => {
  const { dipendenze } = creaDipendenzeMock({
    inviaNotificaCieca: async () => false,
    fallbackNotificaDb: async () => {
      throw new Error('Tabella notifica non presente');
    },
  });

  const res = await creaHandlerPresaInCarico(dipendenze)(creaRichiestaPost());
  assertEquals(res.status, 200);
  const json = await res.json();
  assertEquals(json.statoCorrente, 'PRESA_IN_CARICO');
  assertEquals(json.notificaInviata, false);
});
