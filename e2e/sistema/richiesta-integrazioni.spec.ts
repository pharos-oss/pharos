// Test di sistema area "Richiesta integrazioni" — TC-SYS-201 … TC-SYS-211 (TF_RIC_01 … TF_RIC_11).
// Livello: API (Edge Function `pratica-aggiorna-stato`) + verifica su database e Mailpit.
import { expect, test } from '@playwright/test';
import { invocaFunzione, tokenCdfAal2, tokenUtente } from '../support/auth';
import {
  attendiEmailNeutra,
  attendiNessunaEmail,
  attendiNessunaModifica,
  istantanea,
} from '../support/asserzioni';
import {
  creaPratica,
  impostaOptInEmail,
  leggiAudit,
  leggiNote,
  leggiNotificheUtente,
  leggiPratica,
  leggiTransizioni,
  type PraticaDiTest,
  type StatoPratica,
} from '../support/db';
import { UTENTE } from '../support/env';
import { svuotaMailpit } from '../support/mailpit';
import { NOTA_CIFRATA, TESTO_IN_CHIARO } from '../support/payload';

const FUNZIONE = 'pratica-aggiorna-stato';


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

function richiediIntegrazioni(p: PraticaDiTest, nota: unknown = { ...NOTA_CIFRATA, visibileUtente: true }) {
  return invocaFunzione(FUNZIONE, tokenCdf, {
    idPratica: p.id,
    nuovoStato: 'IN_ATTESA_INTEGRAZIONI',
    nota,
  });
}

async function rifiutataSenzaEffetti(
  stato: StatoPratica,
  statusAtteso: number,
  codiceAtteso: string,
  opzioni: { assegnataAlCdf?: boolean } = {},
) {
  const pratica = await creaPratica(stato, opzioni);
  const prima = await istantanea(pratica);
  const risposta = await richiediIntegrazioni(pratica);
  expect(risposta.status).toBe(statusAtteso);
  expect(risposta.json.codice ?? risposta.json.code ?? risposta.json.error).toBeDefined();
  expect(JSON.stringify(risposta.json)).toContain(codiceAtteso);
  await attendiNessunaModifica(pratica, prima);
  await attendiNessunaEmail();
  return risposta;
}

test('TC-SYS-201 · TF_RIC_01 — Richiesta integrazioni valida da stato IN_LAVORAZIONE', async () => {
  const pratica = await creaPratica('IN_LAVORAZIONE');
  const transizioniPrima = (await leggiTransizioni(pratica.id)).length;

  const risposta = await richiediIntegrazioni(pratica);

  expect(risposta.status).toBe(200);
  expect(risposta.json.statoCorrente).toBe('IN_ATTESA_INTEGRAZIONI');
  expect((await leggiPratica(pratica.id)).stato_corrente).toBe('IN_ATTESA_INTEGRAZIONI');

  const note = await leggiNote(pratica.id);
  expect(note).toHaveLength(1);
  expect(note[0].visibile_utente).toBe(true);
  expect(note[0].payload_cifrato).toBe(NOTA_CIFRATA.payloadCifrato); // resta cifrata, mai in chiaro

  expect(await leggiTransizioni(pratica.id)).toHaveLength(transizioniPrima + 1);
  const audit = await leggiAudit(pratica.id);
  expect(audit.some((v) => v.azione === 'AGGIORNAMENTO_STATO' && v.esito === 'SUCCESSO')).toBe(true);

  const notifiche = await leggiNotificheUtente(pratica.id);
  expect(notifiche.map((n) => n.tipo)).toContain('INTEGRAZIONI_RICHIESTE');
  await attendiEmailNeutra([NOTA_CIFRATA.payloadCifrato]);
});

test.fixme(
  'TC-SYS-202 · TF_RIC_02 — Richiesta integrazioni con errore temporaneo del servizio notifiche (guasto isolato)',
  // Richiede di far fallire il servizio notifiche (SMTP e fallback) durante la chiamata:
  // non è riproducibile dall'esterno senza fermare/riconfigurare un container dello stack.
  async () => {},
);

