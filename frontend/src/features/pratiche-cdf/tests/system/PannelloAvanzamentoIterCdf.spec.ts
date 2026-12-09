import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it, vi } from 'vitest';
import PannelloAvanzamentoIterCdf from '../../components/PannelloAvanzamentoIterCdf.vue';
import type { GestoreAvanzamentoIter } from '../../services/gestoreAvanzamentoIter.ts';
import { ErroreAvanzamentoIter, type EsitoAggiornamento } from '../../types/avanzamento.ts';
import type { PraticaDecifrata, StatoPraticaCodice } from '../../types/pratica.ts';

function pratica(stato: StatoPraticaCodice, override: Partial<PraticaDecifrata> = {}): PraticaDecifrata {
  return {
    auditId: 1,
    id: 'p-1',
    codicePratica: 'PH-2026-0001',
    tipologia: 'Stalking',
    dataRicezione: '2026-11-16T10:00:00Z',
    dataInvio: '2026-11-16T10:00:00Z',
    statoCorrente: stato,
    descrizione: 'Descrizione',
    eventiAllegati: [],
    allegati: [],
    integrazioni: [],
    cronologiaStati: [],
    noteCdf: [],
    dekCifrataCdf: 'ZGVr',
    keyVersionId: 'v1',
    ...override,
  };
}

const esitoOk: EsitoAggiornamento = {
  risposta: {
    idPratica: 'p-1',
    codicePratica: 'PH-2026-0001',
    statoPrecedente: 'PRESA_IN_CARICO',
    statoCorrente: 'IN_LAVORAZIONE',
    idTransizione: 't-1',
    idNota: 'n-1',
    auditId: 9,
    dataAggiornamento: '2026-12-11T10:00:00Z',
    notificaInviata: true,
  },
  nota: { id: 'n-1', testo: 'Colloquio', visibileUtente: true, dataInserimento: '2026-12-11T10:00:00Z' },
};

function monta(p: PraticaDecifrata, aggiorna = vi.fn().mockResolvedValue(esitoOk)) {
  const wrapper = mount(PannelloAvanzamentoIterCdf, {
    props: { pratica: p, gestore: { aggiorna } as unknown as GestoreAvanzamentoIter },
    global: { plugins: [PrimeVue] },
  });
  return { wrapper, aggiorna };
}

const cerca = (w: ReturnType<typeof monta>['wrapper'], id: string) => w.find(`[data-testid="${id}"]`);

