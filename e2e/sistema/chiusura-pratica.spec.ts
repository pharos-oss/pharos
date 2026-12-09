// Test di sistema area "Chiusura pratica" — TC-SYS-301 … TC-SYS-316 (TF_CHI_01 … TF_CHI_16).
// Livello: API (Edge Function `pratica-chiudi`) + verifica su database e Mailpit.
import { expect, test } from '@playwright/test';
import { invocaFunzione, tokenCdfAal2, tokenUtente } from '../support/auth';
import { attendiNessunaEmail, attendiNessunaModifica, istantanea } from '../support/asserzioni';
import {
  aggiungiEsito,
  creaPratica,
  impostaOptInEmail,
  leggiAudit,
  leggiEsito,
  leggiNotificheUtente,
  leggiPratica,
  leggiTransizioni,
  rest,
  type PraticaDiTest,
  type StatoPratica,
} from '../support/db';
import { UTENTE } from '../support/env';
import { svuotaMailpit } from '../support/mailpit';
import { NOTA_CIFRATA, TESTO_IN_CHIARO } from '../support/payload';

const FUNZIONE = 'pratica-chiudi';
type Esito = 'RISOLTA_PROCEDURA_INFORMALE' | 'AVVIATA_PROCEDURA_FORMALE' | 'NON_PROCEDIBILE';


let tokenCdf: string;
let tokenUtenteStandard: string;

test.beforeAll(async () => {
  tokenCdf = await tokenCdfAal2();
  tokenUtenteStandard = await tokenUtente();
});

test.beforeEach(async () => {
  await svuotaMailpit();
  await impostaOptInEmail(UTENTE.id, true);
});

function chiudi(p: PraticaDiTest, corpo: Record<string, unknown>, token = tokenCdf) {
  return invocaFunzione(FUNZIONE, token, { idPratica: p.id, ...corpo });
}

/** Chiusura ammessa: controlla stato, esito, sola lettura, trigger DB, audit, storico e notifica conclusiva. */
async function chiusuraRiuscita(stato: StatoPratica, esito: Esito, conNota: boolean) {
  const pratica = await creaPratica(stato);
  const transizioniPrima = (await leggiTransizioni(pratica.id)).length;

  const risposta = await chiudi(
    pratica,
    conNota ? { esito, notaConclusivaCifrata: NOTA_CIFRATA.payloadCifrato, iv: NOTA_CIFRATA.iv } : { esito },
  );

  expect(risposta.status).toBe(200);
  expect(risposta.json.statoCorrente).toBe('CHIUSA');

  const dopo = await leggiPratica(pratica.id);
  expect(dopo.stato_corrente).toBe('CHIUSA');
  expect(dopo.sola_lettura).toBe(true);

  const riga = await leggiEsito(pratica.id);
  expect(riga?.esito).toBe(esito);
  if (conNota) {
    expect(riga?.nota_conclusiva_cifrata).toBe(NOTA_CIFRATA.payloadCifrato);
  } else {
    expect(riga?.nota_conclusiva_cifrata ?? null).toBeNull();
  }

  // RNF_A_02: i trigger rifiutano UPDATE/DELETE anche al service_role
  const upd = await rest(`pratica?id=eq.${pratica.id}`, { metodo: 'PATCH', corpo: { tipologia: 'STALKING' } });
  expect(upd.status).toBeGreaterThanOrEqual(400);
  const del = await rest(`esito_pratica?pratica_id=eq.${pratica.id}`, { metodo: 'DELETE' });
  expect(del.status).toBeGreaterThanOrEqual(400);

  expect(await leggiTransizioni(pratica.id)).toHaveLength(transizioniPrima + 1);
  const audit = await leggiAudit(pratica.id);
  expect(audit.some((v) => v.azione === 'CHIUSURA_PRATICA' && v.esito === 'SUCCESSO')).toBe(true);

  const notifiche = await leggiNotificheUtente(pratica.id);
  expect(notifiche.map((n) => n.tipo)).toContain('CHIUSURA');
  return pratica;
}

async function rifiutata(
  stato: StatoPratica,
  corpo: Record<string, unknown>,
  statusAtteso: number,
  codiceAtteso: string,
) {
  const pratica = await creaPratica(stato);
  const prima = await istantanea(pratica);
  const risposta = await chiudi(pratica, corpo);
  expect(risposta.status).toBe(statusAtteso);
  expect(JSON.stringify(risposta.json)).toContain(codiceAtteso);
  await attendiNessunaModifica(pratica, prima);
  await attendiNessunaEmail();
  return pratica;
}

const NOTA = { notaConclusivaCifrata: NOTA_CIFRATA.payloadCifrato, iv: NOTA_CIFRATA.iv };

test('TC-SYS-301 · TF_CHI_01 — Chiusura formale da IN_LAVORAZIONE con esito RISOLTA_PROCEDURA_INFORMALE e nota cifrata', async () => {
  await chiusuraRiuscita('IN_LAVORAZIONE', 'RISOLTA_PROCEDURA_INFORMALE', true);
});

test('TC-SYS-302 · TF_CHI_02 — Chiusura formale da IN_LAVORAZIONE con esito AVVIATA_PROCEDURA_FORMALE e nota cifrata', async () => {
  await chiusuraRiuscita('IN_LAVORAZIONE', 'AVVIATA_PROCEDURA_FORMALE', true);
});

