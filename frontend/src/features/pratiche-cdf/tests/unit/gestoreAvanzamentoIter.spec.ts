import { describe, expect, it, vi } from 'vitest';
import {
  GestoreAvanzamentoIter,
  type ClientEdgeAvanzamento,
} from '../../services/gestoreAvanzamentoIter';
import { ErroreCrittografiaHsm } from '../../services/ServizioHSMKeystoreLocale';
import { ErroreAvanzamentoIter, type RispostaAggiornamentoDTO } from '../../types/avanzamento';
import type { IServizioHSM, StatoPraticaCodice } from '../../types/pratica';

// happy-dom non espone WebSocket: si isola il client Supabase reale nei test.
vi.mock('../../../../core/supabase/client', () => ({ getSupabaseClient: vi.fn(), supabase: null }));

const risposta = (override: Partial<RispostaAggiornamentoDTO> = {}): RispostaAggiornamentoDTO => ({
  idPratica: 'p-1',
  codicePratica: 'PH-2026-0001',
  statoPrecedente: 'PRESA_IN_CARICO',
  statoCorrente: 'IN_LAVORAZIONE',
  idTransizione: 't-1',
  idNota: 'n-1',
  auditId: 5,
  dataAggiornamento: '2026-12-11T10:00:00Z',
  notificaInviata: true,
  ...override,
});

const pratica = (stato: StatoPraticaCodice = 'PRESA_IN_CARICO') => ({
  id: 'p-1',
  statoCorrente: stato,
  dekCifrataCdf: 'ZGVr',
  keyVersionId: 'cdf-key-v1',
});

async function crea(esito: () => Promise<RispostaAggiornamentoDTO> = async () => risposta()) {
  const chiave = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const invocaPost = vi.fn(esito) as unknown as ClientEdgeAvanzamento['invocaPost'] & ReturnType<typeof vi.fn>;
  const unwrapDekPratica = vi.fn().mockResolvedValue(chiave);
  const gestore = new GestoreAvanzamentoIter(
    { invocaPost },
    { unwrapDekPratica } as unknown as IServizioHSM,
  );
  return { gestore, invocaPost, unwrapDekPratica };
}

