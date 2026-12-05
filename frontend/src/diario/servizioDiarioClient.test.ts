// @vitest-environment node
// Ambiente "node": Web Crypto (crypto.subtle) non è disponibile nell'ambiente jsdom di default.
import { beforeEach, describe, expect, it } from 'vitest'
import { codifica, cifra, decifra, decodifica, ErroreDecifratura, generaChiaveDiario } from './cripto'
import { ArchivioOfflineLocale } from './archivioOfflineLocale'
import { GestoreCifraturaClient } from './gestoreCifraturaClient'
import { ErroreDiario, ServizioDiarioClient } from './servizioDiarioClient'
import { GestoreBozze, RepositorioBozzeInMemoria } from './bozze'
import { ErroreChiaveNonDisponibile, ProviderChiaveInMemoria } from './providerChiave'
import { RepositorioDiarioInMemoria } from './repository'
import { CodaSincronizzazione } from './sincronizzazione'
import type { OperazioneSincronizzazione } from './sincronizzazione'
import type { NuovoEvento } from './tipi'

const evento = (sovrascrivi: Partial<NuovoEvento> = {}): NuovoEvento => ({
  data: '2026-11-10',
  ora: '14:30',
  luogo: 'Aula B3',
  descrizione: 'Testo riservato dell’evento',
  allegati: [],
  ...sovrascrivi,
})

describe('cifratura AES-256-GCM', () => {
  it('decifra ciò che ha cifrato', async () => {
    const chiave = await generaChiaveDiario()
    const busta = await cifra(chiave, codifica('ciao'), 'ctx')
    expect(decodifica(await decifra(chiave, busta, 'ctx'))).toBe('ciao')
  })

  it('usa un IV diverso a ogni cifratura', async () => {
    const chiave = await generaChiaveDiario()
    const a = await cifra(chiave, codifica('uguale'), 'ctx')
    const b = await cifra(chiave, codifica('uguale'), 'ctx')
    expect(a.iv).not.toEqual(b.iv)
    expect(a.testoCifrato).not.toEqual(b.testoCifrato)
  })

  it('rifiuta dati alterati', async () => {
    const chiave = await generaChiaveDiario()
    const busta = await cifra(chiave, codifica('ciao'), 'ctx')
    busta.testoCifrato[0] = (busta.testoCifrato[0] ?? 0) ^ 0xff
    await expect(decifra(chiave, busta, 'ctx')).rejects.toBeInstanceOf(ErroreDecifratura)
  })

  it('rifiuta una chiave diversa', async () => {
    const busta = await cifra(await generaChiaveDiario(), codifica('ciao'), 'ctx')
    await expect(decifra(await generaChiaveDiario(), busta, 'ctx')).rejects.toBeInstanceOf(
      ErroreDecifratura,
    )
  })

  it('rifiuta una busta usata con un contesto diverso', async () => {
    const chiave = await generaChiaveDiario()
    const busta = await cifra(chiave, codifica('ciao'), 'evento:1')
    await expect(decifra(chiave, busta, 'evento:2')).rejects.toBeInstanceOf(ErroreDecifratura)
  })
})

