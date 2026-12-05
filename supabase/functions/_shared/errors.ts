import { SECURITY_HEADERS } from './cors.ts';

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

export function handleEdgeError(err: unknown): Response {
  if (err instanceof HttpError) {
    return jsonResponse(
      {
        error: {
          code: err.code,
          message: err.message,
        },
      },
      err.status,
    );
  }

  if (typeof err === 'object' && err !== null && 'message' in err) {
    const rawMsg = String((err as { message: unknown }).message ?? '');

    if (rawMsg.includes('EVENTO_GIA_ASSOCIATO')) {
      return jsonResponse(
        {
          error: {
            code: 'EVENTO_GIA_ASSOCIATO',
            message:
              'Uno o più eventi selezionati risultano già collegati a una segnalazione precedente.',
          },
        },
        409,
      );
    }

    if (rawMsg.includes('RNF_A_02')) {
      return jsonResponse(
        {
          error: {
            code: 'PRATICA_IN_SOLA_LETTURA',
            message:
              'La pratica è conclusa (CHIUSA o ARCHIVIATA) e non ammette ulteriori modifiche.',
          },
        },
        403,
      );
    }

    if (rawMsg.includes('STD_01')) {
      return jsonResponse(
        {
          error: {
            code: 'TRANSIZIONE_STATO_NON_VALIDA',
            message:
              'L’operazione richiesta non è consentita nello stato corrente della pratica.',
          },
        },
        409,
      );
    }

    if (
      rawMsg.includes('non autorizzato') ||
      rawMsg.includes('Accesso riservato') ||
      rawMsg.includes('Consultazione riservata')
    ) {
      return jsonResponse(
        {
          error: {
            code: 'FORBIDDEN',
            message: 'Permessi insufficienti per eseguire l’operazione.',
          },
        },
        403,
      );
    }

    if (rawMsg.includes('inesistente')) {
      return jsonResponse(
        {
          error: {
            code: 'NOT_FOUND',
            message: 'Risorsa non trovata.',
          },
        },
        404,
      );
    }
  }

  return jsonResponse(
    {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Errore interno durante l’elaborazione della richiesta.',
      },
    },
    500,
  );
}