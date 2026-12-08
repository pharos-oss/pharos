import type { EsitoAuthCdf } from '../_shared/authGuard.ts';
import {
  creaHandlerPostCdf,
  inviaNotificaConFallback,
  mappaErroreRpcCdf,
  type ErroreRpcPostgres,
} from '../_shared/cdfPostEndpoint.ts';
import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';
import type { StatoPratica } from '../_shared/notifiche.ts';
import { risolviSecretKeySupabase, UUID_V4_REGEX } from '../pratica-prendi-in-carico/presaInCarico.ts';

export { risolviSecretKeySupabase, UUID_V4_REGEX, type ErroreRpcPostgres };

export const MESSAGGIO_NOTIFICA_CHIUSURA = 'La tua segnalazione è stata chiusa.';
export const VERSIONE_ALGORITMO_ATTESA = 'E2EE-AES256GCM-RSAOAEP-SHA256-v1';

export const ESITI_PRATICA_AMMESSI = [
  'RISOLTA_PROCEDURA_INFORMALE',
  'AVVIATA_PROCEDURA_FORMALE',
  'NON_PROCEDIBILE',
] as const;

export type EsitoPraticaCodice = (typeof ESITI_PRATICA_AMMESSI)[number];

export type CodiceConflittoChiusura =
  | 'PRATICA_SOLA_LETTURA'
  | 'PRATICA_NON_PRESA_IN_CARICO'
  | 'PRATICA_ASSEGNATA_ALTRO_CDF';

export interface RisultatoRpcChiusuraSuccesso {
  esito: 'SUCCESSO';
  id_pratica: string;
  codice_pratica: string;
  owner_id: string;
  stato_precedente: StatoPratica;
  stato_corrente: 'CHIUSA';
  sola_lettura: true;
  id_esito: string;
  esito_pratica: EsitoPraticaCodice;
  data_chiusura: string;
  id_transizione: string;
  audit_id: number;
}

export interface RisultatoRpcChiusuraConflitto {
  esito: 'CONFLITTO';
  codice_conflitto: CodiceConflittoChiusura;
  audit_id: number;
  id_pratica: string;
  codice_pratica: string;
  stato_corrente: string;
}

export type RisultatoRpcChiusura =
  | RisultatoRpcChiusuraSuccesso
  | RisultatoRpcChiusuraConflitto;

export interface RichiestaChiusuraValidata {
  idPratica: string;
  esito: EsitoPraticaCodice;
  notaConclusivaCifrata: string | null;
  iv: string | null;
  versioneAlgoritmo: string;
}

export interface PayloadNotificaChiusura {
  idTransizione: string;
  idPratica: string;
  idUtente: string;
  idCdf: string;
  da: StatoPratica;
  a: 'CHIUSA';
}

export interface RispostaChiusuraDto {
  idPratica: string;
  codicePratica: string;
  statoPrecedente: StatoPratica;
  statoCorrente: 'CHIUSA';
  solaLettura: true;
  idEsito: string;
  esitoPratica: EsitoPraticaCodice;
  dataChiusura: string;
  idTransizione: string;
  auditId: number;
  notificaInviata: boolean;
}

export interface ParametriFallbackNotificaChiusuraDb {
  idUtente: string;
  idPratica: string;
  idTransizione: string;
  chiaveDeduplica: string;
}

export interface DipendenzeChiusuraPratica {
  autenticaCdf: (req: Request) => Promise<EsitoAuthCdf>;
  eseguiRpcChiusura: (
    cdfId: string,
    richiesta: RichiestaChiusuraValidata,
  ) => Promise<{ data: RisultatoRpcChiusura | null; error: ErroreRpcPostgres | null }>;
  inviaNotificaCieca: (payload: PayloadNotificaChiusura) => Promise<boolean>;
  fallbackNotificaDb: (parametri: ParametriFallbackNotificaChiusuraDb) => Promise<boolean>;
  registraLog: (status: number) => Promise<void>;
}

function isEsitoPraticaValido(valore: unknown): valore is EsitoPraticaCodice {
  return (
    typeof valore === 'string' &&
    (ESITI_PRATICA_AMMESSI as readonly string[]).includes(valore)
  );
}

