import {
  validaRichiesta,
  verificaTransitoCifrato,
} from '../_shared/authGuard.ts';
import { handleCorsPreflight } from '../_shared/cors.ts';
import { handleEdgeError, HttpError, jsonResponse } from '../_shared/errors.ts';
import { registraLogTecnico } from '../_shared/logTecnico.ts';
import { inviaNotificaCieca } from '../_shared/notificaInviaCieca.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

const TIPOLOGIE_VALIDE = new Set<string>([
  'MOLESTIA_SESSUALE',
  'MOLESTIA_MORALE',
  'MOBBING',
  'STRAINING',
  'DISCRIMINAZIONE',
  'STALKING',
  'VIOLENZA_GENERE',
  'ABUSO',
  'ALTRO',
]);

const COMPONENTI_VALIDE = new Set<string>([
  'STUDENTE',
  'DOCENTE',
  'PERSONALE_TA',
  'DOTTORANDO_ASSEGNISTA',
  'ALTRO',
]);

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
      ruoliAmmessi: ['UTENTE'],
      rateLimitKey: 'segnalazione-invia',
      maxRichiesteMinuto: 10,
    });
    accountId = ctx.accountId;

    const body = (await req.json()) as Record<string, unknown>;

    const tipologia = String(body.tipologia ?? '');
    if (!TIPOLOGIE_VALIDE.has(tipologia)) {
      throw new HttpError(
        400,
        'TIPOLOGIA_MANCANTE',
        'Seleziona una tipologia di segnalazione valida.',
      );
    }

    const componenteAccademica = String(body.componenteAccademica ?? 'STUDENTE');
    if (!COMPONENTI_VALIDE.has(componenteAccademica)) {
      throw new HttpError(
        400,
        'COMPONENTE_NON_VALIDA',
        'Componente accademica non valida.',
      );
    }

    const keyVersionId = String(body.keyVersionId ?? '').trim();
    if (!keyVersionId) {
      throw new HttpError(
        400,
        'KEY_VERSION_MANCANTE',
        'Identificativo della chiave pubblica del Consigliere di Fiducia mancante.',
      );
    }

    const descrizioneCifrata = body.descrizioneCifrata as
      | Record<string, unknown>
      | undefined;

    verificaTransitoCifrato(
      {
        ciphertextB64: descrizioneCifrata?.ciphertextB64,
        ivB64: descrizioneCifrata?.ivB64,
        wrappedDekCdfB64: body.dekCifrataCdfB64,
        wrappedDekUtenteB64: body.dekCifrataUtenteB64,
      },
      {
        richiediWrappedDekCdf: true,
        richiediWrappedDekUtente: true,
      },
    );

    const eventiIdsRaw = Array.isArray(body.eventiIds) ? body.eventiIds : [];
    const eventiIds: string[] = [];
    for (const evId of eventiIdsRaw) {
      if (typeof evId !== 'string' || !UUID_V4_REGEX.test(evId)) {
        throw new HttpError(
          400,
          'EVENTO_ID_NON_VALIDO',
          'Uno o più identificativi degli eventi del diario non sono validi.',
        );
      }
      eventiIds.push(evId);
    }

    const allegatiRaw = Array.isArray(body.allegati) ? body.allegati : [];
    for (const all of allegatiRaw) {
      const a = all as Record<string, unknown>;
      if (
        typeof a.storageObjectId !== 'string' ||
        !UUID_V4_REGEX.test(a.storageObjectId)
      ) {
        throw new HttpError(
          400,
          'ALLEGATO_STORAGE_ID_NON_VALIDO',
          'Identificativo oggetto Storage non valido.',
        );
      }
      const metaCifrati = a.metadatiCifrati as
        | Record<string, unknown>
        | undefined;
      verificaTransitoCifrato({
        ciphertextB64: metaCifrati?.ciphertextB64,
        ivB64: metaCifrati?.ivB64,
      });
    }

    const bozzaId =
      typeof body.bozzaId === 'string' && UUID_V4_REGEX.test(body.bozzaId)
        ? body.bozzaId
        : null;

    const annoMese = new Date().toISOString().slice(0, 7);
    const supabaseAdmin = getSupabaseAdmin();

    const { data, error } = await supabaseAdmin.rpc('rpc_invia_segnalazione', {
      p_account_id: ctx.accountId,
      p_tipologia: tipologia,
      p_componente_accademica: componenteAccademica,
      p_anno_mese: annoMese,
      p_payload_cifrato: String(descrizioneCifrata?.ciphertextB64),
      p_iv: String(descrizioneCifrata?.ivB64),
      p_dek_cifrata_cdf: String(body.dekCifrataCdfB64),
      p_dek_cifrata_utente: String(body.dekCifrataUtenteB64),
      p_key_version_id: keyVersionId,
      p_eventi_ids: eventiIds,
      p_allegati: allegatiRaw,
      p_bozza_id: bozzaId,
    });

    if (error) throw error;

    const riga = Array.isArray(data) ? data[0] : data;
    if (!riga) {
      throw new HttpError(
        500,
        'ERRORE_PERSISTENZA',
        'Risposta vuota dalla transazione di invio segnalazione.',
      );
    }

    // Notifica cieca ai Consiglieri di Fiducia attivi (senza dettagli sensibili)
    const { data: cdfAttivi } = await supabaseAdmin
      .from('cdf')
      .select('account_id')
      .eq('attivo', true);

    if (Array.isArray(cdfAttivi)) {
      for (const cdf of cdfAttivi) {
        await inviaNotificaCieca({
          destinatarioAccountId: cdf.account_id,
          tipo: 'NUOVA_SEGNALAZIONE',
        });
      }
    }

    await registraLogTecnico({
      endpoint: 'segnalazione-invia',
      esitoHttp: 201,
      latenzaMs: performance.now() - inizio,
      accountId,
    });

    return jsonResponse(
      {
        segnalazioneId: riga.segnalazione_id,
        praticaId: riga.pratica_id,
        codicePratica: riga.codice_pratica,
        stato: riga.stato,
        dataInvio: riga.data_invio,
      },
      201,
    );
  } catch (err) {
    const res = handleEdgeError(err);
    await registraLogTecnico({
      endpoint: 'segnalazione-invia',
      esitoHttp: res.status,
      latenzaMs: performance.now() - inizio,
      accountId,
      codiceErrore: err instanceof HttpError ? err.code : 'ERRORE_INVIO',
    });
    return res;
  }
});