describe('PannelloAvanzamentoIterCdf (MU_08 / RF_GCDF_04)', () => {
  it('TC-UNIT-607.03 — su una pratica solo inviata chiede prima la presa in carico', () => {
    const { wrapper } = monta(pratica('INVIATA'));
    expect(cerca(wrapper, 'avanzamento-non-disponibile').exists()).toBe(true);
    expect(cerca(wrapper, 'testo-nota').exists()).toBe(false);
  });

  it('TC-UNIT-607.04 — su una pratica archiviata o chiusa mostra la sola lettura senza modulo', () => {
    for (const stato of ['ARCHIVIATA', 'CHIUSA'] as const) {
      const { wrapper } = monta(pratica(stato));
      expect(cerca(wrapper, 'avanzamento-sola-lettura').exists()).toBe(true);
      expect(cerca(wrapper, 'btn-salva-avanzamento').exists()).toBe(false);
    }
  });

  it('TC-UNIT-607.05 — propone gli stati ammessi e il suggerimento per gli appuntamenti', () => {
    const { wrapper } = monta(pratica('PRESA_IN_CARICO'));
    const opzioni = cerca(wrapper, 'select-stato').findAll('option').map((o) => o.text());
    expect(opzioni).toEqual(['Mantieni lo stato attuale', 'In lavorazione', 'In attesa integrazioni']);
    expect(cerca(wrapper, 'testo-nota').attributes('placeholder')).toContain('Colloquio conoscitivo');
    expect(cerca(wrapper, 'btn-salva-avanzamento').attributes('disabled')).toBeDefined();
  });

  it('TC-UNIT-607.06 — in attesa di integrazioni non offre il cambio di stato ma consente le note', () => {
    const { wrapper } = monta(pratica('IN_ATTESA_INTEGRAZIONI'));
    expect(cerca(wrapper, 'select-stato').exists()).toBe(false);
    expect(cerca(wrapper, 'attesa-integrazioni').exists()).toBe(true);
    expect(cerca(wrapper, 'testo-nota').exists()).toBe(true);
  });

  it('TC-UNIT-607.07 — scegliendo «In attesa integrazioni» la nota è obbligatoria e sempre visibile all’utente', async () => {
    const { wrapper, aggiorna } = monta(pratica('PRESA_IN_CARICO'));
    await cerca(wrapper, 'nota-visibile').setValue(false);
    await cerca(wrapper, 'select-stato').setValue('IN_ATTESA_INTEGRAZIONI');

    expect(cerca(wrapper, 'errore-richiesta-integrazioni').exists()).toBe(true);
    expect(cerca(wrapper, 'btn-salva-avanzamento').attributes('disabled')).toBeDefined();
    expect(cerca(wrapper, 'nota-visibile').attributes('disabled')).toBeDefined();
    expect((cerca(wrapper, 'nota-visibile').element as HTMLInputElement).checked).toBe(true);

    await cerca(wrapper, 'testo-nota').setValue('Serve la copia dei messaggi ricevuti');
    expect(cerca(wrapper, 'errore-richiesta-integrazioni').exists()).toBe(false);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(aggiorna).toHaveBeenCalledWith(expect.objectContaining({ id: 'p-1' }), {
      nuovoStato: 'IN_ATTESA_INTEGRAZIONI',
      nota: { testo: 'Serve la copia dei messaggi ricevuti', visibileUtente: true },
    });
  });

  it('TC-UNIT-607.08 — salva stato e nota, conferma, svuota il modulo ed emette l’aggiornamento', async () => {
    const { wrapper, aggiorna } = monta(pratica('PRESA_IN_CARICO'));
    await cerca(wrapper, 'select-stato').setValue('IN_LAVORAZIONE');
    await cerca(wrapper, 'testo-nota').setValue('Colloquio');
    await cerca(wrapper, 'nota-visibile').setValue(false);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(aggiorna).toHaveBeenCalledWith(expect.objectContaining({ id: 'p-1' }), {
      nuovoStato: 'IN_LAVORAZIONE',
      nota: { testo: 'Colloquio', visibileUtente: false },
    });
    expect(cerca(wrapper, 'conferma-avanzamento').text()).toContain('In lavorazione');
    expect(cerca(wrapper, 'conferma-avanzamento').text()).toContain('avvisato');
    expect((cerca(wrapper, 'testo-nota').element as HTMLTextAreaElement).value).toBe('');
    expect(wrapper.emitted('aggiornata')?.[0]).toEqual([esitoOk]);
  });

  it('TC-UNIT-607.09 — su un conflitto mostra un avviso accessibile e chiede di rileggere lo stato', async () => {
    const aggiorna = vi.fn().mockRejectedValue(
      new ErroreAvanzamentoIter({ codice: 'PRATICA_SOLA_LETTURA', messaggio: 'Operazione non consentita: pratica archiviata.' }),
    );
    const { wrapper } = monta(pratica('PRESA_IN_CARICO'), aggiorna);
    await cerca(wrapper, 'testo-nota').setValue('Nota');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(cerca(wrapper, 'conflitto-avanzamento').attributes('role')).toBe('alert');
    expect(cerca(wrapper, 'conferma-avanzamento').exists()).toBe(false);
    expect(wrapper.emitted('ricarica')).toHaveLength(1);
    expect(wrapper.emitted('aggiornata')).toBeUndefined();
  });

  it('TC-UNIT-607.10 — su un errore di salvataggio dice che lo stato è invariato e conserva il testo', async () => {
    const aggiorna = vi.fn().mockRejectedValue(new Error('rete'));
    const { wrapper } = monta(pratica('PRESA_IN_CARICO'), aggiorna);
    await cerca(wrapper, 'testo-nota').setValue('Nota da non perdere');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(cerca(wrapper, 'errore-avanzamento').text()).toContain('invariato');
    expect((cerca(wrapper, 'testo-nota').element as HTMLTextAreaElement).value).toBe('Nota da non perdere');
    expect(wrapper.emitted('aggiornata')).toBeUndefined();
  });

  it('TC-UNIT-607.11 — con keystore bloccato non salva e chiede lo sblocco', async () => {
    const aggiorna = vi.fn().mockRejectedValue(Object.assign(new Error('bloccato'), { codice: 'KEYSTORE_NON_SBLOCCATO' }));
    const { wrapper } = monta(pratica('PRESA_IN_CARICO'), aggiorna);
    await cerca(wrapper, 'testo-nota').setValue('Nota');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(cerca(wrapper, 'errore-avanzamento').text()).toContain('sblocca');
    expect(wrapper.emitted('serve-sblocco')).toHaveLength(1);
  });

  it('TC-UNIT-607.12 — non consente di salvare una nota oltre il limite', async () => {
    const { wrapper } = monta(pratica('PRESA_IN_CARICO'));
    await cerca(wrapper, 'testo-nota').setValue('a'.repeat(2001));
    expect(cerca(wrapper, 'btn-salva-avanzamento').attributes('disabled')).toBeDefined();
    expect(cerca(wrapper, 'conteggio-nota').text()).toContain('2001/2000');
  });

  it('TC-UNIT-607.13 — elenca le note registrate con visibilità e segnala quelle non leggibili', () => {
    const { wrapper } = monta(
      pratica('IN_LAVORAZIONE', {
        noteCdf: [
          { id: 'a', testo: 'Colloquio il 20/11', visibileUtente: true, dataInserimento: '2026-12-10T09:00:00Z' },
          { id: 'b', testo: null, visibileUtente: false, dataInserimento: '2026-12-10T10:00:00Z' },
        ],
      }),
    );
    const note = wrapper.findAll('[data-testid="nota-cdf"]');
    expect(note).toHaveLength(2);
    expect(note[0].text()).toContain('Visibile all’utente');
    expect(note[0].text()).toContain('Colloquio il 20/11');
    expect(note[1].text()).toContain('Riservata');
    expect(note[1].text()).toContain('non leggibile');
  });
});
