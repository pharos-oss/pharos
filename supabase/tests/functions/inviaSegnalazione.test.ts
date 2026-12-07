import {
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

Deno.test('validaRichiestaInvio accetta un payload E2EE conforme', () => {
  const esito = validaRichiestaInvio(bodyValido())
  assertEquals(esito.valido, true)
})

Deno.test('validaRichiestaInvio rifiuta campi sensibili in chiaro', () => {
  const esito = validaRichiestaInvio({ ...bodyValido(), descrizione: 'testo in chiaro proibito' })
  assertEquals(esito.valido, false)
})

Deno.test('validaRichiestaInvio rifiuta IV di lunghezza errata', () => {
  const invalido = bodyValido()
  invalido.payloadCifrato.iv = 'corto'
  const esito = validaRichiestaInvio(invalido)
  assertEquals(esito.valido, false)
})

const CASI_ERRORE_HANDLER: ReadonlyArray<{
  nome: string
  statusAtteso: number
  token?: string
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
      dipendenze: caso.dipendenze,
    })
    assertEquals(res.status, caso.statusAtteso)
  })
}

Deno.test('handler crea segnalazione + pratica e restituisce 201 con codicePratica', async () => {
  const res = await invocaHandler({ token: 'valid-jwt' })
  assertEquals(res.status, 201)
  const json = await res.json()
  assertEquals(json.codicePratica, 'PH-2026-ABCDEF')
  assertEquals(json.stato, 'INVIATA')
})