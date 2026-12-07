import { describe, expect, it } from 'vitest'
import {
  GestoreStatoSegnalazione,
  validaAllegatoSegnalazione,
  validaModuloSegnalazione,
} from '../../domain/gestoreStatoSegnalazione'
import {
  AllegatoNonConformeError,
  MAX_ALLEGATO_BYTES,
  TransizioneStatoNonValidaError,
  type DatiModuloSegnalazione,
} from '../../types/segnalazione'

function moduloValido(): DatiModuloSegnalazione {
  return {
    tipologia: 'MOLESTIE_MORALI_MOBBING',
    componenteAccademica: 'STUDENTE',
    titolo: 'Episodio in aula',
    descrizione: 'Descrizione dettagliata dei fatti accaduti durante il ricevimento.',
    eventiSelezionatiIds: ['evt-1'],
    allegatiAggiuntivi: [],
  }
}

describe('GestoreStatoSegnalazione — State Pattern (STD_01 / DPD)', () => {
  it('parte in stato BOZZA e consente salvataggio in bozza e invio a INVIATA', () => {
    const gestore = new GestoreStatoSegnalazione()
    expect(gestore.ottieniStatoCorrente()).toBe('BOZZA')
    expect(gestore.isSolaLettura()).toBe(false)

    expect(gestore.salvaBozza()).toBe('BOZZA')
    expect(gestore.inviaSegnalazione()).toBe('INVIATA')
    expect(gestore.ottieniStatoCorrente()).toBe('INVIATA')
  })

  it('percorre correttamente l’intero ciclo di vita fino a CHIUSA (sola lettura)', () => {
    const gestore = new GestoreStatoSegnalazione({ statoIniziale: 'INVIATA' })

    expect(gestore.prendiInCarico()).toBe('PRESA_IN_CARICO')
    expect(gestore.avviaLavorazione()).toBe('IN_LAVORAZIONE')
    expect(gestore.richiediIntegrazioni()).toBe('IN_ATTESA_INTEGRAZIONI')
    expect(gestore.inviaIntegrazioni()).toBe('IN_LAVORAZIONE')
    expect(gestore.chiudiPratica()).toBe('CHIUSA')
    expect(gestore.isSolaLettura()).toBe(true)

    expect(() => gestore.interrompiIter()).toThrow(TransizioneStatoNonValidaError)
    expect(() => gestore.richiediIntegrazioni()).toThrow(TransizioneStatoNonValidaError)
  })

  it('rende ARCHIVIATA in sola lettura dopo interrompiIter()', () => {
    const gestore = new GestoreStatoSegnalazione({ statoIniziale: 'INVIATA' })

    expect(gestore.interrompiIter()).toBe('ARCHIVIATA')
    expect(gestore.isSolaLettura()).toBe(true)
    expect(() => gestore.prendiInCarico()).toThrow(TransizioneStatoNonValidaError)
  })

  it('rifiuta transizioni non valide (es. chiudiPratica direttamente da BOZZA o INVIATA)', () => {
    const daBozza = new GestoreStatoSegnalazione({ statoIniziale: 'BOZZA' })
    expect(() => daBozza.chiudiPratica()).toThrow(TransizioneStatoNonValidaError)
    expect(() => daBozza.prendiInCarico()).toThrow(TransizioneStatoNonValidaError)

    const daInviata = new GestoreStatoSegnalazione({ statoIniziale: 'INVIATA' })
    expect(() => daInviata.salvaBozza()).toThrow(TransizioneStatoNonValidaError)
    expect(() => daInviata.inviaSegnalazione()).toThrow(TransizioneStatoNonValidaError)
  })

  it('consente eliminaBozza() solo in BOZZA e blocca operazioni successive', () => {
    const gestore = new GestoreStatoSegnalazione({ statoIniziale: 'BOZZA' })
    expect(gestore.eliminaBozza()).toBe(true)
    expect(gestore.isEliminata()).toBe(true)
    expect(() => gestore.inviaSegnalazione()).toThrow(TransizioneStatoNonValidaError)
  })
})

describe('Validazione modulo e allegati (UC_03 / SC_U_07)', () => {
  it('accetta un modulo completo e valido', () => {
    const esito = validaModuloSegnalazione(moduloValido())
    expect(esito.valido).toBe(true)
    expect(esito.erroriCampi).toEqual({})
    expect(esito.erroriAllegati).toEqual([])
  })

  it('rileva campi obbligatori mancanti o descrizione troppo corta', () => {
    const esito = validaModuloSegnalazione({
      tipologia: '',
      componenteAccademica: '',
      descrizione: 'breve',
      eventiSelezionatiIds: [],
      allegatiAggiuntivi: [],
    })

    expect(esito.valido).toBe(false)
    expect(esito.erroriCampi.tipologia).toBeDefined()
    expect(esito.erroriCampi.componenteAccademica).toBeDefined()
    expect(esito.erroriCampi.descrizione).toBeDefined()
  })

  it('accetta allegati conformi entro 50 MB', () => {
    expect(() =>
      validaAllegatoSegnalazione({
        id: 'a-1',
        nomeFile: 'prova.pdf',
        mimeType: 'application/pdf',
        dimensioneBytes: 1024 * 500,
      })
    ).not.toThrow()
  })

  it('rifiuta allegato oltre 50 MB (SC_U_07)', () => {
    expect(() =>
      validaAllegatoSegnalazione({
        id: 'a-big',
        nomeFile: 'video-enorme.mp4',
        mimeType: 'video/mp4',
        dimensioneBytes: MAX_ALLEGATO_BYTES + 1,
      })
    ).toThrow(AllegatoNonConformeError)
  })

  it('rifiuta allegato con formato MIME non consentito', () => {
    expect(() =>
      validaAllegatoSegnalazione({
        id: 'a-exe',
        nomeFile: 'script.exe',
        mimeType: 'application/x-msdownload',
        dimensioneBytes: 2048,
      })
    ).toThrow(AllegatoNonConformeError)
  })

  it('rifiuta allegato vuoto (0 byte)', () => {
    expect(() =>
      validaAllegatoSegnalazione({
        id: 'a-empty',
        nomeFile: 'vuoto.txt',
        mimeType: 'text/plain',
        dimensioneBytes: 0,
      })
    ).toThrow(AllegatoNonConformeError)
  })
})
