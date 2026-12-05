import { describe, expect, it } from 'vitest';
import {
  EventoTransizioneInvio,
  GestoreStatoSegnalazione,
} from '../../src/domain/GestoreStatoSegnalazione';
import {
  validaComposizioneSegnalazione,
  validaSingoloAllegato,
} from '../../src/domain/ValidatoreSegnalazione';
import {
  CodiceErroreInvio,
  DIMENSIONE_MAX_ALLEGATO_BYTES,
  StatoFlussoInvio,
  TipologiaSegnalazione,
  type AllegatoDiarioLocale,
  type EventoDiarioLocale,
} from '../../src/types/segnalazione';

function creaAllegato(
  override: Partial<AllegatoDiarioLocale> = {},
): AllegatoDiarioLocale {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    nomeFile: 'prova.pdf',
    mimeType: 'application/pdf',
    dimensioneBytes: 1024,
    contenutoBinario: new ArrayBuffer(16),
    ...override,
  };
}

describe('validatoreSegnalazione (RNF_U_02, SC_U_07, TF_INV_11, TF_INV_12)', () => {
  it('accetta un allegato esattamente al limite massimo di 50 MB', () => {
    const allegatoLimite = creaAllegato({
      dimensioneBytes: DIMENSIONE_MAX_ALLEGATO_BYTES,
    });
    const esito = validaSingoloAllegato(allegatoLimite);
    expect(esito.ok).toBe(true);
  });

  it('rifiuta un allegato oltre 50 MB indicando i limiti ammessi', () => {
    const allegatoTroppoGrande = creaAllegato({
      nomeFile: 'video_lungo.mp4',
      mimeType: 'video/mp4',
      dimensioneBytes: DIMENSIONE_MAX_ALLEGATO_BYTES + 1,
    });

    const esito = validaSingoloAllegato(allegatoTroppoGrande);
    expect(esito.ok).toBe(false);
    if (esito.ok) return;

    expect(esito.error.codice).toBe(CodiceErroreInvio.ALLEGATO_NON_CONFORME);
    expect(esito.error.messaggio).toContain('50 MB');
    expect(esito.error.dettagli?.dimensioneMaxBytes).toBe(
      DIMENSIONE_MAX_ALLEGATO_BYTES,
    );
  });

  it('rifiuta un formato MIME non ammesso (es. application/x-msdownload)', () => {
    const allegatoNonValido = creaAllegato({
      nomeFile: 'eseguibile.exe',
      mimeType: 'application/x-msdownload',
    });

    const esito = validaSingoloAllegato(allegatoNonValido);
    expect(esito.ok).toBe(false);
    if (esito.ok) return;

    expect(esito.error.codice).toBe(CodiceErroreInvio.ALLEGATO_NON_CONFORME);
    expect(esito.error.dettagli?.formatiAmmessi).toContain('application/pdf');
  });

  it('blocca tipologia mancante (TF_INV_11) e descrizione vuota o soli spazi (TF_INV_12)', () => {
    const eventoValido: EventoDiarioLocale = {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      dataOraEvento: '2026-11-12T09:00:00.000Z',
      luogo: 'Aula Magna',
      descrizione: 'Episodio annotato',
      allegati: [],
      giaSegnalato: false,
      aggiornatoIl: '2026-11-12T09:05:00.000Z',
    };

    const errTipologia = validaComposizioneSegnalazione(
      {
        tipologia: null,
        descrizione: 'Testo valido',
        eventiIds: [eventoValido.id],
        componenteAccademica: 'STUDENTE',
      },
      [eventoValido],
    );
    expect(errTipologia.ok).toBe(false);
    if (!errTipologia.ok) {
      expect(errTipologia.error.codice).toBe(
        CodiceErroreInvio.TIPOLOGIA_MANCANTE,
      );
    }

    const errDescrizione = validaComposizioneSegnalazione(
      {
        tipologia: TipologiaSegnalazione.MOBBING,
        descrizione: '   \n\t  ',
        eventiIds: [eventoValido.id],
        componenteAccademica: 'STUDENTE',
      },
      [eventoValido],
    );
    expect(errDescrizione.ok).toBe(false);
    if (!errDescrizione.ok) {
      expect(errDescrizione.error.codice).toBe(
        CodiceErroreInvio.DESCRIZIONE_VUOTA,
      );
    }
  });
});

describe('GestoreStatoSegnalazione (STD_01_Invio_Segnalazione)', () => {
  it('esegue il ciclo nominale fino allo stato terminale INVIATA registrando lo storico', () => {
    const sm = new GestoreStatoSegnalazione();
    expect(sm.stato).toBe(StatoFlussoInvio.COMPOSIZIONE);

    sm.transita(EventoTransizioneInvio.AVVIA_VALIDAZIONE);
    sm.transita(EventoTransizioneInvio.MOSTRA_RIEPILOGO);
    sm.transita(EventoTransizioneInvio.CONFERMA_E_CIFRA);
    sm.transita(EventoTransizioneInvio.AVVIA_INVIO_BACKEND);
    sm.completaConSuccesso('PHR-2026-00042');

    expect(sm.stato).toBe(StatoFlussoInvio.INVIATA);
    expect(sm.codicePratica).toBe('PHR-2026-00042');
    expect(sm.storicoTransizioni).toHaveLength(5);
  });

  it('impedisce transizioni illegali e ripristina COMPOSIZIONE su errore', () => {
    const sm = new GestoreStatoSegnalazione();
    expect(() => sm.transita(EventoTransizioneInvio.CONFERMA_INOLTRO)).toThrow();

    sm.transita(EventoTransizioneInvio.AVVIA_VALIDAZIONE);
    sm.transita(EventoTransizioneInvio.MOSTRA_RIEPILOGO);
    sm.transita(EventoTransizioneInvio.CONFERMA_E_CIFRA);
    sm.transita(EventoTransizioneInvio.AVVIA_INVIO_BACKEND);

    sm.fallisciERipristinaComposizione({
      codice: CodiceErroreInvio.ERRORE_RETE_O_SERVER,
      messaggio: 'Errore 503',
    });

    expect(sm.stato).toBe(StatoFlussoInvio.COMPOSIZIONE);
    expect(sm.errore?.codice).toBe(CodiceErroreInvio.ERRORE_RETE_O_SERVER);
  });
});