describe('ServizioDiarioClient', () => {
  let repository: RepositorioDiarioInMemoria
  let gestore: ServizioDiarioClient
  let contatore: number

  beforeEach(() => {
    repository = new RepositorioDiarioInMemoria()
    contatore = 0
    gestore = new ServizioDiarioClient({
      cifratura: new GestoreCifraturaClient(new ProviderChiaveInMemoria()),
      archivio: new ArchivioOfflineLocale(repository),
      generaId: () => `id-${++contatore}`,
    })
  })

  it('salva e rilegge un evento con allegato', async () => {
    const contenuto = new Uint8Array([1, 2, 3, 4])
    const id = await gestore.aggiungiEvento(
      evento({ allegati: [{ nomeFile: 'prova.png', formato: 'image/png', contenuto }] }),
    )
    const [letto] = await gestore.ottieniEventi()
    expect(letto?.id).toBe(id)
    expect(letto?.descrizione).toBe('Testo riservato dell’evento')
    expect(letto?.allegati[0]?.nomeFile).toBe('prova.png')
    expect(letto?.allegati[0]?.contenuto).toEqual(contenuto)
  })

  it('non conserva testi, nomi file o contenuti in chiaro (RF_GU_02)', async () => {
    const contenuto = codifica('CONTENUTO-SEGRETO')
    await gestore.aggiungiEvento(
      evento({ allegati: [{ nomeFile: 'segreto.pdf', formato: 'application/pdf', contenuto }] }),
    )
    const [salvato] = await repository.elenca()
    const tutto = JSON.stringify(salvato, (_chiave, valore: unknown) =>
      valore instanceof Uint8Array ? Array.from(valore) : valore,
    )
    expect(Object.keys(salvato ?? {}).sort()).toEqual(['allegati', 'busta', 'dataCreazione', 'id'])
    expect(tutto).not.toContain('riservato')
    expect(tutto).not.toContain('segreto.pdf')
    expect(tutto).not.toContain(JSON.stringify(Array.from(contenuto)).slice(1, -1))
  })

  it('restituisce gli eventi in ordine cronologico', async () => {
    await gestore.aggiungiEvento(evento({ data: '2026-11-12' }))
    await gestore.aggiungiEvento(evento({ data: '2026-11-01' }))
    const date = (await gestore.ottieniEventi()).map((e) => e.data)
    expect(date).toEqual(['2026-11-01', '2026-11-12'])
  })

  it('rifiuta un campo obbligatorio vuoto', async () => {
    await expect(gestore.aggiungiEvento(evento({ descrizione: '  ' }))).rejects.toMatchObject({
      codice: 'CAMPO_OBBLIGATORIO',
    })
  })

  it('rifiuta un formato non ammesso e un allegato troppo grande', async () => {
    const formato = evento({
      allegati: [{ nomeFile: 'a.exe', formato: 'application/x-msdownload', contenuto: new Uint8Array(1) }],
    })
    await expect(gestore.aggiungiEvento(formato)).rejects.toMatchObject({ codice: 'FORMATO_NON_AMMESSO' })

    const piccolo = new ServizioDiarioClient({
      cifratura: new GestoreCifraturaClient(new ProviderChiaveInMemoria()),
      archivio: new ArchivioOfflineLocale(repository),
      limitiAllegato: { dimensioneMaxByte: 2, formatiAmmessi: ['image/png'] },
    })
    const grande = evento({
      allegati: [{ nomeFile: 'a.png', formato: 'image/png', contenuto: new Uint8Array(3) }],
    })
    await expect(piccolo.aggiungiEvento(grande)).rejects.toMatchObject({
      codice: 'ALLEGATO_TROPPO_GRANDE',
    })
    expect(await repository.elenca()).toHaveLength(0)
  })

  it('modifica e rimuove un evento modificabile', async () => {
    const id = await gestore.aggiungiEvento(evento())
    await gestore.modificaEvento(id, evento({ luogo: 'Laboratorio' }))
    expect((await gestore.ottieniEventi())[0]?.luogo).toBe('Laboratorio')
    await gestore.rimuoviEvento(id)
    expect(await gestore.ottieniEventi()).toHaveLength(0)
  })

  it('non modifica né rimuove un evento già incluso in una segnalazione (RF_GU_03)', async () => {
    const bloccato = new ServizioDiarioClient({
      cifratura: new GestoreCifraturaClient(new ProviderChiaveInMemoria()),
      archivio: new ArchivioOfflineLocale(repository),
      eventoModificabile: () => Promise.resolve(false),
    })
    const id = await bloccato.aggiungiEvento(evento())
    await expect(bloccato.modificaEvento(id, evento())).rejects.toMatchObject({
      codice: 'EVENTO_NON_MODIFICABILE',
    })
    await expect(bloccato.rimuoviEvento(id)).rejects.toBeInstanceOf(ErroreDiario)
  })

  it('segnala un evento inesistente', async () => {
    await expect(gestore.rimuoviEvento('non-esiste')).rejects.toMatchObject({
      codice: 'EVENTO_NON_TROVATO',
    })
  })
})

