import { assertEquals } from 'jsr:@std/assert';
import { rispostaErroreJson, rispostaOkJson } from '../../functions/_shared/errors.ts';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
