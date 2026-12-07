import { describe, expect, it, vi } from 'vitest'
import {
  GestoreSegnalazione,
  INFORMATIVA_PRIVACY_INVIO,
  type DipendenzeGestoreSegnalazione,
} from '../../services/gestoreSegnalazione'
import {
  AllegatoNonConformeError,
  ErroreValidazioneSegnalazioneError,
  EventiDiarioRimossiError,
  InvioSegnalazioneFallitoError,
  MAX_ALLEGATO_BYTES,
  type AllegatoSegnalazioneInput,
  type CaricatoreAllegatiE2EEPort,
  type CifratoreE2EEPort,
  type DatiModuloSegnalazione,
  type EventoDiarioSelezionabile,
  type LettoreDiarioPort,
  type ArchivioBozzePort,
  type RichiestaInvioRemoto,
  type TrasportoInvioSegnalazionePort,
} from '../../types/segnalazione'

const CHIAVE_PUBBLICA_FAKE = {} as CryptoKey
const ID_UTENTE = '10000000-0000-4000-8000-000000000001'
const ID_EVENTO_1 = 'eeeeeeee-eeee-4eee-8eee-000000000001'
const ID_ALLEGATO_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001'
const ID_BOZZA_1 = '44444444-4444-4444-8444-000000000001'

function creaEventoFake(id = ID_EVENTO_1): EventoDiarioSelezionabile {
  return {
    id,
    dataEvento: '2026-12-06',
    oraEvento: '10:30',
    titolo: 'Episodio in dipartimento',
    luogo: 'Edificio F',
    descrizione: 'Descrizione cifrata decodificata in memoria.',
    allegati: [
      {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001',
        nomeFile: 'nota-diario.pdf',
        mimeType: 'application/pdf',
        dimensioneBytes: 1200,
        storagePath: `${ID_UTENTE}/bbbbbbbb-bbbb-4bbb-8bbb-000000000001.enc`,
        ivContenuto: 'MTIzNDU2Nzg5MDEy',
      },
    ],
  }
}

function creaAllegatoInput(
  override: Partial<AllegatoSegnalazioneInput> = {}
): AllegatoSegnalazioneInput {
  const contenuto = new Uint8Array([1, 2, 3, 4, 5])
  return {
    id: ID_ALLEGATO_1,
    nomeFile: 'prova.pdf',
    mimeType: 'application/pdf',
    dimensioneBytes: contenuto.byteLength,
    file: new Blob([contenuto], { type: 'application/pdf' }),
    ...override,
  }
}

function creaModuloValido(
  override: Partial<DatiModuloSegnalazione> = {}
): DatiModuloSegnalazione {
  return {
    idBozza: ID_BOZZA_1,
    tipologia: 'MOLESTIE_MORALI_MOBBING',
    componenteAccademica: 'STUDENTE',
    titolo: 'Segnalazione episodio',
    descrizione: 'Descrizione dettagliata dei fatti accaduti durante il ricevimento.',
    eventiSelezionatiIds: [ID_EVENTO_1],
    allegatiAggiuntivi: [creaAllegatoInput()],
    ...override,
  }
}

