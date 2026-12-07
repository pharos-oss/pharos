import { type EsitoAuthCdf, verificaAuthCdfMfa } from './authGuard.ts';
import {
  type ContestoEndpoint,
  creaHandlerGetAutenticato,
  type DipendenzeEndpoint,
} from './endpointGet.ts';

export type ContestoEndpointCdf = ContestoEndpoint;
export type DipendenzeEndpointCdf = DipendenzeEndpoint & {
  verificaAuth: (req: Request) => Promise<EsitoAuthCdf>;
};

/**
 * Wrapper per gli endpoint GET dell'area riservata CDF: autenticazione con ruolo `CDF`
 * e MFA `aal2`, sul wrapper generico `creaHandlerGetAutenticato`.
 */
export function creaHandlerGetCdf(
  endpoint: string,
  handler: (ctx: ContestoEndpointCdf) => Promise<Response>,
  dipendenze: Partial<DipendenzeEndpointCdf> = {},
): (req: Request) => Promise<Response> {
  return creaHandlerGetAutenticato(
    endpoint,
    (req) => verificaAuthCdfMfa(req),
    handler,
    dipendenze,
  );
}
