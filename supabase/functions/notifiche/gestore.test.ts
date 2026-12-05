// `deno test supabase/functions/`
import { assertEquals, assertRejects } from 'jsr:@std/assert'
import { ErroreNotifica, GestoreNotifiche, RepositoryNotificheInMemoria, type StatoPratica } from '../_shared/notifiche.ts'

const fisso = () => new Date('2026-12-04T10:00:00Z')
const nuovo = () => {
  const repo = new RepositoryNotificheInMemoria()
  return { repo, gestore: new GestoreNotifiche(repo, fisso) }
}

for (const stato of ['PRESA_IN_CARICO', 'IN_LAVORAZIONE', 'IN_ATTESA_INTEGRAZIONI', 'CHIUSA'] as StatoPratica[]) {
  Deno.test(`notifica l'utente su ${stato}`, async () => {
    const { repo, gestore } = nuovo()
    const n = await gestore.notificaCambioStato('u1', stato)
    assertEquals(n?.idDestinatario, 'u1')
    assertEquals(n?.letta, false)
    assertEquals(repo.salvate.length, 1)
  })
}

for (const stato of ['INVIATA', 'ARCHIVIATA'] as StatoPratica[]) {
  Deno.test(`nessuna notifica utente su ${stato} (da confermare per ARCHIVIATA)`, async () => {
    const { repo, gestore } = nuovo()
    assertEquals(await gestore.notificaCambioStato('u1', stato), null)
    assertEquals(repo.salvate.length, 0)
  })
}

Deno.test('il messaggio è generico: nessun dato della pratica', async () => {
  const { gestore } = nuovo()
  const n = await gestore.notificaCambioStato('u1', 'CHIUSA')
  assertEquals(/\d|esito|nota/i.test(n!.messaggioGenerico), false)
})

Deno.test('destinatario mancante → ErroreNotifica', async () => {
  const { gestore } = nuovo()
  await assertRejects(() => gestore.notificaCambioStato('', 'CHIUSA'), ErroreNotifica)
})

Deno.test('errore del repository → ErroreNotifica con causa', async () => {
  const gestore = new GestoreNotifiche({ salva: () => Promise.reject(new Error('db giù')) }, fisso)
  await assertRejects(() => gestore.notificaCambioStato('u1', 'CHIUSA'), ErroreNotifica)
})
