import { validaRichiesta } from '../_shared/authGuard.ts';
import { handleCorsPreflight } from '../_shared/cors.ts';
import { handleEdgeError, HttpError, jsonResponse } from '../_shared/errors.ts';
import { registraLogTecnico } from '../_shared/logTecnico.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

const MAX_DIMENSIONE_BYTES = 52_428_800; // 50 MiB (RNF_U_02)

const MIME_AMMESSI = new Set<string>([
  'application/octet-stream',
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/ogg',
  'video/mp4',
  'video/webm',
]);

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const inizio = performance.now();
  let accountId: string | undefined;

  try {
    if (req.method !== 'POST') {
      throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Metodo HTTP non consentito.');
    }

    const ctx = await validaRichiesta(req, {
      ruoliAmmessi: ['UTENTE', 'CDF'],
      rateLimitKey: 'allegati-prepara-upload',
      maxRichiesteMinuto: 30,
    });
    accountId = ctx.accountId;

    const body = (await req.json()) as {
      mimeType?: unknown;
      dimensioneBytes?: unknown;
    };

    const mimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim() !== ''
        ? body.mimeType.trim().toLowerCase()
        : 'application/octet-stream';

    if (!MIME_AMMESSI.has(mimeType)) {
      throw new HttpError(
        400,
        'FORMATO_ALLEGATO_NON_AMMESSO',
        'Il formato del file allegato non rientra tra quelli consentiti (PDF, immagini, audio o video).',
      );
    }

    const dimensioneBytes = Number(body.dimensioneBytes);
    if (
      !Number.isFinite(dimensioneBytes) ||
      dimensioneBytes <= 0 ||
      dimensioneBytes > MAX_DIMENSIONE_BYTES
    ) {
      throw new HttpError(
        400,
        'DIMENSIONE_ALLEGATO_NON_VALIDA',
        'La dimensione del file supera il limite massimo consentito di 50 MB.',
      );
    }

    // Genera un identificativo UUIDv4 opaco privo di nomi file originali (RNF_A_01)
    const storageObjectId = crypto.randomUUID();
    const percorsoOggetto = `${ctx.accountId}/${storageObjectId}.enc`;

    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin.storage
      .from('allegati-cifrati')
      .createSignedUploadUrl(percorsoOggetto);

    if (error || !data) {
      throw new HttpError(
        500,
        'STORAGE_SIGN_ERROR',
        'Impossibile predisporre il caricamento sicuro dell’allegato.',
      );
    }

    await registraLogTecnico({
      endpoint: 'allegati-prepara-upload',
      esitoHttp: 200,
      latenzaMs: performance.now() - inizio,
      accountId,
    });

    return jsonResponse({
      storageObjectId,
      path: percorsoOggetto,
      signedUrl: data.signedUrl,
      token: data.token,
    });
  } catch (err) {
    const res = handleEdgeError(err);
    await registraLogTecnico({
      endpoint: 'allegati-prepara-upload',
      esitoHttp: res.status,
      latenzaMs: performance.now() - inizio,
      accountId,
      codiceErrore: err instanceof HttpError ? err.code : 'ERRORE_UPLOAD',
    });
    return res;
  }
});