import { expect } from '@playwright/test';
import { UTENTE } from './env';
import {
  leggiEsito,
  leggiNote,
  leggiNotificheUtente,
  leggiPratica,
  leggiTransizioni,
  type PraticaDiTest,
} from './db';
import { emailAssenti, emailPer, corpoEmail } from './mailpit';

export interface Istantanea {
  stato: unknown;
  solaLettura: unknown;
  transizioni: number;
  note: number;
  notificheUtente: number;
  esito: unknown;
}

/** Fotografia dei dati osservabili di una pratica: serve a dimostrare che un rifiuto non ha cambiato nulla. */
export async function istantanea(p: PraticaDiTest): Promise<Istantanea> {
  const pratica = await leggiPratica(p.id);
  return {
    stato: pratica.stato_corrente,
    solaLettura: pratica.sola_lettura,
    transizioni: (await leggiTransizioni(p.id)).length,
    note: (await leggiNote(p.id)).length,
    notificheUtente: (await leggiNotificheUtente(p.id)).length,
    esito: await leggiEsito(p.id),
  };
}

export async function attendiNessunaModifica(p: PraticaDiTest, prima: Istantanea): Promise<void> {
  expect(await istantanea(p)).toEqual(prima);
}

/** L'e-mail deve essere neutra: nessun riferimento al prodotto e nessun contenuto della pratica. */
export async function verificaEmailNeutra(id: string, vietati: string[] = []): Promise<void> {
  const testo = await corpoEmail(id);
  expect(testo).not.toMatch(/pharos/i);
  for (const v of vietati) expect(testo).not.toContain(v);
}

export async function attendiEmailNeutra(vietati: string[] = []): Promise<void> {
  const email = await emailPer(UTENTE.email);
  expect(email, 'e-mail neutra attesa su Mailpit').toHaveLength(1);
  await verificaEmailNeutra(email[0].ID, vietati);
}

export async function attendiNessunaEmail(): Promise<void> {
  expect(await emailAssenti(UTENTE.email), 'nessuna e-mail attesa su Mailpit').toHaveLength(0);
}