function creaDipendenzeFake(): {
  dipendenze: DipendenzeGestoreSegnalazione
  spie: {
    cifraE2EE: ReturnType<typeof vi.fn>
    cifraECaricaAllegato: ReturnType<typeof vi.fn>
    ottieniEventiPerIds: ReturnType<typeof vi.fn>
    salvaBozzaLocale: ReturnType<typeof vi.fn>
    eliminaBozzaLocale: ReturnType<typeof vi.fn>
    invia: ReturnType<typeof vi.fn>
  }
} {
  const cifraE2EE = vi.fn<CifratoreE2EEPort['cifraE2EE']>(async () => ({
    payload_cifrato: 'Y2lwaGVydGV4dF9lMmVl',
    iv: 'MTIzNDU2Nzg5MDEy',
    versione_algoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
    dek_cifrata_cdf: 'ZGVrX3dyYXBwZWRfY2Rm',
    dek_cifrata_utente: 'ZGVrX3dyYXBwZWRfdXRlbnRl',
    iv_dek_utente: 'MjM0NTY3ODkwMTIz',
    key_version_id: 'cdf-key-2026-v1',
  }))

  const cifraECaricaAllegato = vi.fn<CaricatoreAllegatiE2EEPort['cifraECaricaAllegato']>(
    async (input) => ({
      id: input.allegato.id,
      bucket: 'allegati-segnalazioni',
      storagePath: `${input.idUtente}/${input.allegato.id}.enc`,
      iv: 'MTIzNDU2Nzg5MDEy',
      versioneAlgoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
      dekCifrataCdf: 'ZGVrX2FsbGVnYXRvX2NkZg==',
      dekCifrataUtente: 'ZGVrX2FsbGVnYXRvX3V0ZW50ZQ==',
      ivDekUtente: 'MjM0NTY3ODkwMTIz',
      keyVersionId: input.keyVersionId,
      dimensioneBytes: input.allegato.dimensioneBytes,
    })
  )

  const ottieniEventiPerIds = vi.fn<LettoreDiarioPort['ottieniEventiPerIds']>(async () => [
    creaEventoFake(),
  ])

  const salvaBozzaLocale = vi.fn<ArchivioBozzePort['salvaBozzaLocale']>(async () => ({
    idBozza: '55555555-5555-4555-8555-000000000001',
    salvataIl: '2026-12-07T18:00:00.000Z',
  }))

  const eliminaBozzaLocale = vi.fn<ArchivioBozzePort['eliminaBozzaLocale']>(async () => {})

  const invia = vi.fn<TrasportoInvioSegnalazionePort['invia']>(async () => ({
    idSegnalazione: '11111111-1111-4111-8111-000000000001',
    idPratica: '22222222-2222-4222-8222-000000000001',
    codicePratica: 'PH-2026-TEST01',
    stato: 'INVIATA',
    dataInvio: '2026-12-07T18:01:00.000Z',
  }))

  return {
    dipendenze: {
      cifratore: { cifraE2EE },
      caricatoreAllegati: { cifraECaricaAllegato },
      lettoreDiario: { ottieniEventiPerIds },
      archivioBozze: { salvaBozzaLocale, eliminaBozzaLocale },
      trasporto: { invia },
    },
    spie: {
      cifraE2EE,
      cifraECaricaAllegato,
      ottieniEventiPerIds,
      salvaBozzaLocale,
      eliminaBozzaLocale,
      invia,
    },
  }
}

