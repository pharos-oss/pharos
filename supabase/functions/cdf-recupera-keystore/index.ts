import { creaHandlerGetCdf } from '../_shared/cdfEndpoint.ts';
import { rispostaErroreJson, rispostaOkJson } from '../_shared/errors.ts';
import { mappaKeystoreDto, type RigaKeystoreRpc } from './keystore.ts';

Deno.serve(
  creaHandlerGetCdf('cdf-recupera-keystore', async ({ userId, supabaseAdmin, registraEsito }) => {
    const { data, error } = await supabaseAdmin.rpc('rpc_cdf_recupera_keystore', {
      p_cdf_id: userId,
    });

    if (error) {
      const isNotFound = error.code === 'P0002';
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
  }),
);
