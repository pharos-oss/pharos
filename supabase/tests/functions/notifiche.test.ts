// `deno test supabase/tests/functions/`
// Tracciabilità: RF_GU_07, STD_01; test frame TF_NOT_01…09 e TC-SYS-400…402 del TCS (area «Ricezione notifiche di stato»).
import { assertEquals } from '@std/assert'
import {
  GestoreNotifiche,
  OGGETTO_EMAIL,
  RegistroErroriInMemoria,
  RepositoryNotificheInMemoria,
  TESTO_EMAIL,
  notificheDaInviare,
  type StatoPratica,
  type Transizione,
} from '../../functions/_shared/notifiche.ts'

const base = { idPratica: 'pratica-123', idUtente: 'utente-1', idCdf: 'cdf-1' }
const t = (da: StatoPratica | null, a: StatoPratica, extra: Partial<Transizione> = {}, id = 't1'): Transizione => ({
  ...base, idTransizione: id, da, a, ...extra,
})

function sistema(opz: { email?: string | null; emailGiu?: boolean; repoGiu?: boolean; contattiGiu?: boolean; optIn?: boolean } = {}) {
  const repoInterno = new RepositoryNotificheInMemoria()
  const registro = new RegistroErroriInMemoria()
  const inviate: { a: string; oggetto: string; testo: string }[] = []
  const gestore = new GestoreNotifiche({
    repo: opz.repoGiu ? { salva: () => Promise.reject(new Error('db giù')) } : repoInterno,
    contatti: {
      emailAttiva: () => Promise.resolve(opz.optIn ?? true),
      emailDi: () => (opz.contattiGiu ? Promise.reject(new Error('giù')) : Promise.resolve(opz.email === undefined ? 'utente@esempio.it' : opz.email)),
    },
    email: {
      invia: (a, oggetto, testo) => {
        if (opz.emailGiu) return Promise.reject(new Error('smtp giù'))
        inviate.push({ a, oggetto, testo })
        return Promise.resolve()
      },
    },
    registro,
    adesso: () => new Date('2026-12-05T10:00:00Z'),
  })
  return { gestore, repo: repoInterno, registro, inviate }
}

// ---- Chi viene avvisato (STD_01 / RF_GU_07 / issue #94) ----
const previsioni: [StatoPratica | null, StatoPratica, Partial<Transizione>, string][] = [
  [null, 'INVIATA', {}, ''], // l'avviso al CDF lo scrive già rpc_invia_segnalazione
  ['INVIATA', 'PRESA_IN_CARICO', {}, 'UTENTE:PRESA_IN_CARICO'],
  ['PRESA_IN_CARICO', 'IN_LAVORAZIONE', {}, 'UTENTE:AGGIORNAMENTO'],
  ['IN_LAVORAZIONE', 'IN_ATTESA_INTEGRAZIONI', {}, 'UTENTE:INTEGRAZIONI_RICHIESTE'],
  ['IN_ATTESA_INTEGRAZIONI', 'IN_LAVORAZIONE', {}, 'CDF:INTEGRAZIONI_RICEVUTE'],
  ['IN_LAVORAZIONE', 'CHIUSA', {}, 'UTENTE:CHIUSURA'],
  ['IN_LAVORAZIONE', 'ARCHIVIATA', { motivo: 'RINUNCIA' }, 'CDF:ITER_INTERROTTO'],
  ['IN_ATTESA_INTEGRAZIONI', 'ARCHIVIATA', { motivo: 'TIMEOUT' }, ''],
]
for (const [da, a, extra, atteso] of previsioni) {
  Deno.test(`transizione ${da ?? '∅'} → ${a}${extra.motivo ? ` (${extra.motivo})` : ''}: ${atteso || 'nessuno'}`, () => {
    const p = notificheDaInviare(t(da, a, extra)).map((x) => `${x.destinatario}:${x.tipo}`).join(',')
    assertEquals(p, atteso)
  })
}

Deno.test('TC-INT-API-303.05 — al CDF arriva l’avviso di integrazioni ricevute', async () => {
  const s = sistema()
  await s.gestore.notificaTransizione(t('IN_ATTESA_INTEGRAZIONI', 'IN_LAVORAZIONE'))
  assertEquals(s.repo.salvate[0]?.idDestinatario, 'cdf-1')
  assertEquals(s.repo.salvate[0]?.tipo, 'INTEGRAZIONI_RICEVUTE')
})

Deno.test('TC-INT-API-303.06 — archiviazione per scadenza: nessuna notifica', async () => {
  const s = sistema()
  assertEquals(await s.gestore.notificaTransizione(t('IN_ATTESA_INTEGRAZIONI', 'ARCHIVIATA', { motivo: 'TIMEOUT' })), [])
  assertEquals(s.repo.salvate.length, 0)
})

