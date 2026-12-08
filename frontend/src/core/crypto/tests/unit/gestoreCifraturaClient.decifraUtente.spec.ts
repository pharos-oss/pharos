import { beforeAll, describe, expect, it } from 'vitest'
import {
  ChiaveDiarioNonDisponibileError,
  ErroreCifraturaClient,
  ErroreDecifraturaError,
  GestoreCifraturaClient,
  type BundleChiaveDiario,
} from '../../gestoreCifraturaClient'

const PASSPHRASE = 'passphrase-di-test-1'
const subtle = globalThis.crypto.subtle

let bundle: BundleChiaveDiario
let chiavePubblicaCdf: CryptoKey

beforeAll(async () => {
  const risultato = await new GestoreCifraturaClient().inizializzaChiaveDiario({
    passphrase: PASSPHRASE,
  })
  bundle = risultato.bundle
  const coppia = await subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['wrapKey', 'unwrapKey']
  )
  chiavePubblicaCdf = coppia.publicKey
}, 30_000)

async function gestoreSbloccato(): Promise<GestoreCifraturaClient> {
  const gestore = new GestoreCifraturaClient()
  await gestore.sbloccaConPassphrase({ passphrase: PASSPHRASE, bundle })
  return gestore
}

describe('GestoreCifraturaClient.decifraE2EEUtente (RF_GU_06 — note visibili del CDF)', () => {
  it('TC-UNIT-110.01 — decifra con la copia utente della DEK_Pratica (round-trip con cifraE2EE)', async () => {
    const gestore = await gestoreSbloccato()
    const cifrato = await gestore.cifraE2EE({
      dati: 'Colloquio conoscitivo fissato per il 20/11 alle ore 10:00.',
      chiavePubblicaCDF: chiavePubblicaCdf,
      keyVersionId: 'k1',
    })

    const testo = await gestore.decifraE2EEUtente({
      payload_cifrato: cifrato.payload_cifrato,
      iv: cifrato.iv,
      dek_cifrata_utente: cifrato.dek_cifrata_utente!,
      iv_dek_utente: cifrato.iv_dek_utente!,
    })

    expect(testo).toBe('Colloquio conoscitivo fissato per il 20/11 alle ore 10:00.')
  })

  it('TC-UNIT-110.02 — richiede il diario sbloccato', async () => {
    await expect(
      new GestoreCifraturaClient().decifraE2EEUtente({
        payload_cifrato: 'AAAA',
        iv: 'AAAAAAAAAAAAAAAA',
        dek_cifrata_utente: 'AAAA',
        iv_dek_utente: 'AAAAAAAAAAAAAAAA',
      })
    ).rejects.toBeInstanceOf(ChiaveDiarioNonDisponibileError)
  })

  it('TC-UNIT-110.03 — rileva la manomissione del payload cifrato', async () => {
    const gestore = await gestoreSbloccato()
    const cifrato = await gestore.cifraE2EE({
      dati: 'nota',
      chiavePubblicaCDF: chiavePubblicaCdf,
      keyVersionId: 'k1',
    })
    const manomesso = cifrato.payload_cifrato.startsWith('A')
      ? `B${cifrato.payload_cifrato.slice(1)}`
      : `A${cifrato.payload_cifrato.slice(1)}`

    await expect(
      gestore.decifraE2EEUtente({
        payload_cifrato: manomesso,
        iv: cifrato.iv,
        dek_cifrata_utente: cifrato.dek_cifrata_utente!,
        iv_dek_utente: cifrato.iv_dek_utente!,
      })
    ).rejects.toBeInstanceOf(ErroreDecifraturaError)
  })

  it('TC-UNIT-110.04 — fallisce con un diario diverso da quello che ha wrappato la DEK', async () => {
    const proprietario = await gestoreSbloccato()
    const cifrato = await proprietario.cifraE2EE({
      dati: 'nota',
      chiavePubblicaCDF: chiavePubblicaCdf,
      keyVersionId: 'k1',
    })

    const altro = new GestoreCifraturaClient()
    const altroBundle = (await altro.inizializzaChiaveDiario({ passphrase: PASSPHRASE })).bundle
    await altro.sbloccaConPassphrase({ passphrase: PASSPHRASE, bundle: altroBundle })

    await expect(
      altro.decifraE2EEUtente({
        payload_cifrato: cifrato.payload_cifrato,
        iv: cifrato.iv,
        dek_cifrata_utente: cifrato.dek_cifrata_utente!,
        iv_dek_utente: cifrato.iv_dek_utente!,
      })
    ).rejects.toBeInstanceOf(ErroreDecifraturaError)
  }, 30_000)

  it('TC-UNIT-110.05 — rifiuta un IV di lunghezza non valida', async () => {
    const gestore = await gestoreSbloccato()
    await expect(
      gestore.decifraE2EEUtente({
        payload_cifrato: 'AAAA',
        iv: 'AAAA',
        dek_cifrata_utente: 'AAAA',
        iv_dek_utente: 'AAAAAAAAAAAAAAAA',
      })
    ).rejects.toBeInstanceOf(ErroreCifraturaClient)
  })
})
