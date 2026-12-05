import {
  CodiceErroreInvio,
  DIMENSIONE_MAX_ALLEGATO_BYTES,
  MIME_ALLEGATI_AMMESSI,
  TipologiaSegnalazione,
  err,
  ok,
  type AllegatoDiarioLocale,
  type DatiComposizioneSegnalazione,
  type ErroreInvio,
  type EventoDiarioLocale,
  type MimeAllegatoAmmesso,
  type Result,
  type UUID,
} from '../types/segnalazione';

const TIPOLOGIE_VALIDE: ReadonlySet<string> = new Set(
  Object.values(TipologiaSegnalazione),
);

const MIME_AMMESSI_SET: ReadonlySet<string> = new Set(MIME_ALLEGATI_AMMESSI);

export interface DatiComposizioneValidati {
  readonly tipologia: TipologiaSegnalazione;
  readonly descrizioneNormalizzata: string;
}

/**
 * Verifica che sia stata selezionata una tipologia valida (TF_INV_11).
 */
export function validaTipologia(
  tipologia: TipologiaSegnalazione | null | undefined,
): Result<TipologiaSegnalazione, ErroreInvio> {
  if (!tipologia || !TIPOLOGIE_VALIDE.has(tipologia)) {
    return err({
      codice: CodiceErroreInvio.TIPOLOGIA_MANCANTE,
      messaggio:
        'Seleziona una tipologia di molestia o violenza prima di proseguire.',
    });
  }

  return ok(tipologia);
}

/**
 * Verifica che la descrizione dei fatti non sia vuota né composta da soli spazi (TF_INV_12).
 */
export function validaDescrizione(
  descrizione: string,
): Result<string, ErroreInvio> {
  if (typeof descrizione !== 'string' || descrizione.trim().length === 0) {
    return err({
      codice: CodiceErroreInvio.DESCRIZIONE_VUOTA,
      messaggio:
        'Inserisci una descrizione dei fatti prima di inviare la segnalazione.',
    });
  }

  return ok(descrizione.trim());
}

/**
 * Controlla formato MIME e dimensione massima (50 MB) di un singolo allegato (RNF_U_02, SC_U_07).
 */
export function validaSingoloAllegato(
  allegato: AllegatoDiarioLocale,
  eventoId?: UUID,
): Result<AllegatoDiarioLocale, ErroreInvio> {
  const mimeValido = MIME_AMMESSI_SET.has(allegato.mimeType as MimeAllegatoAmmesso);
  const dimensioneValida =
    allegato.dimensioneBytes > 0 &&
    allegato.dimensioneBytes <= DIMENSIONE_MAX_ALLEGATO_BYTES;

  if (!mimeValido || !dimensioneValida) {
    const limiteMb = Math.floor(DIMENSIONE_MAX_ALLEGATO_BYTES / (1024 * 1024));
    const motivi: string[] = [];

    if (!mimeValido) {
      motivi.push(
        `formato "${allegato.mimeType || 'sconosciuto'}" non supportato (formati ammessi: ${MIME_ALLEGATI_AMMESSI.join(', ')})`,
      );
    }

    if (!dimensioneValida) {
      motivi.push(
        allegato.dimensioneBytes <= 0
          ? 'il file risulta vuoto (0 byte)'
          : `dimensione superiore al limite massimo di ${limiteMb} MB`,
      );
    }

    return err({
      codice: CodiceErroreInvio.ALLEGATO_NON_CONFORME,
      messaggio: `L'allegato "${allegato.nomeFile}" non è conforme: ${motivi.join('; ')}. I dati inseriti nel modulo sono stati mantenuti.`,
      dettagli: {
        eventoId,
        nomeFile: allegato.nomeFile,
        formatiAmmessi: MIME_ALLEGATI_AMMESSI,
        dimensioneMaxBytes: DIMENSIONE_MAX_ALLEGATO_BYTES,
      },
    });
  }

  return ok(allegato);
}

/**
 * Valida tutti gli allegati associati agli eventi selezionati dal diario.
 */
export function validaAllegatiEventi(
  eventi: readonly EventoDiarioLocale[],
): Result<void, ErroreInvio> {
  for (const evento of eventi) {
    for (const allegato of evento.allegati) {
      const esito = validaSingoloAllegato(allegato, evento.id);
      if (!esito.ok) {
        return esito;
      }
    }
  }

  return ok(undefined);
}

/**
 * Esegue la validazione completa dei campi compilati e degli allegati degli eventi.
 */
export function validaComposizioneSegnalazione(
  dati: DatiComposizioneSegnalazione,
  eventiRecuperati: readonly EventoDiarioLocale[],
): Result<DatiComposizioneValidati, ErroreInvio> {
  const esitoTipologia = validaTipologia(dati.tipologia);
  if (!esitoTipologia.ok) {
    return esitoTipologia;
  }

  const esitoDescrizione = validaDescrizione(dati.descrizione);
  if (!esitoDescrizione.ok) {
    return esitoDescrizione;
  }

  const esitoAllegati = validaAllegatiEventi(eventiRecuperati);
  if (!esitoAllegati.ok) {
    return esitoAllegati;
  }

  return ok({
    tipologia: esitoTipologia.value,
    descrizioneNormalizzata: esitoDescrizione.value,
  });
}