describe('edge case della issue #89', () => {
  const allegato = (nome: string, byte: number) => ({
    nomeFile: nome,
    formato: 'image/png',
    contenuto: new Uint8Array(32).fill(byte),
  })

  it('gestisce allegati multipli', async () => {
    const gestore = new ServizioDiarioClient({
      cifratura: new GestoreCifraturaClient(new ProviderChiaveInMemoria()),
      archivio: new ArchivioOfflineLocale(new RepositorioDiarioInMemoria()),
    })
    await gestore.aggiungiEvento(
      evento({ allegati: [allegato('a.png', 1), allegato('b.png', 2), allegato('c.png', 3)] }),
    )
    const [letto] = await gestore.ottieniEventi()
    expect(letto?.allegati.map((a) => a.nomeFile)).toEqual(['a.png', 'b.png', 'c.png'])
    expect(letto?.allegati.map((a) => a.contenuto[0])).toEqual([1, 2, 3])
  })

  it('con chiave mancante non salva nulla e non ripiega sul chiaro', async () => {
    const repository = new RepositorioDiarioInMemoria()
    const inviate: OperazioneSincronizzazione[] = []
    const gestore = new ServizioDiarioClient({
      cifratura: new GestoreCifraturaClient({ ottieniChiave: () => Promise.reject(new ErroreChiaveNonDisponibile()) }),
      archivio: new ArchivioOfflineLocale(repository, new CodaSincronizzazione({ invia: (op) => Promise.resolve(void inviate.push(op)) }, () => true)),
    })
    await expect(gestore.aggiungiEvento(evento())).rejects.toBeInstanceOf(ErroreChiaveNonDisponibile)
    expect(await repository.elenca()).toHaveLength(0)
    expect(inviate).toHaveLength(0)
  })

  it('accoda offline e sincronizza alla riconnessione, solo con dati cifrati', async () => {
    let online = false
    const inviate: OperazioneSincronizzazione[] = []
    const coda = new CodaSincronizzazione({ invia: (op) => Promise.resolve(void inviate.push(op)) }, () => online)
    const gestore = new ServizioDiarioClient({
      cifratura: new GestoreCifraturaClient(new ProviderChiaveInMemoria()),
      archivio: new ArchivioOfflineLocale(new RepositorioDiarioInMemoria(), coda),
    })
    await gestore.aggiungiEvento(evento())
    await gestore.aggiungiEvento(evento({ data: '2026-11-11' }))
    expect(coda.inAttesa).toBe(2)
    expect(inviate).toHaveLength(0)

    online = true
    await coda.svuota()
    expect(coda.inAttesa).toBe(0)
    expect(inviate.map((op) => op.tipo)).toEqual(['salva', 'salva'])
    const testo = JSON.stringify(inviate, (_chiave, valore: unknown) =>
      valore instanceof Uint8Array ? Array.from(valore) : valore,
    )
    expect(testo).not.toContain('riservato')
  })

  it('mantiene in coda le operazioni se il server non risponde', async () => {
    const coda = new CodaSincronizzazione({ invia: () => Promise.reject(new Error('rete')) }, () => true)
    const gestore = new ServizioDiarioClient({
      cifratura: new GestoreCifraturaClient(new ProviderChiaveInMemoria()),
      archivio: new ArchivioOfflineLocale(new RepositorioDiarioInMemoria(), coda),
    })
    await gestore.aggiungiEvento(evento())
    expect(coda.inAttesa).toBe(1)
  })

  it('cifra le bozze di segnalazione (UC_03)', async () => {
    const repository = new RepositorioBozzeInMemoria()
    const bozze = new GestoreBozze({ provider: new ProviderChiaveInMemoria(), repository })
    const id = await bozze.salvaBozza({
      tipologia: 'mobbing',
      descrizione: 'Bozza riservata',
      idEventi: ['e1', 'e2'],
    })
    const [salvata] = await repository.elenca()
    const testo = JSON.stringify(salvata, (_chiave, valore: unknown) =>
      valore instanceof Uint8Array ? Array.from(valore) : valore,
    )
    expect(testo).not.toContain('riservata')
    expect(testo).not.toContain('mobbing')

    const [letta] = await bozze.ottieniBozze()
    expect(letta).toMatchObject({ id, tipologia: 'mobbing', idEventi: ['e1', 'e2'] })

    await bozze.eliminaBozza(id)
    expect(await bozze.ottieniBozze()).toHaveLength(0)
  })
})