test('TC-SYS-203 · TF_RIC_03 — Transizione vietata: richiesta integrazioni da stato PRESA_IN_CARICO', async () => {
  // Oracolo TCS: ammessa solo da IN_LAVORAZIONE (STD_01).
  // Nota: `transizione_cdf_ammessa` (migration rf_gcdf_04) ammette anche PRESA_IN_CARICO → IN_ATTESA_INTEGRAZIONI.
  await rifiutataSenzaEffetti('PRESA_IN_CARICO', 409, 'TRANSIZIONE_NON_AMMESSA');
});

test('TC-SYS-204 · TF_RIC_04 — Transizione vietata: richiesta integrazioni da stato INVIATA', async () => {
  await rifiutataSenzaEffetti('INVIATA', 409, 'PRATICA_NON_PRESA_IN_CARICO');
});

test('TC-SYS-205 · TF_RIC_05 — Richiesta duplicata: pratica già in stato IN_ATTESA_INTEGRAZIONI', async () => {
  await rifiutataSenzaEffetti('IN_ATTESA_INTEGRAZIONI', 409, 'TRANSIZIONE_NON_AMMESSA');
});

test('TC-SYS-206 · TF_RIC_06 — Blocco sola lettura: richiesta integrazioni su pratica terminale CHIUSA', async () => {
  const risposta = await rifiutataSenzaEffetti('CHIUSA', 409, 'PRATICA_SOLA_LETTURA');
  expect(JSON.stringify(risposta.json)).toMatch(/sola lettura/i);
});

test('TC-SYS-207 · TF_RIC_07 — Blocco sola lettura: richiesta integrazioni su pratica terminale ARCHIVIATA', async () => {
  const risposta = await rifiutataSenzaEffetti('ARCHIVIATA', 409, 'PRATICA_SOLA_LETTURA');
  expect(JSON.stringify(risposta.json)).toMatch(/sola lettura/i);
});

test('TC-SYS-208 · TF_RIC_08 — Errore validazione: testo della richiesta di integrazioni vuoto', async () => {
  const pratica = await creaPratica('IN_LAVORAZIONE');
  const prima = await istantanea(pratica);

  const risposta = await richiediIntegrazioni(pratica, { payloadCifrato: '', iv: NOTA_CIFRATA.iv, visibileUtente: true });

  expect(risposta.status).toBe(400);
  await attendiNessunaModifica(pratica, prima);
  await attendiNessunaEmail();
});

test('TC-SYS-209 · TF_RIC_09 — Violazione RBAC/RLS: richiesta integrazioni invocata con ruolo UTENTE', async () => {
  const pratica = await creaPratica('IN_LAVORAZIONE');
  const prima = await istantanea(pratica);

  const risposta = await invocaFunzione(FUNZIONE, tokenUtenteStandard, {
    idPratica: pratica.id,
    nuovoStato: 'IN_ATTESA_INTEGRAZIONI',
    nota: { ...NOTA_CIFRATA, visibileUtente: true },
  });

  expect(risposta.status).toBe(403);
  await attendiNessunaModifica(pratica, prima);
  await attendiNessunaEmail();
});

test.fixme(
  'TC-SYS-210 · TF_RIC_10 — Rollback ACID su errore simulato di scrittura dell\'Audit Log',
  // Richiede di far fallire la scrittura su voce_audit dentro la transazione (es. trigger/permessi alterati
  // solo per il test): non è simulabile dall'esterno senza modificare lo schema dello stack.
  async () => {},
);

test('TC-SYS-211 · TF_RIC_11 — Errore sicurezza: rifiuto di richiesta integrazioni in chiaro (non cifrata E2EE)', async () => {
  const pratica = await creaPratica('IN_LAVORAZIONE');
  const prima = await istantanea(pratica);

  const risposta = await richiediIntegrazioni(pratica, {
    payloadCifrato: TESTO_IN_CHIARO,
    iv: NOTA_CIFRATA.iv,
    visibileUtente: true,
  });

  expect(risposta.status).toBe(400);
  await attendiNessunaModifica(pratica, prima);
  await attendiNessunaEmail();
});
