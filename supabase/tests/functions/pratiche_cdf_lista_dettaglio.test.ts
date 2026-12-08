import { assertEquals, assertThrows } from 'jsr:@std/assert';
import {
  PBKDF2_ITERAZIONI_MINIME,
  estraiIterazioniPbkdf2,
  mappaKeystoreDto,
} from '../../functions/cdf-recupera-keystore/keystore.ts';
import {
  creaRispostaElencoCdf,
  type RigaPraticaRpc,
} from '../../functions/pratiche-cdf-lista/elenco.ts';
import { rispostaErroreJson, rispostaOkJson } from '../../functions/_shared/errors.ts';
import { creaHandlerDettaglioCdf } from '../../functions/pratiche-cdf-dettaglio/index.ts';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CHIAVE_2026 = 'cdf-key-2026-v1';

function creaRigaPratica(parziale: Partial<RigaPraticaRpc>): RigaPraticaRpc {
  return {
    id: 'p-0',
    codice_pratica: '#SGN-2026-0000',
    tipologia: 'Molestia morale',
    data_ricezione: '2026-11-16T10:00:00Z',
    stato_corrente: 'INVIATA',
    key_version_id: CHIAVE_2026,
    numero_eventi_allegati: 0,
    ...parziale,
  };
}

function creaKeystoreRpc(versioneAlgoritmo: string) {
  return {
    key_version_id: CHIAVE_2026,
    keystore_cifrato: 'a2V5c3RvcmU=',
    iv: 'MTIzNDU2Nzg5MDEy',
    salt_kdf: 'c2FsdA==',
    versione_algoritmo: versioneAlgoritmo,
  };
}

function creaPraticheCampione(): RigaPraticaRpc[] {
  return [
    creaRigaPratica({
      id: 'p-1',
      codice_pratica: '#SGN-2026-0001',
      numero_eventi_allegati: 2,
    }),
    creaRigaPratica({
      id: 'p-2',
      codice_pratica: '#SGN-2026-0002',
      tipologia: 'Mobbing',
      data_ricezione: '2026-10-01T10:00:00Z',
      stato_corrente: 'PRESA_IN_CARICO',
    }),
    creaRigaPratica({
      id: 'p-3',
      codice_pratica: '#SGN-2026-0003',
      tipologia: 'Stalking',
      data_ricezione: '2026-09-01T10:00:00Z',
      stato_corrente: 'IN_LAVORAZIONE',
      numero_eventi_allegati: 1,
    }),
    creaRigaPratica({
      id: 'p-4',
      codice_pratica: '#SGN-2026-0004',
      tipologia: 'Discriminazione',
      data_ricezione: '2026-08-01T10:00:00Z',
      stato_corrente: 'IN_ATTESA_INTEGRAZIONI',
      numero_eventi_allegati: 3,
    }),
    creaRigaPratica({
      id: 'p-5',
      codice_pratica: '#SGN-2026-0005',
      tipologia: 'Violenza di genere',
      data_ricezione: '2026-07-01T10:00:00Z',
      stato_corrente: 'CHIUSA',
      numero_eventi_allegati: 4,
    }),
    creaRigaPratica({
      id: 'p-6',
      codice_pratica: '#SGN-2025-0006',
      tipologia: 'Straining',
      data_ricezione: '2025-07-01T10:00:00Z',
      stato_corrente: 'CHIUSA',
      key_version_id: 'cdf-key-2025-v1',
      numero_eventi_allegati: 1,
    }),
  ];
}

Deno.test('validazione UUID v4 per pratiche-cdf-dettaglio rifiuta valori malformati', () => {
  assertEquals(UUID_V4_REGEX.test('non-un-uuid'), false);
  assertEquals(UUID_V4_REGEX.test('11111111-1111-1111-8111-111111111111'), false);
  assertEquals(UUID_V4_REGEX.test('11111111-1111-4111-8111-111111111111'), true);
});

