import { verificaAuthUtente } from './authGuard.ts';
import {
  type ContestoEndpoint,
  creaHandlerGetAutenticato,
  type DipendenzeEndpoint,
} from './endpointGet.ts';

export type ContestoEndpointUtente = ContestoEndpoint;
export type DipendenzeEndpointUtente = DipendenzeEndpoint;

/**
 * Wrapper per gli endpoint GET dell'area Utente: JWT valido e ruolo `UTENTE`
 * (nessuna MFA richiesta), sul wrapper generico `creaHandlerGetAutenticato`.
 */
export function creaHandlerGetUtente(
  endpoint: string,
  handler: (ctx: ContestoEndpointUtente) => Promise<Response>,
  dipendenze: Partial<DipendenzeEndpointUtente> = {},
): (req: Request) => Promise<Response> {
  return creaHandlerGetAutenticato(
    endpoint,
    (req) => verificaAuthUtente(req),
    handler,
    dipendenze,
  );
}