test('TC-SYS-303 · TF_CHI_03 — Chiusura formale da IN_LAVORAZIONE con esito NON_PROCEDIBILE e motivazione cifrata', async () => {
  await chiusuraRiuscita('IN_LAVORAZIONE', 'NON_PROCEDIBILE', true);
});

test('TC-SYS-304 · TF_CHI_04 — Chiusura formale da IN_LAVORAZIONE con esito RISOLTA_PROCEDURA_INFORMALE senza nota', async () => {
  await chiusuraRiuscita('IN_LAVORAZIONE', 'RISOLTA_PROCEDURA_INFORMALE', false);
});

test('TC-SYS-305 · TF_CHI_05 — Chiusura formale da IN_LAVORAZIONE con esito AVVIATA_PROCEDURA_FORMALE senza nota', async () => {
  await chiusuraRiuscita('IN_LAVORAZIONE', 'AVVIATA_PROCEDURA_FORMALE', false);
});

test('TC-SYS-306 · TF_CHI_06 — Chiusura formale ammessa direttamente da stato PRESA_IN_CARICO', async () => {
  await chiusuraRiuscita('PRESA_IN_CARICO', 'RISOLTA_PROCEDURA_INFORMALE', true);
});

test('TC-SYS-307 · TF_CHI_07 — Chiusura formale ammessa da stato IN_ATTESA_INTEGRAZIONI', async () => {
  await chiusuraRiuscita('IN_ATTESA_INTEGRAZIONI', 'AVVIATA_PROCEDURA_FORMALE', true);
});

test('TC-SYS-308 · TF_CHI_08 — Transizione vietata: chiusura su pratica in stato INVIATA (non presa in carico)', async () => {
  const pratica = await rifiutata('INVIATA', { esito: 'RISOLTA_PROCEDURA_INFORMALE' }, 409, 'PRATICA_NON_PRESA_IN_CARICO');
  const audit = await leggiAudit(pratica.id);
  expect(audit.some((v) => v.esito === 'NEGATO')).toBe(true); // tentativo negato registrato
});

test('TC-SYS-309 · TF_CHI_09 — Blocco sola lettura: tentativo di chiusura su pratica già CHIUSA', async () => {
  const pratica = await creaPratica('CHIUSA');
  await aggiungiEsito(pratica.id, 'RISOLTA_PROCEDURA_INFORMALE');
  const prima = await istantanea(pratica);

  const risposta = await chiudi(pratica, { esito: 'NON_PROCEDIBILE', ...NOTA });

  expect(risposta.status).toBe(409);
  expect(JSON.stringify(risposta.json)).toContain('PRATICA_SOLA_LETTURA');
  await attendiNessunaModifica(pratica, prima); // EsitoPratica esistente invariato
  await attendiNessunaEmail();
});

test('TC-SYS-310 · TF_CHI_10 — Blocco sola lettura: tentativo di chiusura su pratica terminale ARCHIVIATA', async () => {
  await rifiutata('ARCHIVIATA', { esito: 'RISOLTA_PROCEDURA_INFORMALE' }, 409, 'PRATICA_SOLA_LETTURA');
});

test('TC-SYS-311 · TF_CHI_11 — Errore validazione: chiusura senza esito selezionato', async () => {
  await rifiutata('IN_LAVORAZIONE', { esito: '' }, 400, 'ESITO_NON_SELEZIONATO');
});

test('TC-SYS-312 · TF_CHI_12 — Errore validazione: esito NON_PROCEDIBILE privo di nota motivata obbligatoria', async () => {
  await rifiutata('IN_LAVORAZIONE', { esito: 'NON_PROCEDIBILE' }, 400, 'NOTA_OBBLIGATORIA_NON_PROCEDIBILE');
});

test('TC-SYS-313 · TF_CHI_13 — Violazione RBAC/RLS: tentativo di chiusura con ruolo UTENTE', async () => {
  const pratica = await creaPratica('IN_LAVORAZIONE');
  const prima = await istantanea(pratica);

  const risposta = await chiudi(pratica, { esito: 'RISOLTA_PROCEDURA_INFORMALE' }, tokenUtenteStandard);

  expect(risposta.status).toBe(403);
  expect(JSON.stringify(risposta.json)).toContain('RUOLO_NON_AUTORIZZATO');
  await attendiNessunaModifica(pratica, prima);
  await attendiNessunaEmail();
});

test('TC-SYS-314 · TF_CHI_14 — Errore sicurezza: nota conclusiva in chiaro o con IV non valido', async () => {
  // Il TCS prevede il rifiuto di una nota in chiaro o con IV non valido: si prova la variante con IV non valido.
  await rifiutata(
    'IN_LAVORAZIONE',
    { esito: 'RISOLTA_PROCEDURA_INFORMALE', notaConclusivaCifrata: TESTO_IN_CHIARO, iv: 'IV-NON-VALIDO' },
    400,
    'PAYLOAD_NOTA_NON_VALIDO',
  );
});

test.fixme(
  'TC-SYS-315 · TF_CHI_15 — Rollback ACID su errore simulato di scrittura dell\'Audit Log durante la chiusura',
  // Richiede di far fallire la scrittura su voce_audit dentro la transazione: non simulabile dall'esterno.
  async () => {},
);

test.fixme(
  'TC-SYS-316 · TF_CHI_16 — Chiusura formale con errore temporaneo del servizio notifiche (guasto isolato)',
  // Richiede di far fallire il servizio notifiche (SMTP e fallback) durante la chiamata: non simulabile dall'esterno.
  async () => {},
);
