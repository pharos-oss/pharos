import {
  ErrorePermessoRpcError,
  creaHandlerInviaSegnalazione,
  validaRichiestaInvio,
  type DipendenzeHandlerInvio,
} from '../../functions/invia-segnalazione/index.ts'

function bodyValido() {
  return {
    idBozza: '44444444-4444-4444-8444-000000000001',
    payloadCifrato: {
      payload_cifrato: 'Y2lwaGVydGV4dF9lMmVl',
      iv: 'MTIzNDU2Nzg5MDEy',
      versione_algoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
      dek_cifrata_cdf: 'ZGVrX3dyYXBwZWRfY2Rm',
      dek_cifrata_utente: 'ZGVrX3dyYXBwZWRfdXRlbnRl',
      iv_dek_utente: 'MjM0NTY3ODkwMTIz',
      key_version_id: 'cdf-key-2026-v1',
    },
    metadatoStatistico: {
      tipologia: 'MOLESTIE_MORALI_MOBBING',
      componenteAccademica: 'STUDENTE',
      anno: 2026,
      mese: 12,
    },
    eventiDiarioIds: ['eeeeeeee-eeee-4eee-8eee-000000000001'],
    numeroAllegati: 2,
    allegatiRiferimenti: [
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
        bucket: 'allegati-segnalazioni',
        storagePath:
          '10000000-0000-4000-8000-000000000001/aaaaaaaa-aaaa-4aaa-8aaa-000000000001.enc',
        iv: 'MTIzNDU2Nzg5MDEy',
        versioneAlgoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
        dekCifrataCdf: 'ZGVrX2FsbGVnYXRvX2NkZg==',
        dekCifrataUtente: null,
        ivDekUtente: null,
        keyVersionId: 'cdf-key-2026-v1',
        dimensioneBytes: 2048,
      },
    ],
  }
}

function assertEquals(actual: unknown, expected: unknown, msg?: string): void {
  if (actual !== expected) {
    throw new Error(
      `${msg ?? 'Asserzione fallita'}: atteso ${String(expected)}, ottenuto ${String(actual)}`
    )
  }
}

function creaDipendenzeMock(
  override: Partial<DipendenzeHandlerInvio> = {}
): DipendenzeHandlerInvio {
  return {
    autenticaJwt: async () => ({ id: '10000000-0000-4000-8000-000000000001', ruolo: 'UTENTE' }),
    eseguiRpcInvio: async () => ({
      id_segnalazione: '11111111-1111-4111-8111-000000000001',
      id_pratica: '22222222-2222-4222-8222-000000000001',
      codice_pratica: 'PH-2026-ABCDEF',
      stato: 'INVIATA',
      data_invio: '2026-12-07T10:15:00.000Z',
    }),
    ...override,
  }
}

function invocaHandler(
  opzioni: {
    token?: string
    body?: unknown
    dipendenze?: Partial<DipendenzeHandlerInvio>
  } = {}
): Promise<Response> {
  const headers: Record<string, string> = {}
  if (opzioni.token) {
    headers.Authorization = `Bearer ${opzioni.token}`
    headers['Content-Type'] = 'application/json'
  }

  const handler = creaHandlerInviaSegnalazione(creaDipendenzeMock(opzioni.dipendenze))
  return handler(
    new Request('http://localhost/invia-segnalazione', {
      method: 'POST',
      headers,
      body: JSON.stringify(opzioni.body ?? bodyValido()),
    })
  )
}

Deno.test('TC-INT-API-201.01 — validaRichiestaInvio rifiuta campi sensibili in chiaro', () => {
  const esito = validaRichiestaInvio({ ...bodyValido(), descrizione: 'testo in chiaro proibito' })
  assertEquals(esito.valido, false)
})

Deno.test('TC-INT-API-201.02 — validaRichiestaInvio rifiuta eventiDiarioIds non-array o con UUID non validi', () => {
  const nonArray = validaRichiestaInvio({
    ...bodyValido(),
    eventiDiarioIds: 'eeeeeeee-eeee-4eee-8eee-000000000001',
  })
  assertEquals(nonArray.valido, false)

  const uuidErrato = validaRichiestaInvio({
    ...bodyValido(),
    eventiDiarioIds: ['non-un-uuid'],
  })
  assertEquals(uuidErrato.valido, false)
})

