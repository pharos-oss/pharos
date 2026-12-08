import {
  MESSAGGIO_NOTIFICA_CHIUSURA,
  VERSIONE_ALGORITMO_ATTESA,
  creaHandlerChiusuraPratica,
  validaRichiestaChiusura,
  type DipendenzeChiusuraPratica,
  type ParametriFallbackNotificaChiusuraDb,
  type PayloadNotificaChiusura,
  type RisultatoRpcChiusuraSuccesso,
} from '../../functions/pratica-chiudi/chiusura.ts';

const ID_CDF = '20000000-0000-4000-8000-000000000001';
const ID_UTENTE = '10000000-0000-4000-8000-000000000001';
const ID_PRATICA = '11111111-1111-4111-8111-000000000001';
const ID_ESITO = '22222222-2222-4222-8222-000000000001';
const ID_TRANSIZIONE = '33333333-3333-4333-8333-000000000001';
const IV_VALIDO_96BIT = 'MTIzNDU2Nzg5MDEy';

function assertEquals(actual: unknown, expected: unknown, msg?: string): void {
  if (actual !== expected) {
    throw new Error(
      `${msg ?? 'Asserzione fallita'}: atteso ${String(expected)}, ottenuto ${String(actual)}`,
    );
  }
}

function risultatoRpcSuccesso(
  override: Partial<RisultatoRpcChiusuraSuccesso> = {},
): RisultatoRpcChiusuraSuccesso {
  return {
    esito: 'SUCCESSO',
    id_pratica: ID_PRATICA,
    codice_pratica: 'PH-2026-CHI001',
    owner_id: ID_UTENTE,
    stato_precedente: 'IN_LAVORAZIONE',
    stato_corrente: 'CHIUSA',
    sola_lettura: true,
    id_esito: ID_ESITO,
    esito_pratica: 'RISOLTA_PROCEDURA_INFORMALE',
    data_chiusura: '2026-12-09T11:00:00.000Z',
    id_transizione: ID_TRANSIZIONE,
    audit_id: 99,
    ...override,
  };
}

