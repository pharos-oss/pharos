import { assertEquals } from '@std/assert';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { verificaAuthUtente } from '../../functions/_shared/authGuard.ts';
import type { EsitoAuth } from '../../functions/_shared/endpointGet.ts';
import type { DipendenzeEndpointUtente } from '../../functions/_shared/utenteEndpoint.ts';
import { creaHandlerDettaglioUtente } from '../../functions/segnalazione-utente-dettaglio/index.ts';
import { creaHandlerListaUtente } from '../../functions/segnalazioni-utente-lista/index.ts';

const ID_UTENTE = 'utente-account-1';
const ID_PRATICA = '22222222-2222-4222-8222-222222222222';
const AUTH_OK: EsitoAuth = { ok: true, userId: ID_UTENTE };

interface RispostaRpc {
  data?: unknown;
  error?: { code?: string; message?: string } | null;
}

function creaDipendenze(esitoAuth: EsitoAuth, risposte: Record<string, RispostaRpc> = {}) {
  const chiamate: Array<{ nome: string; parametri: Record<string, unknown> }> = [];
  const client = {
    rpc: (nome: string, parametri: Record<string, unknown>) => {
      chiamate.push({ nome, parametri });
      const r = risposte[nome] ?? {};
      return Promise.resolve({ data: r.data ?? null, error: r.error ?? null });
    },
  } as unknown as SupabaseClient;
  const statusRegistrati: number[] = [];
  const dipendenze: DipendenzeEndpointUtente = {
    verificaAuth: () => Promise.resolve(esitoAuth),
    creaClientAdmin: () => client,
    registraLog: (voce) => {
      statusRegistrati.push(voce.status);
      return Promise.resolve();
    },
  };
  return { dipendenze, chiamate, statusRegistrati };
}

function creaJwt(): string {
  return `h.${btoa(JSON.stringify({ aal: 'aal1' })).replace(/=+$/, '')}.s`;
}

