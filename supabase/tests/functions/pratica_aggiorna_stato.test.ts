import { assertEquals } from '@std/assert';
import {
  creaHandlerAggiornaStato,
  ERRORE_RICHIESTA_INTEGRAZIONI_SENZA_NOTA,
  validaRichiestaAggiornamento,
  type CodiceConflittoAvanzamento,
  type DipendenzeAggiornamento,
  type ParametriNotificaInApp,
  type PayloadNotificaTransizione,
  type RichiestaAggiornamento,
  type RisultatoRpcAggiornamentoSuccesso,
} from '../../functions/pratica-aggiorna-stato/aggiornaStato.ts';

const ID_CDF = '20000000-0000-4000-8000-000000000001';
const ID_UTENTE = '10000000-0000-4000-8000-000000000001';
const ID_PRATICA = '11111111-1111-4111-8111-000000000001';
const ID_TRANSIZIONE = '33333333-3333-4333-8333-000000000001';
const ID_NOTA = '44444444-4444-4444-8444-000000000001';
const NOTA = { payloadCifrato: 'bm90YV9jaWZyYXRh', iv: 'MTIzNDU2Nzg5MDEy', visibileUtente: true };

function successo(
  override: Partial<RisultatoRpcAggiornamentoSuccesso> = {},
): RisultatoRpcAggiornamentoSuccesso {
  return {
    esito: 'SUCCESSO',
    id_pratica: ID_PRATICA,
    codice_pratica: 'PH-2026-ABC123',
    owner_id: ID_UTENTE,
    stato_precedente: 'PRESA_IN_CARICO',
    stato_corrente: 'IN_LAVORAZIONE',
    id_transizione: ID_TRANSIZIONE,
    id_nota: null,
    nota_visibile_utente: null,
    audit_id: 77,
    data_aggiornamento: '2026-12-11T10:00:00.000Z',
    ...override,
  };
}

function creaMock(override: Partial<DipendenzeAggiornamento> = {}) {
  const log: number[] = [];
  const notificheCieche: PayloadNotificaTransizione[] = [];
  const notificheInApp: ParametriNotificaInApp[] = [];
  const chiamateRpc: RichiestaAggiornamento[] = [];

  const dipendenze: DipendenzeAggiornamento = {
    autenticaCdf: async () => ({ ok: true, userId: ID_CDF }),
    eseguiRpcAggiornamento: async (_cdf, richiesta) => {
      chiamateRpc.push(richiesta);
      return { data: successo(), error: null };
    },
    inviaNotificaCieca: async (p) => {
      notificheCieche.push(p);
      return true;
    },
    salvaNotificaInApp: async (p) => {
      notificheInApp.push(p);
      return true;
    },
    registraLog: async (status) => {
      log.push(status);
    },
    ...override,
  };
  return { dipendenze, log, notificheCieche, notificheInApp, chiamateRpc };
}