function creaDipendenzeMock(
  override: Partial<DipendenzeChiusuraPratica> = {},
): {
  dipendenze: DipendenzeChiusuraPratica;
  logStatus: number[];
  notificheInviate: PayloadNotificaChiusura[];
  fallbackChiamati: ParametriFallbackNotificaChiusuraDb[];
} {
  const logStatus: number[] = [];
  const notificheInviate: PayloadNotificaChiusura[] = [];
  const fallbackChiamati: ParametriFallbackNotificaChiusuraDb[] = [];

  const dipendenze: DipendenzeChiusuraPratica = {
    autenticaCdf: async () => ({ ok: true, userId: ID_CDF }),
    eseguiRpcChiusura: async () => ({ data: risultatoRpcSuccesso(), error: null }),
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

function creaRichiestaPost(
  body: unknown = {
    idPratica: ID_PRATICA,
    esito: 'RISOLTA_PROCEDURA_INFORMALE',
  },
): Request {
  return new Request('http://localhost/pratica-chiudi', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer fake-jwt',
      'Content-Type': 'application/json',
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

// --- Test validazione input (RF_GCDF_06 / SC_CDF_03) ---

Deno.test('validaRichiestaChiusura accetta chiusura con esito valido senza nota', () => {
  const res = validaRichiestaChiusura({
    idPratica: `  ${ID_PRATICA}  `,
    esito: 'RISOLTA_PROCEDURA_INFORMALE',
  });
  assertEquals(res.valido, true);
  if (res.valido) {
    assertEquals(res.dati.idPratica, ID_PRATICA);
    assertEquals(res.dati.esito, 'RISOLTA_PROCEDURA_INFORMALE');
    assertEquals(res.dati.notaConclusivaCifrata, null);
    assertEquals(res.dati.iv, null);
    assertEquals(res.dati.versioneAlgoritmo, VERSIONE_ALGORITMO_ATTESA);
  }
});

Deno.test('validaRichiestaChiusura accetta NON_PROCEDIBILE con nota cifrata e IV valido', () => {
  const res = validaRichiestaChiusura({
    idPratica: ID_PRATICA,
    esito: 'NON_PROCEDIBILE',
    notaConclusivaCifrata: 'Y2lwaGVydGV4dA==',
    iv: IV_VALIDO_96BIT,
    versioneAlgoritmo: VERSIONE_ALGORITMO_ATTESA,
  });
  assertEquals(res.valido, true);
});

Deno.test('validaRichiestaChiusura rifiuta esito mancante (SC_CDF_03) o non riconosciuto', () => {
  const mancante = validaRichiestaChiusura({ idPratica: ID_PRATICA });
  assertEquals(mancante.valido, false);
  if (!mancante.valido) assertEquals(mancante.codice, 'ESITO_NON_SELEZIONATO');

  const invalido = validaRichiestaChiusura({ idPratica: ID_PRATICA, esito: 'ALTRO' });
  assertEquals(invalido.valido, false);
  if (!invalido.valido) assertEquals(invalido.codice, 'ESITO_NON_VALIDO');
});

Deno.test('validaRichiestaChiusura rifiuta NON_PROCEDIBILE senza nota conclusiva', () => {
  const res = validaRichiestaChiusura({
    idPratica: ID_PRATICA,
    esito: 'NON_PROCEDIBILE',
  });
  assertEquals(res.valido, false);
  if (!res.valido) assertEquals(res.codice, 'NOTA_OBBLIGATORIA_NON_PROCEDIBILE');
});

Deno.test('validaRichiestaChiusura rifiuta coppia nota/IV incompleta o IV non a 96 bit', () => {
  const soloNota = validaRichiestaChiusura({
    idPratica: ID_PRATICA,
    esito: 'AVVIATA_PROCEDURA_FORMALE',
    notaConclusivaCifrata: 'Y2lwaGVydGV4dA==',
  });
  assertEquals(soloNota.valido, false);
  if (!soloNota.valido) assertEquals(soloNota.codice, 'PAYLOAD_NOTA_NON_VALIDO');

  const ivCorto = validaRichiestaChiusura({
    idPratica: ID_PRATICA,
    esito: 'AVVIATA_PROCEDURA_FORMALE',
    notaConclusivaCifrata: 'Y2lwaGVydGV4dA==',
    iv: '1234',
  });
  assertEquals(ivCorto.valido, false);
  if (!ivCorto.valido) assertEquals(ivCorto.codice, 'PAYLOAD_NOTA_NON_VALIDO');
});

// --- Test handler HTTP (RF_GCDF_06 / UC_CDF_02 / RNF_A_02 / RNF_L_02) ---

Deno.test('handler risponde 200 al preflight CORS OPTIONS e 405 su GET', async () => {
  const { dipendenze, logStatus } = creaDipendenzeMock();
  const handler = creaHandlerChiusuraPratica(dipendenze);

  const resOpt = await handler(new Request('http://localhost/pratica-chiudi', { method: 'OPTIONS' }));
  assertEquals(resOpt.status, 200);

  const resGet = await handler(new Request('http://localhost/pratica-chiudi', { method: 'GET' }));
  assertEquals(resGet.status, 405);
  assertEquals(logStatus[0], 405);
});

Deno.test('handler propaga 401/403 (MFA mancante o ruolo non CDF)', async () => {
  const { dipendenze, logStatus } = creaDipendenzeMock({
    autenticaCdf: async () => ({
      ok: false,
      status: 403,
      codice: 'MFA_RICHIESTA',
      messaggio: 'MFA obbligatoria.',
    }),
  });
  const res = await creaHandlerChiusuraPratica(dipendenze)(creaRichiestaPost());
  assertEquals(res.status, 403);
  assertEquals((await res.json()).codice, 'MFA_RICHIESTA');
  assertEquals(logStatus[0], 403);
});

Deno.test('handler mappa conflitti RPC (409 PRATICA_SOLA_LETTURA, 409 PRATICA_NON_PRESA_IN_CARICO, 403 PRATICA_ASSEGNATA_ALTRO_CDF)', async () => {
  const casi = [
    { codice: 'PRATICA_SOLA_LETTURA', status: 409 },
    { codice: 'PRATICA_NON_PRESA_IN_CARICO', status: 409 },
    { codice: 'PRATICA_ASSEGNATA_ALTRO_CDF', status: 403 },
  ] as const;

  for (const caso of casi) {
    const { dipendenze, notificheInviate } = creaDipendenzeMock({
      eseguiRpcChiusura: async () => ({
        data: {
          esito: 'CONFLITTO',
          codice_conflitto: caso.codice,
          audit_id: 101,
          id_pratica: ID_PRATICA,
          codice_pratica: 'PH-2026-CHI001',
          stato_corrente: 'ARCHIVIATA',
        },
        error: null,
      }),
    });
    const res = await creaHandlerChiusuraPratica(dipendenze)(creaRichiestaPost());
    assertEquals(res.status, caso.status);
    assertEquals((await res.json()).codice, caso.codice);
    assertEquals(notificheInviate.length, 0);
  }
});

Deno.test('handler risponde 200 su chiusura valida, non espone owner_id e invia notifica cieca CHIUSURA', async () => {
  const { dipendenze, logStatus, notificheInviate, fallbackChiamati } = creaDipendenzeMock();
  const res = await creaHandlerChiusuraPratica(dipendenze)(creaRichiestaPost());

  assertEquals(res.status, 200);
  assertEquals(logStatus[0], 200);

  const body = await res.json();
  assertEquals(body.idPratica, ID_PRATICA);
  assertEquals(body.statoCorrente, 'CHIUSA');
  assertEquals(body.solaLettura, true);
  assertEquals(body.esitoPratica, 'RISOLTA_PROCEDURA_INFORMALE');
  assertEquals(body.auditId, 99);
  assertEquals(body.notificaInviata, true);
  assertEquals('owner_id' in body, false);
  assertEquals('ownerId' in body, false);

  assertEquals(notificheInviate.length, 1);
  assertEquals(notificheInviate[0].a, 'CHIUSA');
  assertEquals(notificheInviate[0].da, 'IN_LAVORAZIONE');
  assertEquals(notificheInviate[0].idUtente, ID_UTENTE);
  assertEquals(fallbackChiamati.length, 0);
});

Deno.test('handler usa fallback DB se notifica-invia-cieca fallisce e resta 200 in best-effort', async () => {
  const { dipendenze, fallbackChiamati } = creaDipendenzeMock({
    inviaNotificaCieca: async () => {
      throw new Error('timeout rete');
    },
  });
  const res = await creaHandlerChiusuraPratica(dipendenze)(creaRichiestaPost());
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.notificaInviata, true);
  assertEquals(fallbackChiamati.length, 1);
  assertEquals(fallbackChiamati[0].chiaveDeduplica, `${ID_TRANSIZIONE}:${ID_UTENTE}:CHIUSURA`);
  assertEquals(MESSAGGIO_NOTIFICA_CHIUSURA, 'La tua segnalazione è stata chiusa.');
});

Deno.test('handler risponde 500 se la RPC di audit/persistenza fallisce senza inviare notifiche', async () => {
  const { dipendenze, notificheInviate } = creaDipendenzeMock({
    eseguiRpcChiusura: async () => ({
      data: null,
      error: { code: 'XX000', message: 'Errore audit' },
    }),
  });
  const res = await creaHandlerChiusuraPratica(dipendenze)(creaRichiestaPost());
  assertEquals(res.status, 500);
  assertEquals((await res.json()).codice, 'ERRORE_AUDIT_O_PERSISTENZA');
  assertEquals(notificheInviate.length, 0);
});
