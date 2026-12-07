import {
  creaHandlerGetCdf,
  type DipendenzeEndpointCdf,
} from '../_shared/cdfEndpoint.ts';
import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';
import { mappaKeystoreDto, type RigaKeystoreRpc } from './keystore.ts';

const VERSIONE_CHIAVE_REGEX = /^[A-Za-z0-9._-]{1,64}$/;
const SQLSTATE_NON_TROVATO = 'P0002';
const SQLSTATE_TROPPE_RICHIESTE = 'PT429';
const RETRY_AFTER_SECONDI = '900';

export function creaHandlerKeystoreCdf(dipendenze: Partial<DipendenzeEndpointCdf> = {}) {
  return creaHandlerGetCdf(
    'cdf-recupera-keystore',
    async ({ req, userId, supabaseAdmin, registraEsito }) => {
      const versioneRichiesta = new URL(req.url).searchParams.get('keyVersionId');
      if (versioneRichiesta !== null && !VERSIONE_CHIAVE_REGEX.test(versioneRichiesta)) {
        await registraEsito(400);
        return rispostaErroreJson(400, 'VERSIONE_CHIAVE_NON_VALIDA', 'Versione chiave non valida.');
      }

      // Il rate limiting è applicato lato server dalla RPC (contatore sull'Audit Log),
      // prima di rilasciare qualunque materiale del keystore.
      const { data, error } = await supabaseAdmin.rpc('rpc_cdf_recupera_keystore', {
        p_cdf_id: userId,
        p_key_version_id: versioneRichiesta,
      });

      if (error) {
        if (error.code === SQLSTATE_TROPPE_RICHIESTE) {
          await registraEsito(429);
          const risposta = rispostaErroreJson(
            429,
            'TROPPE_RICHIESTE',
            'Troppi accessi al keystore: riprovare più tardi.',
          );
          risposta.headers.set('Retry-After', RETRY_AFTER_SECONDI);
          return risposta;
        }

        const isNotFound = error.code === SQLSTATE_NON_TROVATO;
        const status = isNotFound ? 404 : 500;
        await registraEsito(status);
        return rispostaErroreJson(
          status,
          isNotFound ? 'KEYSTORE_NON_TROVATO' : 'ERRORE_PERSISTENZA',
          isNotFound
            ? 'Keystore CDF non trovato per il profilo autenticato.'
            : 'Impossibile recuperare il keystore CDF.',
        );
      }

      const righe: RigaKeystoreRpc[] = Array.isArray(data) ? (data as RigaKeystoreRpc[]) : [];
      const riga = righe[0];
      if (!riga) {
        await registraEsito(404);
        return rispostaErroreJson(
          404,
          'KEYSTORE_NON_TROVATO',
          'Keystore CDF non trovato per il profilo autenticato.',
        );
      }

      try {
        const dto = mappaKeystoreDto(riga);
        await registraEsito(200);
        return rispostaOkJson(dto);
      } catch {
        await registraEsito(500);
        return rispostaErroreJson(
          500,
          'KEYSTORE_NON_CONFORME',
          'Il keystore CDF non rispetta i parametri crittografici minimi.',
        );
      }
    },
    dipendenze,
  );
}

if (import.meta.main) {
  Deno.serve(creaHandlerKeystoreCdf());
}
