import type { EsitoAuthCdf } from '../_shared/authGuard.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';

const VERSIONE_ALGORITMO = 'E2EE-AES256GCM-RSAOAEP-SHA256-v1';
const BUCKET_ALLEGATI = 'allegati-segnalazioni';
const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STORAGE_PATH_REGEX =
  /^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.enc$/i;
// Gli eventi del diario selezionati viaggiano solo dentro il payload cifrato: il server
// non deve sapere quali eventi l'utente ha scelto di condividere.
const CAMPI_BODY_AMMESSI = new Set(['idPratica', 'payloadCifrato', 'allegatiRiferimenti']);

export interface PayloadCifratoIntegrazione {
  payload_cifrato: string;
  iv: string;
  versione_algoritmo: string;
  dek_cifrata_cdf: string;
  dek_cifrata_utente: string | null;
  iv_dek_utente: string | null;
  key_version_id: string;
}

export interface RiferimentoAllegatoIntegrazione {
  id: string;
  bucket: string;
  storagePath: string;
  iv: string;
  versioneAlgoritmo: string;
  dekCifrataCdf: string;
  dekCifrataUtente: string | null;
  ivDekUtente: string | null;
  keyVersionId: string;
  dimensioneBytes: number;
}

export interface RichiestaIntegrazione {
  idPratica: string;
  payloadCifrato: PayloadCifratoIntegrazione;
  allegatiRiferimenti: RiferimentoAllegatoIntegrazione[];
}

export interface RisultatoRpcConflitto {
  esito: 'CONFLITTO';
  id_pratica: string;
  stato_corrente: string;
  audit_id: number;
}

export interface RisultatoRpcIntegrazione {
  esito: 'SUCCESSO';
  id_pratica: string;
  owner_id: string;
  cdf_id: string;
  stato_corrente: 'IN_LAVORAZIONE';
  data_transizione: string;
  id_transizione: string;
  audit_id: number;
}

export interface PayloadNotificaIntegrazione {
  idTransizione: string;
  idPratica: string;
  idUtente: string;
  idCdf: string;
  da: 'IN_ATTESA_INTEGRAZIONI';
  a: 'IN_LAVORAZIONE';
}

