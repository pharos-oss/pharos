// Test di sistema area "Notifiche di stato" — TC-SYS-401 … TC-SYS-409 (TF_NOT_01 … TF_NOT_09).
// Livello: API + database + Mailpit. La consegna Realtime nella campanella (UI) non è verificata qui:
// si controlla che la `Notifica` in-app sia persistita (la UI la legge da quella tabella).
import { expect, test } from '@playwright/test';
import { invocaFunzione, tokenCdfAal2 } from '../support/auth';
import { attendiEmailNeutra, attendiNessunaEmail } from '../support/asserzioni';
import { creaPratica, impostaOptInEmail, leggiNotificheUtente, leggiPratica, type PraticaDiTest } from '../support/db';
import { UTENTE } from '../support/env';
import { svuotaMailpit } from '../support/mailpit';
import { NOTA_CIFRATA } from '../support/payload';


let tokenCdf: string;

test.beforeAll(async () => {
  tokenCdf = await tokenCdfAal2();
});

test.beforeEach(async () => {
  await svuotaMailpit();
});

type Evento = 'PRESA_IN_CARICO' | 'IN_LAVORAZIONE' | 'IN_ATTESA_INTEGRAZIONI' | 'CHIUSA';

const TIPO_NOTIFICA: Record<Evento, string> = {
  PRESA_IN_CARICO: 'PRESA_IN_CARICO',
  IN_LAVORAZIONE: 'AGGIORNAMENTO',
  IN_ATTESA_INTEGRAZIONI: 'INTEGRAZIONI_RICHIESTE',
  CHIUSA: 'CHIUSURA',
};

async function provocaEvento(evento: Evento): Promise<PraticaDiTest> {
  switch (evento) {
    case 'PRESA_IN_CARICO': {
      const p = await creaPratica('INVIATA');
      const r = await invocaFunzione('pratica-prendi-in-carico', tokenCdf, { idPratica: p.id });
      expect(r.status).toBe(200);
      return p;
    }
    case 'IN_LAVORAZIONE': {
      const p = await creaPratica('PRESA_IN_CARICO');
      const r = await invocaFunzione('pratica-aggiorna-stato', tokenCdf, {
        idPratica: p.id,
        nuovoStato: 'IN_LAVORAZIONE',
      });
      expect(r.status).toBe(200);
      return p;
    }
    case 'IN_ATTESA_INTEGRAZIONI': {
      const p = await creaPratica('IN_LAVORAZIONE');
      const r = await invocaFunzione('pratica-aggiorna-stato', tokenCdf, {
        idPratica: p.id,
        nuovoStato: 'IN_ATTESA_INTEGRAZIONI',
        nota: { ...NOTA_CIFRATA, visibileUtente: true },
      });
      expect(r.status).toBe(200);
      return p;
    }
    case 'CHIUSA': {
      const p = await creaPratica('IN_LAVORAZIONE');
      const r = await invocaFunzione('pratica-chiudi', tokenCdf, {
        idPratica: p.id,
        esito: 'RISOLTA_PROCEDURA_INFORMALE',
      });
      expect(r.status).toBe(200);
      return p;
    }
  }
}

async function casoNotifica(evento: Evento, optIn: boolean) {
  await impostaOptInEmail(UTENTE.id, optIn);
  const pratica = await provocaEvento(evento);

  const notifiche = await leggiNotificheUtente(pratica.id);
  const attesa = TIPO_NOTIFICA[evento];
  expect(notifiche.filter((n) => n.tipo === attesa)).toHaveLength(1);
  // Notifica cieca: testo generico, nessun codice pratica né contenuto riservato
  const testo = String(notifiche.find((n) => n.tipo === attesa)?.messaggio_generico ?? '');
  expect(testo).not.toContain(pratica.codice);
  expect(testo).not.toContain(NOTA_CIFRATA.payloadCifrato);

  if (optIn) {
    await attendiEmailNeutra([pratica.codice, NOTA_CIFRATA.payloadCifrato]);
  } else {
    await attendiNessunaEmail();
  }
  return pratica;
}

test('TC-SYS-401 · TF_NOT_01 — Notifica in-app ed e-mail neutra su ingresso in PRESA_IN_CARICO (opt-in attivo)', async () => {
  await casoNotifica('PRESA_IN_CARICO', true);
});

test('TC-SYS-402 · TF_NOT_02 — Sola notifica in-app su ingresso in PRESA_IN_CARICO (opt-in disattivato)', async () => {
  await casoNotifica('PRESA_IN_CARICO', false);
});

test('TC-SYS-403 · TF_NOT_03 — Notifica in-app ed e-mail neutra su avvio lavorazione IN_LAVORAZIONE (opt-in attivo)', async () => {
  await casoNotifica('IN_LAVORAZIONE', true);
});

test('TC-SYS-404 · TF_NOT_04 — Sola notifica in-app su avvio lavorazione IN_LAVORAZIONE (opt-in disattivato)', async () => {
  await casoNotifica('IN_LAVORAZIONE', false);
});

test('TC-SYS-405 · TF_NOT_05 — Notifica in-app ed e-mail neutra su ingresso in IN_ATTESA_INTEGRAZIONI (opt-in attivo)', async () => {
  await casoNotifica('IN_ATTESA_INTEGRAZIONI', true);
});

test('TC-SYS-406 · TF_NOT_06 — Sola notifica in-app su ingresso in IN_ATTESA_INTEGRAZIONI (opt-in disattivato)', async () => {
  const pratica = await casoNotifica('IN_ATTESA_INTEGRAZIONI', false);
  expect((await leggiPratica(pratica.id)).stato_corrente).toBe('IN_ATTESA_INTEGRAZIONI');
});

test('TC-SYS-407 · TF_NOT_07 — Notifica in-app ed e-mail neutra su chiusura formale CHIUSA (opt-in attivo)', async () => {
  await casoNotifica('CHIUSA', true);
});

test('TC-SYS-408 · TF_NOT_08 — Sola notifica in-app su chiusura formale CHIUSA (opt-in disattivato)', async () => {
  await casoNotifica('CHIUSA', false);
});

test.fixme(
  'TC-SYS-409 · TF_NOT_09 — Guasto temporaneo del servizio di notifica esterno (isolamento Observer)',
  // Richiede di rendere irraggiungibile l'SMTP (Mailpit) durante la chiamata: non simulabile da dentro il test
  // senza fermare un container. Si può eseguire a mano: `docker compose stop mailpit`, poi TC-SYS-403.
  async () => {},
);