describe('GestoreAvanzamentoIter (RF_GCDF_04)', () => {
  it('TC-UNIT-204.05 — aggiorna lo stato con una nota: cifra il testo e non lo invia in chiaro', async () => {
    const { gestore, invocaPost, unwrapDekPratica } = await crea();
    const esito = await gestore.aggiorna(pratica(), {
      nuovoStato: 'IN_LAVORAZIONE',
      nota: { testo: '  Colloquio il 20/11 alle 10:00  ', visibileUtente: true },
    });

    const [funzione, corpo] = (invocaPost as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(funzione).toBe('pratica-aggiorna-stato');
    expect(corpo).toMatchObject({ idPratica: 'p-1', nuovoStato: 'IN_LAVORAZIONE', nota: { visibileUtente: true } });
    expect(corpo.nota.iv).toHaveLength(16);
    expect(JSON.stringify(corpo)).not.toContain('Colloquio');
    expect(unwrapDekPratica).toHaveBeenCalledWith({ dekCifrataBase64: 'ZGVr', keyVersionId: 'cdf-key-v1' });
    expect(esito.nota).toEqual({
      id: 'n-1',
      testo: 'Colloquio il 20/11 alle 10:00',
      visibileUtente: true,
      dataInserimento: '2026-12-11T10:00:00Z',
    });
  });

  it('TC-UNIT-204.06 — con il solo cambio di stato non invia nota e non usa la chiave', async () => {
    const { gestore, invocaPost, unwrapDekPratica } = await crea(async () => risposta({ idNota: null }));
    const esito = await gestore.aggiorna(pratica(), { nuovoStato: 'IN_LAVORAZIONE' });

    expect((invocaPost as ReturnType<typeof vi.fn>).mock.calls[0][1]).toEqual({
      idPratica: 'p-1',
      nuovoStato: 'IN_LAVORAZIONE',
    });
    expect(unwrapDekPratica).not.toHaveBeenCalled();
    expect(esito.nota).toBeNull();
  });

  it('TC-UNIT-204.07 — la richiesta di integrazioni senza nota o con nota riservata è rifiutata senza rete', async () => {
    const { gestore, invocaPost } = await crea();
    for (const nota of [undefined, { testo: 'Serve la copia dei messaggi', visibileUtente: false }]) {
      await expect(
        gestore.aggiorna(pratica(), { nuovoStato: 'IN_ATTESA_INTEGRAZIONI', nota }),
      ).rejects.toMatchObject({ codice: 'NOTA_NON_VALIDA' });
    }
    expect(invocaPost).not.toHaveBeenCalled();
  });

  it('TC-UNIT-204.08 — con la sola nota riservata non invia lo stato', async () => {
    const { gestore, invocaPost } = await crea(async () => risposta({ idTransizione: null }));
    await gestore.aggiorna(pratica('IN_LAVORAZIONE'), { nota: { testo: 'Appunto interno', visibileUtente: false } });
    const corpo = (invocaPost as ReturnType<typeof vi.fn>).mock.calls[0][1];
    expect(corpo.nuovoStato).toBeUndefined();
    expect(corpo.nota.visibileUtente).toBe(false);
  });

  it('TC-UNIT-204.09 — rifiuta senza rete una pratica non ancora presa in carico o in sola lettura', async () => {
    const { gestore, invocaPost } = await crea();
    await expect(gestore.aggiorna(pratica('INVIATA'), { nuovoStato: 'IN_LAVORAZIONE' })).rejects.toMatchObject({
      codice: 'PRATICA_NON_PRESA_IN_CARICO',
    });
    for (const stato of ['ARCHIVIATA', 'CHIUSA'] as const) {
      await expect(
        gestore.aggiorna(pratica(stato), { nota: { testo: 'x', visibileUtente: true } }),
      ).rejects.toMatchObject({ codice: 'PRATICA_SOLA_LETTURA' });
    }
    expect(invocaPost).not.toHaveBeenCalled();
  });

  it('TC-UNIT-204.10 — rifiuta senza rete una transizione non ammessa, una richiesta vuota o una nota non valida', async () => {
    const { gestore, invocaPost } = await crea();
    await expect(gestore.aggiorna(pratica('IN_LAVORAZIONE'), { nuovoStato: 'IN_LAVORAZIONE' })).rejects.toMatchObject({
      codice: 'TRANSIZIONE_NON_AMMESSA',
    });
    await expect(gestore.aggiorna(pratica('IN_ATTESA_INTEGRAZIONI'), { nuovoStato: 'IN_LAVORAZIONE' })).rejects.toMatchObject({
      codice: 'TRANSIZIONE_NON_AMMESSA',
    });
    await expect(gestore.aggiorna(pratica(), {})).rejects.toMatchObject({ codice: 'RICHIESTA_NON_VALIDA' });
    await expect(gestore.aggiorna(pratica(), { nota: { testo: '   ', visibileUtente: true } })).rejects.toMatchObject({
      codice: 'NOTA_NON_VALIDA',
    });
    await expect(
      gestore.aggiorna(pratica(), { nota: { testo: 'a'.repeat(2001), visibileUtente: true } }),
    ).rejects.toBeInstanceOf(ErroreAvanzamentoIter);
    expect(invocaPost).not.toHaveBeenCalled();
  });

  it('TC-UNIT-204.11 — con keystore bloccato non invia nulla e propaga l’errore dell’HSM', async () => {
    const invocaPost = vi.fn();
    const gestore = new GestoreAvanzamentoIter(
      { invocaPost } as unknown as ClientEdgeAvanzamento,
      {
        unwrapDekPratica: vi.fn().mockRejectedValue(
          new ErroreCrittografiaHsm({ codice: 'KEYSTORE_NON_SBLOCCATO', messaggio: 'bloccato' }),
        ),
      } as unknown as IServizioHSM,
    );
    await expect(
      gestore.aggiorna(pratica(), { nota: { testo: 'nota', visibileUtente: true } }),
    ).rejects.toMatchObject({ codice: 'KEYSTORE_NON_SBLOCCATO' });
    expect(invocaPost).not.toHaveBeenCalled();
  });

  it('TC-UNIT-204.12 — senza i dati di cifratura della pratica non invia la nota', async () => {
    const { gestore, invocaPost } = await crea();
    await expect(
      gestore.aggiorna({ id: 'p-1', statoCorrente: 'PRESA_IN_CARICO' }, { nota: { testo: 'nota', visibileUtente: true } }),
    ).rejects.toMatchObject({ codice: 'DATI_CIFRATURA_MANCANTI' });
    expect(invocaPost).not.toHaveBeenCalled();
  });

  it('TC-UNIT-204.13 — propaga l’errore del server senza restituire un esito (stato invariato)', async () => {
    const errore = new ErroreAvanzamentoIter({ codice: 'ERRORE_AUDIT_O_PERSISTENZA', messaggio: 'Salvataggio non riuscito', status: 500 });
    const { gestore } = await crea(async () => {
      throw errore;
    });
    await expect(gestore.aggiorna(pratica(), { nuovoStato: 'IN_LAVORAZIONE' })).rejects.toBe(errore);
  });
});
