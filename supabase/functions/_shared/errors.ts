import { corsHeaders } from './cors.ts';

export function rispostaErroreJson(
  status: number,
  codice: string,
  messaggio: string,
): Response {
  return new Response(
    JSON.stringify({ codice, messaggio }),
    {
      status,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
      },
    },
  );
}

export function rispostaOkJson(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}
