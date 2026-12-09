import { randomUUID } from 'node:crypto';
import { CDF, SUPABASE_URL, UTENTE, chiaveServiceRole } from './env';

export type StatoPratica =
  | 'INVIATA'
  | 'PRESA_IN_CARICO'
  | 'IN_LAVORAZIONE'
  | 'IN_ATTESA_INTEGRAZIONI'
  | 'CHIUSA'
  | 'ARCHIVIATA';

type Riga = Record<string, unknown>;

/** Accesso diretto al DB via PostgREST con service_role: serve solo per preparare e leggere i dati di test. */
export async function rest<T = Riga[]>(
  percorso: string,
  init: { metodo?: string; corpo?: unknown; prefer?: string } = {},
): Promise<{ status: number; json: T }> {
  const chiave = chiaveServiceRole();
  const risposta = await fetch(`${SUPABASE_URL}/rest/v1/${percorso}`, {
    method: init.metodo ?? 'GET',
    headers: {
      apikey: chiave,
      Authorization: `Bearer ${chiave}`,
      'Content-Type': 'application/json',
      Prefer: init.prefer ?? 'return=representation',
    },
    body: init.corpo === undefined ? undefined : JSON.stringify(init.corpo),
  });
  const testo = await risposta.text();
  return { status: risposta.status, json: (testo ? JSON.parse(testo) : []) as T };
}

async function inserisci(tabella: string, riga: Riga): Promise<Riga> {
  const { status, json } = await rest<Riga[]>(tabella, { metodo: 'POST', corpo: riga });
  if (status >= 300 || !json[0]) {
    throw new Error(`Insert su ${tabella} fallita: HTTP ${status} ${JSON.stringify(json)}`);
  }
  return json[0];
}

export interface PraticaDiTest {
  id: string;
  codice: string;
  ownerId: string;
}

/**
 * Crea una pratica già nello stato richiesto.
 * `assegnataAlCdf = false` riproduce una pratica non ancora presa in carico (cdf_id nullo).
 */
export async function creaPratica(
  stato: StatoPratica,
  opzioni: { assegnataAlCdf?: boolean } = {},
): Promise<PraticaDiTest> {
  const assegnata = opzioni.assegnataAlCdf ?? stato !== 'INVIATA';
  const terminale = stato === 'CHIUSA' || stato === 'ARCHIVIATA';
  const suffisso = randomUUID().slice(0, 8).toUpperCase();

  const segnalazione = await inserisci('segnalazione', {
    owner_id: UTENTE.id,
    tipologia: 'ALTRO',
    payload_cifrato: 'cGF5bG9hZC1kaS10ZXN0',
    iv: 'AAAAAAAAAAAAAAAA',
    dek_cifrata_cdf: 'ZGVrLWRpLXRlc3Q=',
    key_version_id: 'cdf-key-2026-v1',
  });

  const pratica = await inserisci('pratica', {
    codice_pratica: `PH-E2E-${suffisso}`,
    segnalazione_id: segnalazione.id,
    owner_id: UTENTE.id,
    cdf_id: assegnata ? CDF.id : null,
    tipologia: 'ALTRO',
    stato_corrente: stato,
    sola_lettura: terminale,
  });

  return { id: pratica.id as string, codice: pratica.codice_pratica as string, ownerId: UTENTE.id };
}

export async function aggiungiEsito(
  idPratica: string,
  esito: 'RISOLTA_PROCEDURA_INFORMALE' | 'AVVIATA_PROCEDURA_FORMALE' | 'NON_PROCEDIBILE',
): Promise<void> {
  await inserisci('esito_pratica', { pratica_id: idPratica, esito });
}

export async function impostaOptInEmail(idUtente: string, attiva: boolean): Promise<void> {
  const { status, json } = await rest('preferenze_notifiche?on_conflict=id_utente', {
    metodo: 'POST',
    corpo: { id_utente: idUtente, email_attiva: attiva },
    prefer: 'resolution=merge-duplicates,return=representation',
  });
  if (status >= 300) throw new Error(`Opt-in e-mail non impostato: HTTP ${status} ${JSON.stringify(json)}`);
}

export async function leggiPratica(id: string): Promise<Riga> {
  const { json } = await rest<Riga[]>(`pratica?id=eq.${id}&select=*`);
  return json[0] ?? {};
}

export async function leggiTransizioni(idPratica: string): Promise<Riga[]> {
  return (await rest<Riga[]>(`storico_transizione?pratica_id=eq.${idPratica}&select=*`)).json;
}

export async function leggiAudit(idPratica: string): Promise<Riga[]> {
  return (await rest<Riga[]>(`voce_audit?pratica_id=eq.${idPratica}&select=*&order=id.asc`)).json;
}

export async function leggiNote(idPratica: string): Promise<Riga[]> {
  return (await rest<Riga[]>(`nota_cdf?pratica_id=eq.${idPratica}&select=*`)).json;
}

export async function leggiEsito(idPratica: string): Promise<Riga | undefined> {
  return (await rest<Riga[]>(`esito_pratica?pratica_id=eq.${idPratica}&select=*`)).json[0];
}

/** Notifiche destinate all'utente proprietario della pratica (escluse quelle per il CDF). */
export async function leggiNotificheUtente(idPratica: string): Promise<Riga[]> {
  return (
    await rest<Riga[]>(
      `notifica?id_pratica=eq.${idPratica}&destinatario_id=eq.${UTENTE.id}&select=*&order=data_invio.asc`,
    )
  ).json;
}