export function validaRichiestaChiusura(
  body: unknown,
):
  | { valido: true; dati: RichiestaChiusuraValidata }
  | { valido: false; codice: string; errore: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return {
      valido: false,
      codice: 'PAYLOAD_NON_VALIDO',
      errore: 'Corpo JSON della richiesta non valido.',
    };
  }

  const record = body as Record<string, unknown>;
  if (typeof record.idPratica !== 'string' || !UUID_V4_REGEX.test(record.idPratica.trim())) {
    return {
      valido: false,
      codice: 'ID_PRATICA_NON_VALIDO',
      errore: 'Identificativo pratica non valido (atteso UUID v4).',
    };
  }

  const esitoGrezzo = typeof record.esito === 'string' ? record.esito.trim() : '';
  if (!esitoGrezzo) {
    return {
      valido: false,
      codice: 'ESITO_NON_SELEZIONATO',
      errore: 'Selezionare un esito finale prima di chiudere la pratica.',
    };
  }

  if (!isEsitoPraticaValido(esitoGrezzo)) {
    return {
      valido: false,
      codice: 'ESITO_NON_VALIDO',
      errore: 'Esito pratica non riconosciuto.',
    };
  }

  const notaGrezza =
    typeof record.notaConclusivaCifrata === 'string'
      ? record.notaConclusivaCifrata.trim()
      : null;
  const ivGrezzo = typeof record.iv === 'string' ? record.iv.trim() : null;
  const nota = notaGrezza && notaGrezza.length > 0 ? notaGrezza : null;
  const iv = ivGrezzo && ivGrezzo.length > 0 ? ivGrezzo : null;

  if (esitoGrezzo === 'NON_PROCEDIBILE' && (!nota || !iv)) {
    return {
      valido: false,
      codice: 'NOTA_OBBLIGATORIA_NON_PROCEDIBILE',
      errore: 'Per l’esito "Non procedibile" è obbligatorio inserire una nota conclusiva motivata.',
    };
  }

  if ((nota === null) !== (iv === null) || (iv !== null && iv.length !== 16)) {
    return {
      valido: false,
      codice: 'PAYLOAD_NOTA_NON_VALIDO',
      errore: 'La nota conclusiva cifrata deve includere payload e IV valido a 96 bit.',
    };
  }

  const versioneAlgoritmo =
    typeof record.versioneAlgoritmo === 'string' && record.versioneAlgoritmo.trim().length > 0
      ? record.versioneAlgoritmo.trim()
      : VERSIONE_ALGORITMO_ATTESA;

  if (versioneAlgoritmo !== VERSIONE_ALGORITMO_ATTESA) {
    return {
      valido: false,
      codice: 'PAYLOAD_NOTA_NON_VALIDO',
      errore: 'Versione dell’algoritmo di cifratura non supportata.',
    };
  }

  return {
    valido: true,
    dati: {
      idPratica: record.idPratica.trim(),
      esito: esitoGrezzo,
      notaConclusivaCifrata: nota,
      iv,
      versioneAlgoritmo,
    },
  };
}

function mappaConflitto(codice: CodiceConflittoChiusura): { status: number; messaggio: string } {
  if (codice === 'PRATICA_SOLA_LETTURA') {
    return {
      status: 409,
      messaggio: 'Operazione non consentita: la pratica è già chiusa o archiviata (sola lettura).',
    };
  }
  if (codice === 'PRATICA_NON_PRESA_IN_CARICO') {
    return {
      status: 409,
      messaggio: 'Operazione non consentita: la pratica deve essere presa in carico prima della chiusura.',
    };
  }
  return {
    status: 403,
    messaggio: 'Operazione non consentita: la pratica è assegnata a un altro Consigliere di Fiducia.',
  };
}

/**
 * Handler puro e testabile dell'Edge Function `pratica-chiudi`
 * (RF_GCDF_06 / UC_CDF_02 / SC_CDF_03 / STD_01 / ADR-002 §4.5).
 */
export function creaHandlerChiusuraPratica(
  dipendenze: DipendenzeChiusuraPratica,
): (req: Request) => Promise<Response> {
  return creaHandlerPostCdf({
    autenticaCdf: dipendenze.autenticaCdf,
    registraLog: dipendenze.registraLog,
    async gestisci(cdfId, rawBody) {
      const validazione = validaRichiestaChiusura(rawBody);
      if (!validazione.valido) {
        await dipendenze.registraLog(400);
        return rispostaErroreJson(400, validazione.codice, validazione.errore);
      }

      const { data, error } = await dipendenze.eseguiRpcChiusura(cdfId, validazione.dati);

      if (error || !data) {
        const mappato = mappaErroreRpcCdf(
          error ?? {},
          'Impossibile completare la chiusura auditata della pratica.',
          'Parametri di chiusura non validi.',
        );
        await dipendenze.registraLog(mappato.status);
        return rispostaErroreJson(mappato.status, mappato.codice, mappato.messaggio);
      }

      if (data.esito === 'CONFLITTO') {
        const conflitto = mappaConflitto(data.codice_conflitto);
        await dipendenze.registraLog(conflitto.status);
        return rispostaErroreJson(conflitto.status, data.codice_conflitto, conflitto.messaggio);
      }

      const notificaInviata = await inviaNotificaConFallback(
        dipendenze.inviaNotificaCieca,
        dipendenze.fallbackNotificaDb,
        {
          idTransizione: data.id_transizione,
          idPratica: data.id_pratica,
          idUtente: data.owner_id,
          idCdf: cdfId,
          da: data.stato_precedente,
          a: 'CHIUSA',
        },
        {
          idUtente: data.owner_id,
          idPratica: data.id_pratica,
          idTransizione: data.id_transizione,
          chiaveDeduplica: `${data.id_transizione}:${data.owner_id}:CHIUSURA`,
        },
      );

      // `owner_id` non viene mai restituito al client CDF (separazione identità — ADR-002)
      const dto: RispostaChiusuraDto = {
        idPratica: data.id_pratica,
        codicePratica: data.codice_pratica,
        statoPrecedente: data.stato_precedente,
        statoCorrente: data.stato_corrente,
        solaLettura: data.sola_lettura,
        idEsito: data.id_esito,
        esitoPratica: data.esito_pratica,
        dataChiusura: data.data_chiusura,
        idTransizione: data.id_transizione,
        auditId: data.audit_id,
        notificaInviata,
      };

      await dipendenze.registraLog(200);
      return rispostaOkJson(dto, 200);
    },
  });
}
