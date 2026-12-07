import { createClient } from '@supabase/supabase-js'

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const VERSIONE_ALGORITMO_ATTESA = 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'
const IV_BASE64_LENGTH = 16

const TIPOLOGIE_VALIDE = new Set([
  'MOLESTIE_SESSUALI',
  'MOLESTIE_MORALI_MOBBING',
  'VIOLENZA_DI_GENERE',
  'DISCRIMINAZIONE',
  'STALKING',
  'STRAINING',
  'ABUSO_DI_POTERE',
  'ALTRO',
])

const COMPONENTI_VALIDE = new Set([
  'STUDENTE',
  'DOCENTE',
  'PERSONALE_TA',
  'DOTTORANDO_ASSEGNISTA',
  'ALTRO',
])

const CAMPI_IN_CHIARO_PROIBITI = [
  'descrizione',
  'titolo',
  'testo',
  'nomeFile',
  'eventiDiario',
  'allegati',
]

export interface RichiestaInvioSegnalazioneBody {
  idBozza?: string
  payloadCifrato: {
    payload_cifrato: string
    iv: string
    versione_algoritmo: string
    dek_cifrata_cdf: string
    dek_cifrata_utente: string | null
    iv_dek_utente: string | null
    key_version_id: string
  }
  metadatoStatistico: {
    tipologia: string
    componenteAccademica: string
    anno: number
    mese: number
  }
  eventiDiarioIds?: string[]
  numeroAllegati?: number
}

export interface UtenteAutenticato {
  id: string
  ruolo: string
}

export interface RisultatoRpcInvio {
  id_segnalazione: string
  id_pratica: string
  codice_pratica: string
  stato: 'INVIATA'
  data_invio: string
}

export interface DipendenzeHandlerInvio {
  autenticaJwt: (token: string) => Promise<UtenteAutenticato | null>
  eseguiRpcInvio: (
    ownerId: string,
    body: RichiestaInvioSegnalazioneBody
  ) => Promise<RisultatoRpcInvio>
}

export function rispostaJson(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function isOggetto(valore: unknown): valore is Record<string, unknown> {
  return typeof valore === 'object' && valore !== null && !Array.isArray(valore)
}

function validaPayloadCifrato(payload: unknown): string | null {
  if (!isOggetto(payload)) {
    return 'Campo payloadCifrato mancante o non valido.'
  }
  if (typeof payload.payload_cifrato !== 'string' || payload.payload_cifrato.trim().length === 0) {
    return 'payload_cifrato obbligatorio.'
  }
  if (typeof payload.iv !== 'string' || payload.iv.length !== IV_BASE64_LENGTH) {
    return 'IV non valido (attesi 96 bit in Base64).'
  }
  if (payload.versione_algoritmo !== VERSIONE_ALGORITMO_ATTESA) {
    return 'Versione algoritmo E2EE non supportata.'
  }
  if (typeof payload.dek_cifrata_cdf !== 'string' || payload.dek_cifrata_cdf.trim().length === 0) {
    return 'dek_cifrata_cdf obbligatoria per la cifratura E2EE.'
  }
  if (typeof payload.key_version_id !== 'string' || payload.key_version_id.trim().length === 0) {
    return 'key_version_id obbligatorio.'
  }
  if (
    payload.iv_dek_utente !== null &&
    payload.iv_dek_utente !== undefined &&
    (typeof payload.iv_dek_utente !== 'string' || payload.iv_dek_utente.length !== IV_BASE64_LENGTH)
  ) {
    return 'iv_dek_utente non valido.'
  }
  return null
}

function validaMetadatoStatistico(meta: unknown): string | null {
  if (!isOggetto(meta)) {
    return 'Campo metadatoStatistico mancante o non valido.'
  }
  if (typeof meta.tipologia !== 'string' || !TIPOLOGIE_VALIDE.has(meta.tipologia)) {
    return 'Tipologia di segnalazione non valida.'
  }
  if (
    typeof meta.componenteAccademica !== 'string' ||
    !COMPONENTI_VALIDE.has(meta.componenteAccademica)
  ) {
    return 'Componente accademica non valida.'
  }
  if (typeof meta.anno !== 'number' || !Number.isInteger(meta.anno) || meta.anno < 2024 || meta.anno > 2100) {
    return 'Anno metadato statistico non valido.'
  }
  if (typeof meta.mese !== 'number' || !Number.isInteger(meta.mese) || meta.mese < 1 || meta.mese > 12) {
    return 'Mese metadato statistico non valido.'
  }
  return null
}

/**
 * Verifica rigorosamente che la richiesta rispetti lo schema E2EE e non contenga
 * campi sensibili in chiaro (ADR-002 §4.2, §4.4, §4.5).
 */
export function validaRichiestaInvio(
  body: unknown
): { valido: true; dati: RichiestaInvioSegnalazioneBody } | { valido: false; errore: string } {
  if (!isOggetto(body)) {
    return { valido: false, errore: 'Corpo JSON non valido.' }
  }

  for (const campoProibito of CAMPI_IN_CHIARO_PROIBITI) {
    if (campoProibito in body) {
      return {
        valido: false,
        errore: `Campo sensibile in chiaro non ammesso: "${campoProibito}". Trasmettere solo payload cifrati E2EE.`,
      }
    }
  }

  const errorePayload = validaPayloadCifrato(body.payloadCifrato)
  if (errorePayload) {
    return { valido: false, errore: errorePayload }
  }

  const erroreMeta = validaMetadatoStatistico(body.metadatoStatistico)
  if (erroreMeta) {
    return { valido: false, errore: erroreMeta }
  }

  if (
    body.numeroAllegati !== undefined &&
    (typeof body.numeroAllegati !== 'number' || !Number.isInteger(body.numeroAllegati) || body.numeroAllegati < 0)
  ) {
    return { valido: false, errore: 'numeroAllegati deve essere un intero non negativo.' }
  }

  return {
    valido: true,
    dati: body as unknown as RichiestaInvioSegnalazioneBody,
  }
}

export function creaHandlerInviaSegnalazione(dipendenze: DipendenzeHandlerInvio) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders })
    }

    if (req.method !== 'POST') {
      return rispostaJson({ error: 'Metodo non consentito. Utilizzare POST.' }, 405)
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return rispostaJson({ error: 'Token di autenticazione mancante.' }, 401)
    }

    const token = authHeader.slice('Bearer '.length).trim()
    const utente = await dipendenze.autenticaJwt(token)
    if (!utente) {
      return rispostaJson({ error: 'Sessione non valida o scaduta.' }, 401)
    }

    if (utente.ruolo !== 'UTENTE') {
      return rispostaJson(
        { error: 'Operazione riservata esclusivamente al ruolo UTENTE.' },
        403
      )
    }

    let rawBody: unknown
    try {
      rawBody = await req.json()
    } catch {
      return rispostaJson({ error: 'Payload JSON malformato.' }, 400)
    }

    const validazione = validaRichiestaInvio(rawBody)
    if (!validazione.valido) {
      return rispostaJson({ error: validazione.errore }, 400)
    }

    try {
      const esito = await dipendenze.eseguiRpcInvio(utente.id, validazione.dati)
      return rispostaJson(
        {
          idSegnalazione: esito.id_segnalazione,
          idPratica: esito.id_pratica,
          codicePratica: esito.codice_pratica,
          stato: esito.stato,
          dataInvio: esito.data_invio,
        },
        201
      )
    } catch {
      return rispostaJson(
        { error: 'Errore interno durante la registrazione della segnalazione.' },
        500
      )
    }
  }
}