Deno.test('rispostaErroreJson formatta correttamente status e payload JSON senza stacktrace', async () => {
  const res = rispostaErroreJson(403, 'MFA_RICHIESTA', 'MFA obbligatoria.');
  assertEquals(res.status, 403);
  assertEquals(res.headers.get('Content-Type'), 'application/json');
  const body = await res.json();
  assertEquals(body, { codice: 'MFA_RICHIESTA', messaggio: 'MFA obbligatoria.' });
});

Deno.test('rispostaOkJson restituisce payload JSON con status 200', async () => {
  const res = rispostaOkJson({ pratiche: [], kpi: { nuoveDaPrendereInCarico: 0 } });
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.pratiche.length, 0);
});

Deno.test('estrae le iterazioni PBKDF2 dalla versione algoritmo del keystore', () => {
  assertEquals(estraiIterazioniPbkdf2('AES-256-GCM+PBKDF2-SHA256-600K'), 600_000);
  assertEquals(estraiIterazioniPbkdf2('AES-256-GCM+PBKDF2-SHA256-600000'), 600_000);
  assertEquals(estraiIterazioniPbkdf2('PBKDF2-SHA256-1M'), 0);
});

Deno.test('mappa il keystore CDF cifrato nel DTO del client', () => {
  const dto = mappaKeystoreDto(creaKeystoreRpc('AES-256-GCM+PBKDF2-SHA256-600K'));

  assertEquals(dto.keyVersionId, CHIAVE_2026);
  assertEquals(dto.chiavePrivataCifrataBase64, 'a2V5c3RvcmU=');
  assertEquals(dto.saltBase64, 'c2FsdA==');
  assertEquals(dto.ivBase64, 'MTIzNDU2Nzg5MDEy');
  assertEquals(dto.iterazioniPbkdf2, PBKDF2_ITERAZIONI_MINIME);
});

Deno.test('rifiuta un keystore CDF con iterazioni PBKDF2 insufficienti', () => {
  assertThrows(
    () => mappaKeystoreDto(creaKeystoreRpc('AES-256-GCM+PBKDF2-SHA256-10K')),
    Error,
    'iterazioni PBKDF2',
  );
});

Deno.test('rifiuta un keystore CDF con algoritmo o formato non supportato', () => {
  for (const versione of ['AES-128-GCM+PBKDF2-SHA256-600K', 'AES-256-GCM+PBKDF2-SHA512-600K', 'PBKDF2-600000']) {
    assertThrows(
      () => mappaKeystoreDto(creaKeystoreRpc(versione)),
      Error,
      'non supportato',
    );
  }
});

Deno.test('la dashboard CDF gestisce un elenco vuoto con KPI a zero', () => {
  const risposta = creaRispostaElencoCdf([], 2026);

  assertEquals(risposta.pratiche, []);
  assertEquals(risposta.kpi, {
    nuoveDaPrendereInCarico: 0,
    inLavorazione: 0,
    inAttesaIntegrazioni: 0,
    chiuseAnnoCorrente: 0,
  });
});

Deno.test('la dashboard CDF calcola i KPI per stato e anno corrente', () => {
  const risposta = creaRispostaElencoCdf(creaPraticheCampione(), 2026);

  assertEquals(risposta.kpi, {
    nuoveDaPrendereInCarico: 1,
    inLavorazione: 2,
    inAttesaIntegrazioni: 1,
    chiuseAnnoCorrente: 1,
  });
});

Deno.test('la dashboard CDF mappa i soli metadati non riservati', () => {
  const risposta = creaRispostaElencoCdf(creaPraticheCampione(), 2026);

  assertEquals(risposta.pratiche.length, 6);
  assertEquals(risposta.pratiche[0], {
    id: 'p-1',
    codicePratica: '#SGN-2026-0001',
    tipologia: 'Molestia morale',
    dataRicezione: '2026-11-16T10:00:00Z',
    statoCorrente: 'INVIATA',
    keyVersionId: CHIAVE_2026,
    numeroEventiAllegati: 2,
  });
  assertEquals(JSON.stringify(risposta).includes('payload_cifrato'), false);
});

const ID_PRATICA_DETTAGLIO = '11111111-1111-4111-8111-000000000001';
const ID_CDF_DETTAGLIO = '20000000-0000-4000-8000-000000000001';