Deno.test('TC-INT-API-201.03 — validaRichiestaInvio rifiuta allegatiRiferimenti con nomeFile in chiaro o path non opaco', () => {
  const base = bodyValido()
  const conNomeInChiaro = validaRichiestaInvio({
    ...base,
    allegatiRiferimenti: [{ ...base.allegatiRiferimenti[0], nomeFile: 'segreto.pdf' }],
  })
  assertEquals(conNomeInChiaro.valido, false)

  const conPathNonOpaco = validaRichiestaInvio({
    ...base,
    allegatiRiferimenti: [{ ...base.allegatiRiferimenti[0], storagePath: 'utente/segreto.pdf' }],
  })
  assertEquals(conPathNonOpaco.valido, false)
})

const CASI_ERRORE_HANDLER: ReadonlyArray<{
  nome: string
  statusAtteso: number
  token?: string
  body?: unknown
  dipendenze?: Partial<DipendenzeHandlerInvio>
}> = [
  {
    nome: 'handler risponde 401 se manca il Bearer token',
    statusAtteso: 401,
  },
  {
    nome: 'handler risponde 403 se il chiamante ha ruolo CDF (non UTENTE)',
    statusAtteso: 403,
    token: 'fake-jwt',
    dipendenze: {
      autenticaJwt: async () => ({ id: '20000000-0000-4000-8000-000000000001', ruolo: 'CDF' }),
    },
  },
  {
    nome: 'handler risponde 400 se eventiDiarioIds o idBozza non sono UUID validi',
    statusAtteso: 400,
    token: 'valid-jwt',
    body: { ...bodyValido(), eventiDiarioIds: ['id-non-valido'] },
  },
  {
    nome: 'handler risponde 403 se la RPC rileva eventi non appartenenti al segnalante',
    statusAtteso: 403,
    token: 'valid-jwt',
    dipendenze: {
      eseguiRpcInvio: async () => {
        throw new ErrorePermessoRpcError('Operazione negata.', 403)
      },
    },
  },
  {
    nome: 'handler risponde 500 se la RPC atomica fallisce',
    statusAtteso: 500,
    token: 'valid-jwt',
    dipendenze: {
      eseguiRpcInvio: async () => {
        throw new Error('DB error')
      },
    },
  },
]

for (const caso of CASI_ERRORE_HANDLER) {
  Deno.test(caso.nome, async () => {
    const res = await invocaHandler({
      token: caso.token,
      body: caso.body,
      dipendenze: caso.dipendenze,
    })
    assertEquals(res.status, caso.statusAtteso)
  })
}

Deno.test('TC-INT-API-201.04 — handler crea segnalazione + pratica e restituisce 201 con codicePratica', async () => {
  const res = await invocaHandler({ token: 'valid-jwt' })
  assertEquals(res.status, 201)
  const json = await res.json()
  assertEquals(json.codicePratica, 'PH-2026-ABCDEF')
  assertEquals(json.stato, 'INVIATA')
})

Deno.test('TC-INT-API-201.05 — handler gestisce preflight OPTIONS, 405, JSON malformato e validazioni su idBozza/metadato', async () => {
  const handler = creaHandlerInviaSegnalazione(creaDipendenzeMock())
  assertEquals((await handler(new Request('http://localhost/invia-segnalazione', { method: 'OPTIONS' }))).status, 200)
  assertEquals((await handler(new Request('http://localhost/invia-segnalazione', { method: 'GET' }))).status, 405)

  const malformato = await handler(
    new Request('http://localhost/invia-segnalazione', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-jwt', 'Content-Type': 'application/json' },
      body: '{non-json',
    }),
  )
  assertEquals(malformato.status, 400)

  const base = bodyValido()
  assertEquals(validaRichiestaInvio('non-oggetto').valido, false)
  assertEquals(validaRichiestaInvio({ ...base, idBozza: 'non-uuid' }).valido, false)
  assertEquals(validaRichiestaInvio({ ...base, metadatoStatistico: { ...base.metadatoStatistico, mese: 13 } }).valido, false)
  assertEquals(validaRichiestaInvio({ ...base, numeroAllegati: -1 }).valido, false)
})