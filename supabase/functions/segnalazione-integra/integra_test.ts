import { assert, assertEquals } from '@std/assert';
import {
  creaHandlerIntegrazione,
  validaRichiestaIntegrazione,
  type DipendenzeIntegrazione,
  type RichiestaIntegrazione,
  type RisultatoRpcIntegrazione,
} from './integra.ts';

const ID_UTENTE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ID_PRATICA = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ID_EVENTO = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function corpoValido() {
  return {
    idPratica: ID_PRATICA,
    payloadCifrato: {
      payload_cifrato: 'Y2lwaGVydGV4dA==',
      iv: 'AAAAAAAAAAAAAAAA',
      versione_algoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
      dek_cifrata_cdf: 'ZGVr',
      dek_cifrata_utente: null,
      iv_dek_utente: null,
      key_version_id: 'cdf-key-v1',
    },
    eventiDiarioIds: [ID_EVENTO],
    allegatiRiferimenti: [],
  };
}

function creaDipendenze(overrides: Partial<DipendenzeIntegrazione> = {}): DipendenzeIntegrazione {
  const risultato: RisultatoRpcIntegrazione = {
    esito: 'SUCCESSO',
    id_pratica: ID_PRATICA,
    owner_id: ID_UTENTE,
    cdf_id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    stato_corrente: 'IN_LAVORAZIONE',
    data_transizione: '2026-12-09T10:00:00Z',
    id_transizione: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  };
  return {
    autenticaUtente: async () => ({ ok: true, userId: ID_UTENTE }),
    eseguiRpc: async () => ({ data: risultato, error: null }),
    inviaNotificaCieca: async () => true,
    fallbackNotificaDb: async () => true,
    registraLog: async () => {},
    ...overrides,
  };
}

Deno.test('valida payload E2EE e rifiuta nomi file non cifrati', () => {
  const valido = validaRichiestaIntegrazione(corpoValido(), ID_UTENTE);
  assert(valido.valido);

  const conNomeInChiaro = {
    ...corpoValido(),
    allegatiRiferimenti: [{
      id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
      bucket: 'allegati-segnalazioni',
      storagePath: `${ID_UTENTE}/ffffffff-ffff-4fff-8fff-ffffffffffff.enc`,
      iv: 'AAAAAAAAAAAAAAAA',
      versioneAlgoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
      dekCifrataCdf: 'ZGVr',
      dekCifrataUtente: null,
      ivDekUtente: null,
      keyVersionId: 'cdf-key-v1',
      dimensioneBytes: 120,
      nomeFile: 'documento-riservato.pdf',
    }],
  };
  assert(!validaRichiestaIntegrazione(conNomeInChiaro, ID_UTENTE).valido);
});

Deno.test('l’handler invoca la RPC e restituisce il nuovo stato senza contenuto sensibile', async () => {
  const richiesteRpc: RichiestaIntegrazione[] = [];
  const handler = creaHandlerIntegrazione(creaDipendenze({
    eseguiRpc: async (_utenteId, richiesta) => {
      richiesteRpc.push(richiesta);
      return creaDipendenze().eseguiRpc(_utenteId, richiesta);
    },
  }));
  const response = await handler(new Request('https://pharos.test/segnalazione-integra', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpoValido()),
  }));
  const body = await response.json();

  assertEquals(response.status, 200);
  assertEquals(body.statoCorrente, 'IN_LAVORAZIONE');
  assertEquals(body.notificaCdfInviata, true);
  assertEquals(richiesteRpc[0]?.eventiDiarioIds, [ID_EVENTO]);
  assert(!JSON.stringify(body).includes('descrizione'));
});

Deno.test('un conflitto di stato è restituito come HTTP 409', async () => {
  const handler = creaHandlerIntegrazione(creaDipendenze({
    eseguiRpc: async () => ({ data: null, error: { code: 'PT409' } }),
  }));
  const response = await handler(new Request('https://pharos.test/segnalazione-integra', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpoValido()),
  }));
  assertEquals(response.status, 409);
});
