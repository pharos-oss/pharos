import type { SupabaseClient } from '@supabase/supabase-js'
import {
  gestoreCifraturaClient,
  type GestoreCifraturaClient,
} from '../../../core/crypto/gestoreCifraturaClient'
import {
  archivioOfflineLocale,
  type ArchivioOfflineLocale,
} from '../../../core/storage/archivioOfflineLocale'
import { getSupabaseClient } from '../../../core/supabase/client'
import {
  ErroreConsultazioneSegnalazione,
  type BozzaElenco,
  type BozzeLocaliPort,
  type DecifratoreNotePort,
  type DettaglioPraticaDto,
  type PraticaElencoDto,
  type RichiestaDecifraturaNota,
  type TrasportoConsultazionePort,
} from '../types/statoSegnalazione'
import { GestoreConsultazioneSegnalazioni } from './gestoreConsultazioneSegnalazioni'

const FUNZIONE_ELENCO = 'segnalazioni-utente-lista'
const FUNZIONE_DETTAGLIO = 'segnalazione-utente-dettaglio'

interface ErroreFunzione {
  message?: string
  context?: { status?: number }
}

/** Traduce lo status HTTP della Edge Function in un errore di dominio. */
export function mappaErroreFunzione(errore: ErroreFunzione | null | undefined): ErroreConsultazioneSegnalazione {
  const status = errore?.context?.status
  if (status === 404) {
    return new ErroreConsultazioneSegnalazione('NON_TROVATA', 'Segnalazione non trovata.', {
      cause: errore,
    })
  }
  if (status === 401 || status === 403) {
    return new ErroreConsultazioneSegnalazione(
      'NON_AUTORIZZATA',
      'Sessione scaduta o non autorizzata.',
      { cause: errore }
    )
  }
  return new ErroreConsultazioneSegnalazione(
    'NON_DISPONIBILE',
    'Impossibile caricare i dati della segnalazione.',
    { cause: errore }
  )
}

/** Trasporto verso le Edge Functions `segnalazioni-utente-lista` e `segnalazione-utente-dettaglio`. */
export class TrasportoConsultazioneSupabase implements TrasportoConsultazionePort {
  private readonly clientProvider: () => SupabaseClient

  constructor(opzioni: { client?: SupabaseClient } = {}) {
    this.clientProvider = () => opzioni.client ?? getSupabaseClient()
  }

  async ottieniElenco(): Promise<PraticaElencoDto[]> {
    const { data, error } = await this.clientProvider().functions.invoke<{
      pratiche: PraticaElencoDto[]
    }>(FUNZIONE_ELENCO, { method: 'GET' })

    if (error || !data || !Array.isArray(data.pratiche)) {
      throw mappaErroreFunzione(error)
    }
    return data.pratiche
  }

  async ottieniDettaglio(idPratica: string): Promise<DettaglioPraticaDto> {
    const { data, error } = await this.clientProvider().functions.invoke<DettaglioPraticaDto>(
      `${FUNZIONE_DETTAGLIO}?idPratica=${encodeURIComponent(idPratica)}`,
      { method: 'GET' }
    )

    if (error || !data) {
      throw mappaErroreFunzione(error)
    }
    return data
  }
}

interface ContenutoBozza {
  titolo?: string
  tipologia?: string
}

/** Legge le bozze cifrate da IndexedDB; il titolo compare solo a diario sbloccato. */
export class BozzeLocaliAdattatore implements BozzeLocaliPort {
  private readonly archivio: ArchivioOfflineLocale
  private readonly cifratore: GestoreCifraturaClient

  constructor(opzioni: { archivio?: ArchivioOfflineLocale; cifratore?: GestoreCifraturaClient } = {}) {
    this.archivio = opzioni.archivio ?? archivioOfflineLocale
    this.cifratore = opzioni.cifratore ?? gestoreCifraturaClient
  }

  async elencaBozze(idUtente: string): Promise<BozzaElenco[]> {
    const record = await this.archivio.ottieniBozzeLocale({ idUtente })

    return Promise.all(
      record.map(async (r): Promise<BozzaElenco> => {
        const base: BozzaElenco = { id: r.id, ultimoSalvataggio: r.updatedAt }
        if (!this.cifratore.isSbloccato()) {
          return base
        }
        try {
          const json = await this.cifratore.decifraLocaleAES({
            payload_cifrato: r.payload_cifrato,
            iv: r.iv,
            versione_algoritmo: r.versione_algoritmo,
          })
          const contenuto = JSON.parse(json) as ContenutoBozza
          return { ...base, titolo: contenuto.titolo, tipologia: contenuto.tipologia }
        } catch {
          return base
        }
      })
    )
  }
}

/** Decifra le note visibili del CDF con la copia utente della DEK_Pratica. */
export class DecifratoreNoteAdattatore implements DecifratoreNotePort {
  private readonly cifratore: GestoreCifraturaClient

  constructor(cifratore: GestoreCifraturaClient = gestoreCifraturaClient) {
    this.cifratore = cifratore
  }

  isSbloccato(): boolean {
    return this.cifratore.isSbloccato()
  }

  decifraNota(richiesta: RichiestaDecifraturaNota): Promise<string> {
    return this.cifratore.decifraE2EEUtente({
      payload_cifrato: richiesta.payloadCifrato,
      iv: richiesta.iv,
      dek_cifrata_utente: richiesta.dekCifrataUtente,
      iv_dek_utente: richiesta.ivDekUtente,
    })
  }
}

/** Composition root della feature per l'ambiente browser/Supabase. */
export function creaGestoreConsultazioneSupabase(): GestoreConsultazioneSegnalazioni {
  return new GestoreConsultazioneSegnalazioni({
    trasporto: new TrasportoConsultazioneSupabase(),
    bozze: new BozzeLocaliAdattatore(),
    decifratore: new DecifratoreNoteAdattatore(),
  })
}