describe('GestoreSegnalazione — orchestrazione RF_GU_05 / UC_03 / FT_04', () => {
  it('preparaRiepilogo verifica eventi presenti e calcola il conteggio allegati + informativa', async () => {
    const { dipendenze } = creaDipendenzeFake()
    const gestore = new GestoreSegnalazione(dipendenze)

    const riepilogo = await gestore.preparaRiepilogo({
      idUtente: ID_UTENTE,
      modulo: creaModuloValido(),
    })

    expect(riepilogo.numeroEventiDiario).toBe(1)
    expect(riepilogo.numeroAllegatiTotali).toBe(2) // 1 da evento diario + 1 aggiuntivo
    expect(riepilogo.informativaPrivacy).toBe(INFORMATIVA_PRIVACY_INVIO)
  })

  it('salvaBozza delega all’archivio locale senza invocare il trasporto remoto', async () => {
    const { dipendenze, spie } = creaDipendenzeFake()
    const gestore = new GestoreSegnalazione(dipendenze)

    const bozza = await gestore.salvaBozza({
      idUtente: ID_UTENTE,
      modulo: creaModuloValido(),
    })

    expect(bozza.idBozza).toBe('55555555-5555-4555-8555-000000000001')
    expect(spie.salvaBozzaLocale).toHaveBeenCalledTimes(1)
    expect(spie.invia).not.toHaveBeenCalled()
  })

  it('inviaSegnalazione cifra e carica gli allegati, include i riferimenti nella richiesta ed elimina la bozza', async () => {
    const { dipendenze, spie } = creaDipendenzeFake()
    const gestore = new GestoreSegnalazione(dipendenze)
    const modulo = creaModuloValido()

    const esito = await gestore.inviaSegnalazione({
      idUtente: ID_UTENTE,
      modulo,
      chiavePubblicaCDF: CHIAVE_PUBBLICA_FAKE,
      keyVersionId: 'cdf-key-2026-v1',
    })

    expect(esito.codicePratica).toBe('PH-2026-TEST01')
    expect(esito.bozzaEliminata).toBe(true)

    // Allegato binario cifrato e caricato tramite porta dedicata
    expect(spie.cifraECaricaAllegato).toHaveBeenCalledTimes(1)
    expect(spie.cifraECaricaAllegato).toHaveBeenCalledWith(
      expect.objectContaining({
        idUtente: ID_UTENTE,
        keyVersionId: 'cdf-key-2026-v1',
      })
    )

    // Il payload E2EE contiene il riferimento opaco + metadati cifrati dell'allegato
    const inputCifratura = spie.cifraE2EE.mock.calls[0]?.[0]
    const contenutoDecodificato = JSON.parse(inputCifratura.dati)
    expect(contenutoDecodificato.allegatiAggiuntivi).toHaveLength(1)
    expect(contenutoDecodificato.allegatiAggiuntivi[0]).toMatchObject({
      id: ID_ALLEGATO_1,
      nomeFile: 'prova.pdf',
      bucket: 'allegati-segnalazioni',
      storagePath: `${ID_UTENTE}/${ID_ALLEGATO_1}.enc`,
    })

    // La richiesta remota contiene SOLO riferimenti opachi (nessun nomeFile o mimeType in chiaro)
    const richiestaRemota = spie.invia.mock.calls[0]?.[0] as RichiestaInvioRemoto
    expect(richiestaRemota.numeroAllegati).toBe(2)
    expect(richiestaRemota.allegatiRiferimenti).toHaveLength(1)
    expect(richiestaRemota.allegatiRiferimenti?.[0]).toMatchObject({
      id: ID_ALLEGATO_1,
      bucket: 'allegati-segnalazioni',
      storagePath: `${ID_UTENTE}/${ID_ALLEGATO_1}.enc`,
    })
    expect('nomeFile' in (richiestaRemota.allegatiRiferimenti?.[0] ?? {})).toBe(false)
    expect('mimeType' in (richiestaRemota.allegatiRiferimenti?.[0] ?? {})).toBe(false)

    // Bozza locale eliminata dopo il successo
    expect(spie.eliminaBozzaLocale).toHaveBeenCalledWith({
      idUtente: ID_UTENTE,
      idBozza: ID_BOZZA_1,
    })
  })

  it('salva la bozza locale come fallback se il trasporto remoto fallisce', async () => {
    const { dipendenze, spie } = creaDipendenzeFake()
    spie.invia.mockRejectedValueOnce(new Error('Rete assente'))
    const gestore = new GestoreSegnalazione(dipendenze)

    await expect(
      gestore.inviaSegnalazione({
        idUtente: ID_UTENTE,
        modulo: creaModuloValido(),
        chiavePubblicaCDF: CHIAVE_PUBBLICA_FAKE,
        keyVersionId: 'cdf-key-2026-v1',
      })
    ).rejects.toMatchObject({
      name: 'InvioSegnalazioneFallitoError',
      bozzaSalvata: true,
      idBozza: '55555555-5555-4555-8555-000000000001',
    })

    expect(spie.salvaBozzaLocale).toHaveBeenCalledTimes(1)
    expect(spie.eliminaBozzaLocale).not.toHaveBeenCalled()
  })

  it('salva la bozza locale come fallback se fallisce il caricamento cifrato dell’allegato', async () => {
    const { dipendenze, spie } = creaDipendenzeFake()
    spie.cifraECaricaAllegato.mockRejectedValueOnce(new Error('Storage non raggiungibile'))
    const gestore = new GestoreSegnalazione(dipendenze)

    const errore = await gestore
      .inviaSegnalazione({
        idUtente: ID_UTENTE,
        modulo: creaModuloValido(),
        chiavePubblicaCDF: CHIAVE_PUBBLICA_FAKE,
        keyVersionId: 'cdf-key-2026-v1',
      })
      .catch((e) => e)

    expect(errore).toBeInstanceOf(InvioSegnalazioneFallitoError)
    expect(errore.bozzaSalvata).toBe(true)
    expect(spie.invia).not.toHaveBeenCalled()
  })

  it('lancia EventiDiarioRimossiError se un evento selezionato è stato rimosso dal diario', async () => {
    const { dipendenze, spie } = creaDipendenzeFake()
    const idEventoRimosso = 'eeeeeeee-eeee-4eee-8eee-000000000099'
    spie.ottieniEventiPerIds.mockResolvedValueOnce([creaEventoFake(ID_EVENTO_1)])
    const gestore = new GestoreSegnalazione(dipendenze)

    const errore = await gestore
      .inviaSegnalazione({
        idUtente: ID_UTENTE,
        modulo: creaModuloValido({
          eventiSelezionatiIds: [ID_EVENTO_1, idEventoRimosso],
        }),
        chiavePubblicaCDF: CHIAVE_PUBBLICA_FAKE,
        keyVersionId: 'cdf-key-2026-v1',
      })
      .catch((e) => e)

    expect(errore).toBeInstanceOf(EventiDiarioRimossiError)
    expect(errore).toMatchObject({
      eventiRimossiIds: [idEventoRimosso],
      eventiResiduiIds: [ID_EVENTO_1],
    })

    expect(spie.cifraECaricaAllegato).not.toHaveBeenCalled()
    expect(spie.invia).not.toHaveBeenCalled()
  })

  it('rifiuta allegato non conforme (> 50 MB) prima di cifrare o inviare', async () => {
    const { dipendenze, spie } = creaDipendenzeFake()
    const gestore = new GestoreSegnalazione(dipendenze)

    await expect(
      gestore.inviaSegnalazione({
        idUtente: ID_UTENTE,
        modulo: creaModuloValido({
          allegatiAggiuntivi: [
            creaAllegatoInput({
              dimensioneBytes: MAX_ALLEGATO_BYTES + 1,
            }),
          ],
        }),
        chiavePubblicaCDF: CHIAVE_PUBBLICA_FAKE,
        keyVersionId: 'cdf-key-2026-v1',
      })
    ).rejects.toBeInstanceOf(AllegatoNonConformeError)

    expect(spie.cifraECaricaAllegato).not.toHaveBeenCalled()
    expect(spie.invia).not.toHaveBeenCalled()
  })

  it('rifiuta allegato aggiuntivo privo del contenuto binario Blob in fase di invio', async () => {
    const { dipendenze, spie } = creaDipendenzeFake()
    const gestore = new GestoreSegnalazione(dipendenze)

    await expect(
      gestore.inviaSegnalazione({
        idUtente: ID_UTENTE,
        modulo: creaModuloValido({
          allegatiAggiuntivi: [
            {
              id: ID_ALLEGATO_1,
              nomeFile: 'solo-metadati.pdf',
              mimeType: 'application/pdf',
              dimensioneBytes: 1024,
            },
          ],
        }),
        chiavePubblicaCDF: CHIAVE_PUBBLICA_FAKE,
        keyVersionId: 'cdf-key-2026-v1',
      })
    ).rejects.toMatchObject({
      name: 'AllegatoNonConformeError',
      motivo: 'FILE_MANCANTE',
    })

    expect(spie.cifraECaricaAllegato).not.toHaveBeenCalled()
  })

  it('lancia ErroreValidazioneSegnalazioneError se mancano campi obbligatori', async () => {
    const { dipendenze, spie } = creaDipendenzeFake()
    const gestore = new GestoreSegnalazione(dipendenze)

    await expect(
      gestore.inviaSegnalazione({
        idUtente: ID_UTENTE,
        modulo: creaModuloValido({
          tipologia: '',
          descrizione: 'corta',
        }),
        chiavePubblicaCDF: CHIAVE_PUBBLICA_FAKE,
        keyVersionId: 'cdf-key-2026-v1',
      })
    ).rejects.toBeInstanceOf(ErroreValidazioneSegnalazioneError)

    expect(spie.ottieniEventiPerIds).not.toHaveBeenCalled()
  })
})