// ---- Edge case dell'issue ----
for (const email of ['non-una-email', '', null, 'a@b']) {
  Deno.test(`indirizzo non valido (${JSON.stringify(email)}): salta l'e-mail, l'in-app arriva, errore registrato`, async () => {
    const s = sistema({ email })
    const [esito] = await s.gestore.notificaTransizione(t('INVIATA', 'PRESA_IN_CARICO'))
    assertEquals([esito?.inApp, esito?.email], ['OK', 'SALTATA'])
    assertEquals(s.inviate.length, 0)
    assertEquals(s.registro.errori, [{ canale: 'EMAIL', tipo: 'PRESA_IN_CARICO', motivo: 'INDIRIZZO_NON_VALIDO' }])
  })
}

Deno.test('TC-INT-API-303.07 — [TF_NOT_09, TC-SYS-402] servizio e-mail non disponibile: resta l’in-app, errore registrato, nessuna eccezione', async () => {
  const s = sistema({ emailGiu: true })
  const [esito] = await s.gestore.notificaTransizione(t('IN_LAVORAZIONE', 'CHIUSA'))
  assertEquals([esito?.inApp, esito?.email], ['OK', 'ERRORE'])
  assertEquals(s.registro.errori[0]?.motivo, 'SERVIZIO_NON_DISPONIBILE')
})

Deno.test('TC-INT-API-303.08 — anche il registro errori può essere giù senza interrompere l’iter', async () => {
  const gestore = new GestoreNotifiche({
    repo: { salva: () => Promise.reject(new Error('x')) },
    contatti: { emailDi: () => Promise.resolve(null), emailAttiva: () => Promise.resolve(true) },
    email: { invia: () => Promise.reject(new Error('x')) },
    registro: { registra: () => Promise.reject(new Error('x')) },
  })
  const [esito] = await gestore.notificaTransizione(t('IN_LAVORAZIONE', 'CHIUSA'))
  assertEquals(esito?.inApp, 'ERRORE')
})

Deno.test('TC-INT-API-303.09 — notifica duplicata: stessa transizione due volte → una sola notifica e una sola e-mail', async () => {
  const s = sistema()
  await s.gestore.notificaTransizione(t('IN_LAVORAZIONE', 'CHIUSA', {}, 'tr-9'))
  const [secondo] = await s.gestore.notificaTransizione(t('IN_LAVORAZIONE', 'CHIUSA', {}, 'tr-9'))
  assertEquals(secondo?.inApp, 'DUPLICATA')
  assertEquals(s.repo.salvate.length, 1)
  assertEquals(s.inviate.length, 1)
})

// ---- Opt-in e-mail: matrice stato × preferenza (TCS, area «Ricezione notifiche di stato») ----
// TF_NOT_01…08 → TC-SYS-400 (opt-in attivato: in-app + e-mail neutra) e TC-SYS-401 (non attivato: solo in-app).
const statiNotificati: [string, StatoPratica, StatoPratica, string, string][] = [
  ['PRESA_IN_CARICO', 'INVIATA', 'PRESA_IN_CARICO', 'TF_NOT_01', 'TF_NOT_02'],
  ['IN_LAVORAZIONE', 'PRESA_IN_CARICO', 'IN_LAVORAZIONE', 'TF_NOT_03', 'TF_NOT_04'],
  ['IN_ATTESA_INTEGRAZIONI', 'IN_LAVORAZIONE', 'IN_ATTESA_INTEGRAZIONI', 'TF_NOT_05', 'TF_NOT_06'],
  ['CHIUSA', 'IN_LAVORAZIONE', 'CHIUSA', 'TF_NOT_07', 'TF_NOT_08'],
]
for (const [nome, da, a, tfSi, tfNo] of statiNotificati) {
  Deno.test(`[${tfNo}, TC-SYS-401] ${nome} senza opt-in: arriva solo l’in-app, nessuna e-mail e nessun errore registrato`, async () => {
    const s = sistema({ optIn: false })
    const [esito] = await s.gestore.notificaTransizione(t(da, a))
    assertEquals([esito?.inApp, esito?.email], ['OK', 'SALTATA'])
    assertEquals(s.inviate.length, 0)
    assertEquals(s.registro.errori, [])
  })

  Deno.test(`[${tfSi}, TC-SYS-400] ${nome} con opt-in: in-app ed e-mail neutra`, async () => {
    const s = sistema({ optIn: true })
    const [esito] = await s.gestore.notificaTransizione(t(da, a))
    assertEquals([esito?.inApp, esito?.email], ['OK', 'OK'])
    assertEquals(s.inviate.length, 1)
    assertEquals([s.inviate[0]?.oggetto, s.inviate[0]?.testo], [OGGETTO_EMAIL, TESTO_EMAIL])
  })
}