function creaDipendenzeSupabase(): DipendenzeHandlerInvio {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Variabili SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY mancanti.')
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  return {
    async autenticaJwt(token: string): Promise<UtenteAutenticato | null> {
      const { data, error } = await adminClient.auth.getUser(token)
      if (error || !data.user) {
        return null
      }
      // Ruolo letto esclusivamente da app_metadata (mai da user_metadata — ADR-002 §4.2)
      const ruolo =
        typeof data.user.app_metadata?.ruolo === 'string' ? data.user.app_metadata.ruolo : ''
      return { id: data.user.id, ruolo }
    },

    async eseguiRpcInvio(
      ownerId: string,
      body: RichiestaInvioSegnalazioneBody
    ): Promise<RisultatoRpcInvio> {
      const { data, error } = await adminClient.rpc('rpc_invia_segnalazione', {
        p_owner_id: ownerId,
        p_tipologia: body.metadatoStatistico.tipologia,
        p_componente_accademica: body.metadatoStatistico.componenteAccademica,
        p_anno: body.metadatoStatistico.anno,
        p_mese: body.metadatoStatistico.mese,
        p_payload_cifrato: body.payloadCifrato.payload_cifrato,
        p_iv: body.payloadCifrato.iv,
        p_versione_algoritmo: body.payloadCifrato.versione_algoritmo,
        p_dek_cifrata_cdf: body.payloadCifrato.dek_cifrata_cdf,
        p_dek_cifrata_utente: body.payloadCifrato.dek_cifrata_utente,
        p_iv_dek_utente: body.payloadCifrato.iv_dek_utente,
        p_key_version_id: body.payloadCifrato.key_version_id,
        p_eventi_diario_ids: body.eventiDiarioIds ?? [],
        p_numero_allegati: body.numeroAllegati ?? 0,
        p_id_bozza: body.idBozza ?? null,
      })

      if (error || !Array.isArray(data) || data.length === 0) {
        throw new Error('RPC rpc_invia_segnalazione fallita.')
      }

      return data[0] as RisultatoRpcInvio
    },
  }
}

if (import.meta.main) {
  Deno.serve((req) => {
    try {
      const handler = creaHandlerInviaSegnalazione(creaDipendenzeSupabase())
      return handler(req)
    } catch {
      return rispostaJson(
        { error: 'Configurazione server incompleta (variabili Supabase mancanti).' },
        500
      )
    }
  })
}