function post(body: unknown = { idPratica: ID_PRATICA, nuovoStato: 'IN_LAVORAZIONE' }): Request {
  return new Request('http://localhost/pratica-aggiorna-stato', {
    method: 'POST',
    headers: { Authorization: 'Bearer fake-jwt', 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

Deno.test('validazione accetta solo stato, sola nota o entrambi', () => {
  assertEquals(validaRichiestaAggiornamento({ idPratica: ID_PRATICA, nuovoStato: 'IN_ATTESA_INTEGRAZIONI', nota: NOTA }).valido, true);
  assertEquals(validaRichiestaAggiornamento({ idPratica: ID_PRATICA, nuovoStato: 'IN_LAVORAZIONE' }).valido, true);
  assertEquals(validaRichiestaAggiornamento({ idPratica: ID_PRATICA, nota: NOTA }).valido, true);
  assertEquals(validaRichiestaAggiornamento({ idPratica: ID_PRATICA, nuovoStato: 'IN_LAVORAZIONE', nota: NOTA }).valido, true);
});

Deno.test('validazione: la richiesta di integrazioni esige una nota visibile all’utente (RF_GCDF_05)', () => {
  const casi: unknown[] = [
    { idPratica: ID_PRATICA, nuovoStato: 'IN_ATTESA_INTEGRAZIONI' },
    { idPratica: ID_PRATICA, nuovoStato: 'IN_ATTESA_INTEGRAZIONI', nota: null },
    { idPratica: ID_PRATICA, nuovoStato: 'IN_ATTESA_INTEGRAZIONI', nota: { ...NOTA, visibileUtente: false } },
  ];
  for (const caso of casi) {
    const esito = validaRichiestaAggiornamento(caso);
    assertEquals(esito.valido, false);
    if (!esito.valido) assertEquals(esito.errore, ERRORE_RICHIESTA_INTEGRAZIONI_SENZA_NOTA);
  }
});

Deno.test('handler: richiesta di integrazioni senza nota risponde 400 e non chiama il database', async () => {
  const { dipendenze, chiamateRpc } = creaMock();
  const r = await creaHandlerAggiornaStato(dipendenze)(
    post({ idPratica: ID_PRATICA, nuovoStato: 'IN_ATTESA_INTEGRAZIONI' }),
  );
  assertEquals(r.status, 400);
  assertEquals(chiamateRpc.length, 0);
});

Deno.test('validazione rifiuta richieste incomplete o malformate', () => {
  const casi: unknown[] = [
    null,
    [],
    { idPratica: 'non-un-uuid', nuovoStato: 'IN_LAVORAZIONE' },
    { idPratica: ID_PRATICA },
    { idPratica: ID_PRATICA, nuovoStato: 'CHIUSA' },
    { idPratica: ID_PRATICA, nuovoStato: 'ARCHIVIATA' },
    { idPratica: ID_PRATICA, nota: { ...NOTA, iv: 'corto' } },
    { idPratica: ID_PRATICA, nota: { ...NOTA, payloadCifrato: 'testo in chiaro!' } },
    { idPratica: ID_PRATICA, nota: { ...NOTA, payloadCifrato: '' } },
    { idPratica: ID_PRATICA, nota: { ...NOTA, visibileUtente: 'si' } },
    { idPratica: ID_PRATICA, nota: { ...NOTA, payloadCifrato: 'A'.repeat(16_385) } },
  ];
  for (const caso of casi) {
    assertEquals(validaRichiestaAggiornamento(caso).valido, false, JSON.stringify(caso)?.slice(0, 60));
  }
});

Deno.test('handler risponde 200 al preflight CORS e 405 ai metodi diversi da POST', async () => {
  const { dipendenze } = creaMock();
  const handler = creaHandlerAggiornaStato(dipendenze);
  assertEquals((await handler(new Request('http://localhost/x', { method: 'OPTIONS' }))).status, 200);
  assertEquals((await handler(new Request('http://localhost/x', { method: 'GET' }))).status, 405);
});

Deno.test('handler propaga 401 e 403 di autenticazione (ruolo non CDF o MFA mancante)', async () => {
  for (const [status, codice] of [[401, 'TOKEN_MANCANTE'], [403, 'MFA_RICHIESTA']] as const) {
    const { dipendenze, chiamateRpc } = creaMock({
      autenticaCdf: async () => ({ ok: false, status, codice, messaggio: 'x' }),
    });
    const r = await creaHandlerAggiornaStato(dipendenze)(post());
    assertEquals(r.status, status);
    assertEquals(chiamateRpc.length, 0);
  }
});

Deno.test('handler risponde 400 per JSON malformato e per richiesta non valida, senza toccare il database', async () => {
  const { dipendenze, chiamateRpc } = creaMock();
  const handler = creaHandlerAggiornaStato(dipendenze);
  assertEquals((await handler(post('{non json'))).status, 400);
  assertEquals((await handler(post({ idPratica: ID_PRATICA }))).status, 400);
  assertEquals(chiamateRpc.length, 0);
});

Deno.test('handler mappa gli errori della RPC: 404, 403, 400 e 500 con stato invariato', async () => {
  const casi: Array<[string, number, string]> = [
    ['P0002', 404, 'PRATICA_NON_TROVATA'],
    ['42501', 403, 'RUOLO_NON_AUTORIZZATO'],
    ['22023', 400, 'RICHIESTA_NON_VALIDA'],
    ['XX000', 500, 'ERRORE_AUDIT_O_PERSISTENZA'],
  ];
  for (const [code, status, codice] of casi) {
    const { dipendenze, notificheCieche } = creaMock({
      eseguiRpcAggiornamento: async () => ({ data: null, error: { code, message: 'dettaglio interno' } }),
    });
    const r = await creaHandlerAggiornaStato(dipendenze)(post());
    const corpo = await r.json();
    assertEquals(r.status, status);
    assertEquals(corpo.codice, codice);
    assertEquals(String(corpo.messaggio).includes('dettaglio interno'), false);
    assertEquals(notificheCieche.length, 0);
  }
});

Deno.test('handler risponde 409 per ogni conflitto senza inviare notifiche', async () => {
  const codici: CodiceConflittoAvanzamento[] = [
    'PRATICA_SOLA_LETTURA',
    'PRATICA_NON_PRESA_IN_CARICO',
    'PRATICA_ASSEGNATA_AD_ALTRO_CDF',
    'TRANSIZIONE_NON_AMMESSA',
  ];
  for (const codice of codici) {
    const { dipendenze, notificheCieche, notificheInApp } = creaMock({
      eseguiRpcAggiornamento: async () => ({
        data: {
          esito: 'CONFLITTO',
          codice_conflitto: codice,
          audit_id: 9,
          id_pratica: ID_PRATICA,
          codice_pratica: 'PH-2026-ABC123',
          stato_corrente: 'ARCHIVIATA',
        },
        error: null,
      }),
    });
    const r = await creaHandlerAggiornaStato(dipendenze)(post({ idPratica: ID_PRATICA, nota: NOTA }));
    assertEquals(r.status, 409);
    assertEquals((await r.json()).codice, codice);
    assertEquals(notificheCieche.length + notificheInApp.length, 0);
  }
});

Deno.test('handler: cambio di stato inoltra i parametri alla RPC, notifica l’utente e non espone owner_id', async () => {
  const { dipendenze, chiamateRpc, notificheCieche, log } = creaMock();
  const r = await creaHandlerAggiornaStato(dipendenze)(
    post({ idPratica: ID_PRATICA, nuovoStato: 'IN_LAVORAZIONE', nota: NOTA }),
  );
  const corpo = await r.json();
  assertEquals(r.status, 200);
  assertEquals(chiamateRpc[0].nuovoStato, 'IN_LAVORAZIONE');
  assertEquals(chiamateRpc[0].nota?.visibileUtente, true);
  assertEquals(notificheCieche[0], {
    idTransizione: ID_TRANSIZIONE,
    idPratica: ID_PRATICA,
    idUtente: ID_UTENTE,
    idCdf: ID_CDF,
    da: 'PRESA_IN_CARICO',
    a: 'IN_LAVORAZIONE',
  });
  assertEquals(corpo.notificaInviata, true);
  assertEquals('owner_id' in corpo || JSON.stringify(corpo).includes(ID_UTENTE), false);
  assertEquals(log, [200]);
});

Deno.test('handler: se notifica-invia-cieca non risponde ripiega sull’avviso in-app deduplicato', async () => {
  const { dipendenze, notificheInApp } = creaMock({
    eseguiRpcAggiornamento: async () => ({
      data: successo({ stato_corrente: 'IN_ATTESA_INTEGRAZIONI' }),
      error: null,
    }),
    inviaNotificaCieca: async () => {
      throw new Error('timeout');
    },
  });
  const r = await creaHandlerAggiornaStato(dipendenze)(post({ idPratica: ID_PRATICA, nuovoStato: 'IN_ATTESA_INTEGRAZIONI', nota: NOTA }));
  assertEquals((await r.json()).notificaInviata, true);
  assertEquals(notificheInApp[0].tipo, 'INTEGRAZIONI_RICHIESTE');
  assertEquals(notificheInApp[0].chiaveDeduplica, `${ID_TRANSIZIONE}:${ID_UTENTE}:INTEGRAZIONI_RICHIESTE`);
  assertEquals(notificheInApp[0].messaggioGenerico.includes('Per la tua segnalazione'), true);
});

Deno.test('handler mantiene 200 con notificaInviata=false se falliscono entrambi i canali (DPD Observer)', async () => {
  const { dipendenze } = creaMock({
    inviaNotificaCieca: async () => false,
    salvaNotificaInApp: async () => {
      throw new Error('db giù');
    },
  });
  const r = await creaHandlerAggiornaStato(dipendenze)(post());
  assertEquals(r.status, 200);
  assertEquals((await r.json()).notificaInviata, false);
});

Deno.test('handler: con entrambi i canali in errore risponde 200, lascia la pratica in attesa e registra l’errore senza testi', async () => {
  const errori: string[] = [];
  const originale = console.error;
  console.error = (...args: unknown[]) => {
    errori.push(args.map(String).join(' '));
  };
  try {
    const { dipendenze, log } = creaMock({
      eseguiRpcAggiornamento: async () => ({
        data: successo({ stato_corrente: 'IN_ATTESA_INTEGRAZIONI' }),
        error: null,
      }),
      inviaNotificaCieca: async () => {
        throw new Error('smtp giù');
      },
      salvaNotificaInApp: async () => {
        throw new Error('db giù');
      },
    });
    const r = await creaHandlerAggiornaStato(dipendenze)(
      post({ idPratica: ID_PRATICA, nuovoStato: 'IN_ATTESA_INTEGRAZIONI', nota: NOTA }),
    );
    const corpo = await r.json();
    assertEquals(r.status, 200);
    assertEquals(corpo.statoCorrente, 'IN_ATTESA_INTEGRAZIONI');
    assertEquals(corpo.notificaInviata, false);
    assertEquals(log, [200]);
  } finally {
    console.error = originale;
  }
  assertEquals(errori.length, 2);
  for (const riga of errori) {
    assertEquals(riga.includes('ERRORE_NOTIFICA_AVANZAMENTO'), true);
    assertEquals(riga.includes(ID_PRATICA), true);
    assertEquals(riga.includes(NOTA.payloadCifrato), false);
  }
});

Deno.test('handler: sola nota visibile genera un avviso in-app generico, senza usare notifica-invia-cieca', async () => {
  const { dipendenze, notificheCieche, notificheInApp } = creaMock({
    eseguiRpcAggiornamento: async () => ({
      data: successo({
        stato_precedente: 'IN_LAVORAZIONE',
        stato_corrente: 'IN_LAVORAZIONE',
        id_transizione: null,
        id_nota: ID_NOTA,
        nota_visibile_utente: true,
      }),
      error: null,
    }),
  });
  const r = await creaHandlerAggiornaStato(dipendenze)(post({ idPratica: ID_PRATICA, nota: NOTA }));
  const corpo = await r.json();
  assertEquals(corpo.notificaInviata, true);
  assertEquals(corpo.idTransizione, null);
  assertEquals(notificheCieche.length, 0);
  assertEquals(notificheInApp[0].tipo, 'AGGIORNAMENTO');
  assertEquals(notificheInApp[0].chiaveDeduplica, `${ID_NOTA}:${ID_UTENTE}:AGGIORNAMENTO`);
});

Deno.test('handler: sola nota riservata non notifica nessuno', async () => {
  const { dipendenze, notificheCieche, notificheInApp } = creaMock({
    eseguiRpcAggiornamento: async () => ({
      data: successo({ id_transizione: null, id_nota: ID_NOTA, nota_visibile_utente: false }),
      error: null,
    }),
  });
  const r = await creaHandlerAggiornaStato(dipendenze)(
    post({ idPratica: ID_PRATICA, nota: { ...NOTA, visibileUtente: false } }),
  );
  assertEquals((await r.json()).notificaInviata, null);
  assertEquals(notificheCieche.length + notificheInApp.length, 0);
});

Deno.test('handler risponde 500 ERRORE_INTERNO su eccezione imprevista', async () => {
  const { dipendenze } = creaMock({
    eseguiRpcAggiornamento: async () => {
      throw new Error('boom');
    },
  });
  const r = await creaHandlerAggiornaStato(dipendenze)(post());
  assertEquals(r.status, 500);
  assertEquals((await r.json()).codice, 'ERRORE_INTERNO');
});
