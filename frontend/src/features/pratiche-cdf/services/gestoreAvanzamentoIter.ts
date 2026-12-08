import { getSupabaseClient } from '../../../core/supabase/client';
import {
  isPraticaModificabile,
  puoAggiungereNota,
  statiSuccessiviSelezionabili,
  validaTestoNota,
} from '../domain/avanzamentoIter';
import {
  type CodiceErroreAvanzamento,
  type EsitoAggiornamento,
  ErroreAvanzamentoIter,
  type RichiestaAvanzamento,
  type RispostaAggiornamentoDTO,
} from '../types/avanzamento';
import type { IServizioHSM, PraticaDecifrata } from '../types/pratica';
import { cifraNotaCdf, type NotaCifrata } from './noteCdf';
import { servizioHsmPredefinito } from './ServizioHSMKeystoreLocale';

export interface ClientEdgeAvanzamento {
  invocaPost<T>(nomeFunzione: string, body: unknown): Promise<T>;
}

const CODICI_SERVER_NOTI: ReadonlySet<string> = new Set<CodiceErroreAvanzamento>([
  'RICHIESTA_NON_VALIDA',
  'PRATICA_SOLA_LETTURA',
  'PRATICA_NON_PRESA_IN_CARICO',
  'PRATICA_ASSEGNATA_AD_ALTRO_CDF',
  'TRANSIZIONE_NON_AMMESSA',
  'PRATICA_NON_TROVATA',
  'RUOLO_NON_AUTORIZZATO',
  'MFA_RICHIESTA',
  'TOKEN_MANCANTE',
  'SESSIONE_NON_VALIDA',
  'ERRORE_AUDIT_O_PERSISTENZA',
  'ERRORE_INTERNO',
]);

/** POST verso una Edge Function: converte le risposte d'errore del server in `ErroreAvanzamentoIter`. */
export async function invocaEdgeFunctionPostCdf<T>(nomeFunzione: string, body: unknown): Promise<T> {
  const { data, error } = await getSupabaseClient().functions.invoke<T>(nomeFunzione, {
    method: 'POST',
    body: body as Record<string, unknown>,
  });

  if (error) {
    const risposta = (error as { context?: Response }).context;
    const payload =
      risposta && typeof risposta.json === 'function'
        ? ((await risposta.json().catch(() => null)) as { codice?: string; messaggio?: string } | null)
        : null;
    if (payload && (payload.codice || payload.messaggio)) {
      throw new ErroreAvanzamentoIter({
        codice: CODICI_SERVER_NOTI.has(payload.codice ?? '')
          ? (payload.codice as CodiceErroreAvanzamento)
          : 'ERRORE_INTERNO',
        messaggio: payload.messaggio ?? 'Impossibile completare l’operazione richiesta.',
        status: risposta?.status,
        cause: error,
      });
    }
    throw error;
  }

  if (data === null) throw new Error(`Risposta vuota dall'Edge Function ${nomeFunzione}.`);
  return data;
}

const clientEdgePredefinito: ClientEdgeAvanzamento = { invocaPost: invocaEdgeFunctionPostCdf };

type PraticaPerAvanzamento = Pick<
  PraticaDecifrata,
  'id' | 'statoCorrente' | 'dekCifrataCdf' | 'keyVersionId'
>;

/**
 * Control di MO_GCDF per l'avanzamento dell'iter (RF_GCDF_04): aggiornamento dello stato e note
 * cifrate E2EE. Il testo delle note è cifrato sul dispositivo del CDF con la DEK_Pratica
 * (sbloccata dal keystore): il server e l'Audit Log non lo vedono mai.
 */
export class GestoreAvanzamentoIter {
  constructor(
    private readonly edgeClient: ClientEdgeAvanzamento = clientEdgePredefinito,
    private readonly servizioHsm: IServizioHSM = servizioHsmPredefinito,
  ) {}