export interface DipendenzeIntegrazione {
  autenticaUtente: (req: Request) => Promise<EsitoAuthCdf>;
  eseguiRpc: (
    utenteId: string,
    richiesta: RichiestaIntegrazione,
  ) => Promise<{
    data: RisultatoRpcIntegrazione | RisultatoRpcConflitto | null;
    error: { code?: string } | null;
  }>;
  inviaNotificaCieca: (payload: PayloadNotificaIntegrazione) => Promise<boolean>;
  fallbackNotificaDb: (payload: {
    idCdf: string;
    idPratica: string;
    idTransizione: string;
  }) => Promise<boolean>;
  registraLog: (status: number) => Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringaNonVuota(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isIvValido(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9+/]{16}$/.test(value);
}

function validaPayload(value: unknown): value is PayloadCifratoIntegrazione {
  if (!isRecord(value)) return false;
  return (
    isStringaNonVuota(value.payload_cifrato) &&
    isIvValido(value.iv) &&
    value.versione_algoritmo === VERSIONE_ALGORITMO &&
    isStringaNonVuota(value.dek_cifrata_cdf) &&
    value.dek_cifrata_utente === null &&
    value.iv_dek_utente === null &&
    isStringaNonVuota(value.key_version_id) &&
    Object.keys(value).every((key) =>
      [
        'payload_cifrato',
        'iv',
        'versione_algoritmo',
        'dek_cifrata_cdf',
        'dek_cifrata_utente',
        'iv_dek_utente',
        'key_version_id',
      ].includes(key),
    )
  );
}

function validaAllegato(
  value: unknown,
  utenteId: string,
): value is RiferimentoAllegatoIntegrazione {
  if (!isRecord(value)) return false;
  const path = typeof value.storagePath === 'string' ? STORAGE_PATH_REGEX.exec(value.storagePath) : null;
  return (
    isStringaNonVuota(value.id) &&
    UUID_V4_REGEX.test(value.id) &&
    value.bucket === BUCKET_ALLEGATI &&
    path !== null &&
    path[1].toLowerCase() === utenteId.toLowerCase() &&
    path[2].toLowerCase() === value.id.toLowerCase() &&
    isIvValido(value.iv) &&
    value.versioneAlgoritmo === VERSIONE_ALGORITMO &&
    isStringaNonVuota(value.dekCifrataCdf) &&
    value.dekCifrataUtente === null &&
    value.ivDekUtente === null &&
    isStringaNonVuota(value.keyVersionId) &&
    Number.isInteger(value.dimensioneBytes) &&
    Number(value.dimensioneBytes) > 0 &&
    Number(value.dimensioneBytes) <= 52_428_800 &&
    !('nomeFile' in value) &&
    !('mimeType' in value)
  );
}

export function validaRichiestaIntegrazione(
  body: unknown,
  utenteId: string,
): { valido: true; richiesta: RichiestaIntegrazione } | { valido: false; errore: string } {
  if (!isRecord(body) || Object.keys(body).some((key) => !CAMPI_BODY_AMMESSI.has(key))) {
    return { valido: false, errore: 'Corpo JSON della richiesta non valido.' };
  }
  if (typeof body.idPratica !== 'string' || !UUID_V4_REGEX.test(body.idPratica)) {
    return { valido: false, errore: 'Identificativo pratica non valido.' };
  }
  if (!validaPayload(body.payloadCifrato)) {
    return { valido: false, errore: 'Payload integrazione cifrato non valido.' };
  }
  if (!Array.isArray(body.allegatiRiferimenti) ||
      body.allegatiRiferimenti.some((ref) => !validaAllegato(ref, utenteId))) {
    return { valido: false, errore: 'Riferimenti agli allegati cifrati non validi.' };
  }

  return {
    valido: true,
    richiesta: {
      idPratica: body.idPratica,
      payloadCifrato: body.payloadCifrato,
      allegatiRiferimenti: body.allegatiRiferimenti,
    },
  };
}

async function notificaCdf(
  risultato: RisultatoRpcIntegrazione,
  dipendenze: Pick<DipendenzeIntegrazione, 'inviaNotificaCieca' | 'fallbackNotificaDb'>,
): Promise<boolean> {
  const payload: PayloadNotificaIntegrazione = {
    idTransizione: risultato.id_transizione,
    idPratica: risultato.id_pratica,
    idUtente: risultato.owner_id,
    idCdf: risultato.cdf_id,
    da: 'IN_ATTESA_INTEGRAZIONI',
    a: 'IN_LAVORAZIONE',
  };
  try {
    if (await dipendenze.inviaNotificaCieca(payload)) return true;
  } catch {
    // Il fallback in-app è indipendente dalla transazione già completata.
  }

  try {
    return await dipendenze.fallbackNotificaDb({
      idCdf: risultato.cdf_id,
      idPratica: risultato.id_pratica,
      idTransizione: risultato.id_transizione,
    });
  } catch {
    return false;
  }
}

export function creaHandlerIntegrazione(
  dipendenze: DipendenzeIntegrazione,
): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') {
      await dipendenze.registraLog(405);
      return rispostaErroreJson(405, 'METODO_NON_CONSENTITO', 'Metodo HTTP non consentito.');
    }

    const auth = await dipendenze.autenticaUtente(req);
    if (!auth.ok) {
      await dipendenze.registraLog(auth.status);
      return rispostaErroreJson(auth.status, auth.codice, auth.messaggio);
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      await dipendenze.registraLog(400);
      return rispostaErroreJson(400, 'JSON_NON_VALIDO', 'Corpo JSON della richiesta non valido.');
    }

    const validazione = validaRichiestaIntegrazione(rawBody, auth.userId);
    if (!validazione.valido) {
      await dipendenze.registraLog(400);
      return rispostaErroreJson(400, 'RICHIESTA_NON_VALIDA', validazione.errore);
    }

    const { data, error } = await dipendenze.eseguiRpc(auth.userId, validazione.richiesta);
    if (!error && data?.esito === 'CONFLITTO') {
      await dipendenze.registraLog(409);
      return rispostaErroreJson(
        409,
        'PRATICA_NON_IN_ATTESA',
        'La pratica non è più in attesa di integrazioni.',
      );
    }
    if (error || !data || data.esito !== 'SUCCESSO') {
      const nonTrovata = error?.code === 'P0002';
      const nonValida = error?.code === '22023';
      const status = nonTrovata ? 404 : nonValida ? 400 : 500;
      await dipendenze.registraLog(status);
      return rispostaErroreJson(
        status,
        nonTrovata ? 'PRATICA_NON_TROVATA' : nonValida ? 'RICHIESTA_NON_VALIDA' : 'ERRORE_PERSISTENZA',
        nonTrovata
          ? 'Pratica non trovata o non accessibile.'
          : nonValida
            ? 'Integrazione o allegati non validi.'
            : 'Impossibile salvare le integrazioni.',
      );
    }

    const notificaCdfInviata = await notificaCdf(data, dipendenze);
    await dipendenze.registraLog(200);
    return rispostaOkJson({
      idPratica: data.id_pratica,
      statoCorrente: data.stato_corrente,
      dataInvio: data.data_transizione,
      notificaCdfInviata,
    });
  };
}
