// `deno test supabase/tests/functions/`
// Validazione della richiesta HTTP di `notifica-invia-cieca` (#94, RF_GU_07).
// L'autenticazione con chiave secret è di `withSupabase` (@supabase/server) e non è provata qui.
import { assert, assertEquals } from 'jsr:@std/assert'
import type { Transizione } from '../../functions/_shared/notifiche.ts'
import { leggiTransizione } from '../../functions/notifica-invia-cieca/richiesta.ts'

const valida: Transizione = {
  idTransizione: 't1', idPratica: 'p1', idUtente: 'u1', idCdf: 'c1', da: 'INVIATA', a: 'PRESA_IN_CARICO',
}
const post = (corpo: unknown) =>
  new Request('http://localhost/notifica-invia-cieca', {
    method: 'POST',
    body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
  })

async function errore(r: Request) {
  const esito = await leggiTransizione(r)
  assert(esito instanceof Response, 'attesa una risposta d’errore')
  return esito
}

Deno.test('metodo diverso da POST: 405 con Allow', async () => {
  const r = await errore(new Request('http://localhost/notifica-invia-cieca', { method: 'GET' }))
  assertEquals(r.status, 405)
  assertEquals(r.headers.get('Allow'), 'POST')
})

Deno.test('JSON malformato: 400', async () => {
  assertEquals((await errore(post('{non json'))).status, 400)
})

Deno.test('corpo che non è un oggetto: 400', async () => {
  assertEquals((await errore(post('null'))).status, 400)
  assertEquals((await errore(post('[1]'))).status, 400)
})

Deno.test('campo obbligatorio mancante o vuoto: 400 con il nome del campo', async () => {
  for (const campo of ['idTransizione', 'idPratica', 'idUtente', 'idCdf', 'a']) {
    const { [campo]: _tolto, ...senza } = valida as unknown as Record<string, string>
    const r = await errore(post(senza))
    assertEquals(r.status, 400, campo)
    assert(((await r.json()).errore as string).includes(campo), campo)
  }
  assertEquals((await errore(post({ ...valida, idPratica: '  ' }))).status, 400)
})

Deno.test('stato o motivo sconosciuto: 400', async () => {
  assertEquals((await errore(post({ ...valida, a: 'INVENTATO' }))).status, 400)
  assertEquals((await errore(post({ ...valida, da: 'INVENTATO' }))).status, 400)
  assertEquals((await errore(post({ ...valida, a: 'ARCHIVIATA', motivo: 'ALTRO' }))).status, 400)
})

Deno.test('transizione valida: restituita senza campi extra', async () => {
  const t = await leggiTransizione(post({ ...valida, extra: 'ignorato' }))
  assertEquals(t, valida)
})

Deno.test('creazione della segnalazione (da: null) e archiviazione con motivo sono validi', async () => {
  assertEquals(await leggiTransizione(post({ ...valida, da: null, a: 'INVIATA' })), { ...valida, da: null, a: 'INVIATA' })
  const arch = await leggiTransizione(post({ ...valida, a: 'ARCHIVIATA', motivo: 'RINUNCIA' }))
  assertEquals(arch, { ...valida, a: 'ARCHIVIATA', motivo: 'RINUNCIA' })
})