/** Client finto: registra l'ordine delle RPC e risponde con i dati indicati. */
function creaClientDettaglio(opzioni: {
  integrazioni: unknown[];
  erroreAudit?: boolean;
  esitoAudit?: string;
}) {
  const chiamate: { nome: string; args: Record<string, unknown> }[] = [];
  const client = {
    rpc: (nome: string, args: Record<string, unknown>) => {
      chiamate.push({ nome, args });
      if (nome === 'rpc_cdf_consulta_integrazioni') {
        return Promise.resolve({ data: opzioni.integrazioni, error: null });
      }
      if (nome === 'rpc_cdf_consulta_pratica') {
        return Promise.resolve({ data: { id: ID_PRATICA_DETTAGLIO }, error: null });
      }
      if (nome === 'rpc_cdf_registra_consultazione_integrazioni') {
        return Promise.resolve(
          opzioni.erroreAudit
            ? { data: null, error: { code: 'XX000' } }
            : { data: { esito: opzioni.esitoAudit ?? 'SUCCESSO', audit_id: 7 }, error: null },
        );
      }
      return Promise.resolve({ data: null, error: { code: 'XX000' } });
    },
  };
  return { client, chiamate };
}

function richiestaDettaglio(): Request {
  return new Request(`http://localhost/pratiche-cdf-dettaglio?idPratica=${ID_PRATICA_DETTAGLIO}`, {
    method: 'GET',
    headers: { Authorization: 'Bearer fake-jwt' },
  });
}

function handlerDettaglio(client: unknown) {
  return creaHandlerDettaglioCdf({
    verificaAuth: async () => ({ ok: true, userId: ID_CDF_DETTAGLIO }),
    creaClientAdmin: () => client as never,
    registraLog: async () => {},
  });
}

Deno.test('dettaglio pratica: l’accesso alle integrazioni è registrato dopo la consultazione auditata', async () => {
  const { client, chiamate } = creaClientDettaglio({ integrazioni: [{ id: 'i-1' }, { id: 'i-2' }] });
  const r = await handlerDettaglio(client)(richiestaDettaglio());
  const corpo = await r.json();

  assertEquals(r.status, 200);
  assertEquals(corpo.integrazioni.length, 2);
  assertEquals(chiamate.map((c) => c.nome), [
    'rpc_cdf_consulta_integrazioni',
    'rpc_cdf_consulta_pratica',
    'rpc_cdf_registra_consultazione_integrazioni',
  ]);
  assertEquals(chiamate[2].args.p_numero_integrazioni, 2);
  assertEquals(JSON.stringify(chiamate[2].args).includes('i-1'), false);
});

Deno.test('dettaglio pratica: senza integrazioni non scrive la voce di audit dedicata', async () => {
  const { client, chiamate } = creaClientDettaglio({ integrazioni: [] });
  const r = await handlerDettaglio(client)(richiestaDettaglio());
  assertEquals(r.status, 200);
  assertEquals(
    chiamate.some((c) => c.nome === 'rpc_cdf_registra_consultazione_integrazioni'),
    false,
  );
});

Deno.test('dettaglio pratica: se l’audit delle integrazioni fallisce risponde 500 senza restituire il materiale', async () => {
  const { client } = creaClientDettaglio({ integrazioni: [{ id: 'i-1' }], erroreAudit: true });
  const r = await handlerDettaglio(client)(richiestaDettaglio());
  const corpo = await r.json();
  assertEquals(r.status, 500);
  assertEquals(JSON.stringify(corpo).includes('i-1'), false);
});

Deno.test('dettaglio pratica: audit NEGATO risponde 404 senza restituire il materiale', async () => {
  const { client } = creaClientDettaglio({ integrazioni: [{ id: 'i-1' }], esitoAudit: 'NEGATO' });
  const r = await handlerDettaglio(client)(richiestaDettaglio());
  assertEquals(r.status, 404);
  assertEquals(JSON.stringify(await r.json()).includes('i-1'), false);
});