function richiestaConToken(token?: string): Request {
  return new Request('http://localhost/x', {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

// --- authGuard: ruolo UTENTE ------------------------------------------------------------

Deno.test('TC-INT-API-203.01 — verificaAuthUtente: 401 senza token', async () => {
  const esito = await verificaAuthUtente(richiestaConToken(), () => Promise.resolve(null));
  assertEquals(esito.ok, false);
  if (!esito.ok) assertEquals(esito.status, 401);
});

Deno.test('TC-INT-API-203.02 — verificaAuthUtente: 401 con sessione non valida', async () => {
  const esito = await verificaAuthUtente(richiestaConToken(creaJwt()), () => Promise.resolve(null));
  assertEquals(esito.ok, false);
  if (!esito.ok) assertEquals(esito.codice, 'SESSIONE_NON_VALIDA');
});

Deno.test('TC-INT-API-203.03 — verificaAuthUtente: 403 per ruolo diverso da UTENTE', async () => {
  const esito = await verificaAuthUtente(
    richiestaConToken(creaJwt()),
    () => Promise.resolve({ id: ID_UTENTE, app_metadata: { ruolo: 'CDF' } }),
  );
  assertEquals(esito.ok, false);
  if (!esito.ok) assertEquals(esito.status, 403);
});

Deno.test('TC-INT-API-203.04 — verificaAuthUtente: ok per UTENTE senza MFA e identità presa dal token', async () => {
  const esito = await verificaAuthUtente(
    richiestaConToken(creaJwt()),
    () => Promise.resolve({ id: ID_UTENTE, app_metadata: { ruolo: 'UTENTE' } }),
  );
  assertEquals(esito, { ok: true, userId: ID_UTENTE });
});

// --- elenco -----------------------------------------------------------------------------

Deno.test('TC-INT-API-203.05 — lista: 405 per metodo non GET, registrato nel log tecnico', async () => {
  const { dipendenze, statusRegistrati } = creaDipendenze(AUTH_OK);
  const risposta = await creaHandlerListaUtente(dipendenze)(
    new Request('http://localhost/x', { method: 'POST' }),
  );
  assertEquals(risposta.status, 405);
  assertEquals(statusRegistrati, [405]);
});

Deno.test('TC-INT-API-203.06 — lista: propaga 403 dell’autenticazione senza interrogare il database', async () => {
  const { dipendenze, chiamate } = creaDipendenze({
    ok: false,
    status: 403,
    codice: 'RUOLO_NON_AUTORIZZATO',
    messaggio: 'no',
  });
  const risposta = await creaHandlerListaUtente(dipendenze)(new Request('http://localhost/x'));
  assertEquals(risposta.status, 403);
  assertEquals(chiamate.length, 0);
});

Deno.test('TC-INT-API-203.07 — lista: 200 con mappatura camelCase e identità dal token', async () => {
  const { dipendenze, chiamate } = creaDipendenze(AUTH_OK, {
    rpc_utente_elenco_pratiche: {
      data: [
        {
          id: ID_PRATICA,
          codice_pratica: 'PH-2026-ABC123',
          tipologia: 'STALKING',
          stato_corrente: 'IN_LAVORAZIONE',
          sola_lettura: false,
          data_invio: '2026-11-05T11:22:00Z',
          ultimo_aggiornamento: '2026-11-12T09:45:00Z',
        },
      ],
    },
  });
  const risposta = await creaHandlerListaUtente(dipendenze)(new Request('http://localhost/x'));
  const corpo = await risposta.json();

  assertEquals(risposta.status, 200);
  assertEquals(chiamate[0].nome, 'rpc_utente_elenco_pratiche');
  assertEquals(chiamate[0].parametri, { p_utente_id: ID_UTENTE });
  assertEquals(corpo.pratiche[0].codicePratica, 'PH-2026-ABC123');
  assertEquals(corpo.pratiche[0].statoCorrente, 'IN_LAVORAZIONE');
  assertEquals(corpo.pratiche[0].solaLettura, false);
});

Deno.test('TC-INT-API-203.08 — lista: 500 se la RPC fallisce', async () => {
  const { dipendenze, statusRegistrati } = creaDipendenze(AUTH_OK, {
    rpc_utente_elenco_pratiche: { error: { message: 'boom' } },
  });
  const risposta = await creaHandlerListaUtente(dipendenze)(new Request('http://localhost/x'));
  assertEquals(risposta.status, 500);
  assertEquals(statusRegistrati, [500]);
});

// --- dettaglio --------------------------------------------------------------------------

Deno.test('TC-INT-API-203.09 — dettaglio: 400 se idPratica manca o non è un UUID', async () => {
  const { dipendenze, chiamate, statusRegistrati } = creaDipendenze(AUTH_OK);
  const handler = creaHandlerDettaglioUtente(dipendenze);

  assertEquals((await handler(new Request('http://localhost/x'))).status, 400);
  assertEquals((await handler(new Request('http://localhost/x?idPratica=abc'))).status, 400);
  assertEquals(chiamate.length, 0);
  assertEquals(statusRegistrati, [400, 400]);
});

Deno.test('TC-INT-API-203.10 — dettaglio: 404 se la pratica non è dell’utente (P0002)', async () => {
  const { dipendenze } = creaDipendenze(AUTH_OK, {
    rpc_utente_dettaglio_pratica: { error: { code: 'P0002' } },
  });
  const risposta = await creaHandlerDettaglioUtente(dipendenze)(
    new Request(`http://localhost/x?idPratica=${ID_PRATICA}`),
  );
  assertEquals(risposta.status, 404);
});

Deno.test('TC-INT-API-203.11 — dettaglio: 500 per errore generico della RPC', async () => {
  const { dipendenze } = creaDipendenze(AUTH_OK, {
    rpc_utente_dettaglio_pratica: { error: { code: 'XX000' } },
  });
  const risposta = await creaHandlerDettaglioUtente(dipendenze)(
    new Request(`http://localhost/x?idPratica=${ID_PRATICA}`),
  );
  assertEquals(risposta.status, 500);
});

Deno.test('TC-INT-API-203.12 — dettaglio: 200 con cronologia, note cifrate e DEK utente', async () => {
  const { dipendenze, chiamate } = creaDipendenze(AUTH_OK, {
    rpc_utente_dettaglio_pratica: {
      data: {
        id: ID_PRATICA,
        codice_pratica: 'PH-2026-ABC123',
        tipologia: 'STALKING',
        stato_corrente: 'IN_LAVORAZIONE',
        sola_lettura: false,
        data_invio: '2026-11-05T11:22:00Z',
        numero_allegati: 3,
        dek_cifrata_utente: 'ZGVr',
        iv_dek_utente: 'AAAAAAAAAAAAAAAA',
        cronologia_stati: [
          { id: 's1', stato: 'INVIATA', data_transizione: '2026-11-05T11:22:00Z' },
        ],
        note_visibili: [
          {
            id: 'n1',
            payload_cifrato: 'Y2lmcmF0bw==',
            iv: 'AAAAAAAAAAAAAAAA',
            versione_algoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
            data_inserimento: '2026-11-12T09:45:00Z',
          },
        ],
        esito_pratica: {
          id: 'e1',
          esito: 'RISOLTA_PROCEDURA_INFORMALE',
          nota_conclusiva_cifrata: null,
          iv: null,
          versione_algoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
          data_chiusura: '2026-11-20T10:00:00Z',
        },
      },
    },
  });
  const risposta = await creaHandlerDettaglioUtente(dipendenze)(
    new Request(`http://localhost/x?idPratica=${ID_PRATICA}`),
  );
  const corpo = await risposta.json();

  assertEquals(risposta.status, 200);
  assertEquals(chiamate[0].parametri, { p_utente_id: ID_UTENTE, p_pratica_id: ID_PRATICA });
  assertEquals(corpo.cronologiaStati[0].stato, 'INVIATA');
  assertEquals(corpo.noteVisibili[0].payloadCifrato, 'Y2lmcmF0bw==');
  assertEquals(corpo.dekCifrataUtente, 'ZGVr');
  assertEquals(corpo.numeroAllegati, 3);
  assertEquals(corpo.esitoPratica?.esito, 'RISOLTA_PROCEDURA_INFORMALE');
});