  public async aggiorna(
    pratica: PraticaPerAvanzamento,
    richiesta: RichiestaAvanzamento,
  ): Promise<EsitoAggiornamento> {
    const nuovoStato = richiesta.nuovoStato ?? null;
    const nota = richiesta.nota ?? null;
    this.validaLocalmente(pratica, nuovoStato, nota);

    const notaCifrata = nota ? await this.cifraNota(pratica, nota.testo.trim()) : null;

    const risposta = await this.edgeClient.invocaPost<RispostaAggiornamentoDTO>(
      'pratica-aggiorna-stato',
      {
        idPratica: pratica.id,
        ...(nuovoStato ? { nuovoStato } : {}),
        ...(notaCifrata && nota
          ? { nota: { ...notaCifrata, visibileUtente: nota.visibileUtente } }
          : {}),
      },
    );

    return {
      risposta,
      nota:
        nota && risposta.idNota
          ? {
              id: risposta.idNota,
              testo: nota.testo.trim(),
              visibileUtente: nota.visibileUtente,
              dataInserimento: risposta.dataAggiornamento,
            }
          : null,
    };
  }

  private validaLocalmente(
    pratica: PraticaPerAvanzamento,
    nuovoStato: RichiestaAvanzamento['nuovoStato'],
    nota: RichiestaAvanzamento['nota'],
  ): void {
    const errore = (codice: CodiceErroreAvanzamento, messaggio: string) =>
      new ErroreAvanzamentoIter({ codice, messaggio });

    if (!pratica.id) {
      throw errore('RICHIESTA_NON_VALIDA', 'Identificativo della pratica mancante.');
    }
    if (!nuovoStato && !nota) {
      throw errore('RICHIESTA_NON_VALIDA', 'Seleziona un nuovo stato oppure scrivi una nota.');
    }
    if (!isPraticaModificabile(pratica.statoCorrente)) {
      throw errore(
        pratica.statoCorrente === 'INVIATA' ? 'PRATICA_NON_PRESA_IN_CARICO' : 'PRATICA_SOLA_LETTURA',
        pratica.statoCorrente === 'INVIATA'
          ? 'Operazione non consentita: la pratica deve prima essere presa in carico.'
          : 'Operazione non consentita: la pratica è chiusa o archiviata (sola lettura).',
      );
    }
    if (nuovoStato && !statiSuccessiviSelezionabili(pratica.statoCorrente).includes(nuovoStato)) {
      throw errore('TRANSIZIONE_NON_AMMESSA', 'Transizione di stato non ammessa dallo stato attuale.');
    }
    if (nuovoStato === 'IN_ATTESA_INTEGRAZIONI' && (!nota || !nota.visibileUtente || !nota.testo.trim())) {
      throw errore(
        'NOTA_NON_VALIDA',
        'Per richiedere integrazioni indica cosa serve all’utente con una nota visibile all’utente.',
      );
    }
    if (nota) {
      const esito = validaTestoNota(nota.testo);
      if (esito !== 'OK' || !puoAggiungereNota(pratica.statoCorrente)) {
        throw errore(
          'NOTA_NON_VALIDA',
          esito === 'TROPPO_LUNGA' ? 'La nota supera la lunghezza massima.' : 'La nota non può essere vuota.',
        );
      }
    }
  }

  private async cifraNota(pratica: PraticaPerAvanzamento, testo: string): Promise<NotaCifrata> {
    if (!pratica.dekCifrataCdf || !pratica.keyVersionId) {
      throw new ErroreAvanzamentoIter({
        codice: 'DATI_CIFRATURA_MANCANTI',
        messaggio: 'Chiave della pratica non disponibile: riapri la pratica e riprova.',
      });
    }
    // Se il keystore è bloccato, l'HSM lancia `KEYSTORE_NON_SBLOCCATO` (la vista apre lo sblocco).
    const dekPratica = await this.servizioHsm.unwrapDekPratica({
      dekCifrataBase64: pratica.dekCifrataCdf,
      keyVersionId: pratica.keyVersionId,
    });
    return cifraNotaCdf(dekPratica, testo);
  }
}

export const gestoreAvanzamentoPredefinito = new GestoreAvanzamentoIter();
