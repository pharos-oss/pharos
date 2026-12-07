import { createClient } from '@supabase/supabase-js'

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const VERSIONE_ALGORITMO_ATTESA = 'E2EE-AES256GCM-RSAOAEP-SHA256-v1'
const IV_BASE64_LENGTH = 16
const BUCKET_ALLEGATI_ATTESO = 'allegati-segnalazioni'
const MAX_ALLEGATO_BYTES = 52_428_800
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STORAGE_PATH_OPACO_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.enc$/i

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

export interface AllegatoRiferimentoBody {
  id: string
  bucket: string
  storagePath: string
  iv: string
  versioneAlgoritmo: string
  dekCifrataCdf: string
  dekCifrataUtente: string | null
  ivDekUtente: string | null
  keyVersionId: string
  dimensioneBytes: number
}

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
  allegatiRiferimenti?: AllegatoRiferimentoBody[]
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

type RegolaOggetto = readonly [
  verifica: (oggetto: Record<string, unknown>) => boolean,
  errore: string,
]

export function rispostaJson(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function isOggetto(valore: unknown): valore is Record<string, unknown> {
  if (typeof valore !== 'object' || valore === null) {
    return false
  }
  return !Array.isArray(valore)
}

function isStringaNonVuota(valore: unknown): boolean {
  if (typeof valore !== 'string') {
    return false
  }
  return valore.trim().length > 0
}

function isIvBase64Valido(valore: unknown): boolean {
  if (typeof valore !== 'string') {
    return false
  }
  return valore.length === IV_BASE64_LENGTH
}

function isIvOpzionaleValido(valore: unknown): boolean {
  if (valore === null || valore === undefined) {
    return true
  }
  return isIvBase64Valido(valore)
}

function isInteroNelRange(valore: unknown, min: number, max: number): boolean {
  if (typeof valore !== 'number' || !Number.isInteger(valore)) {
    return false
  }
  return valore >= min && valore <= max
}

function isInteroNonNegativoOpzionale(valore: unknown): boolean {
  if (valore === undefined) {
    return true
  }
  if (typeof valore !== 'number' || !Number.isInteger(valore)) {
    return false
  }
  return valore >= 0
}

function isValoreInSet(valore: unknown, ammessi: ReadonlySet<string>): boolean {
  if (typeof valore !== 'string') {
    return false
  }
  return ammessi.has(valore)
}

function isUuidValido(valore: unknown): valore is string {
  return typeof valore === 'string' && UUID_REGEX.test(valore)
}

function isStoragePathOpaco(valore: unknown): valore is string {
  return typeof valore === 'string' && STORAGE_PATH_OPACO_REGEX.test(valore)
}

const REGOLE_PAYLOAD_CIFRATO: ReadonlyArray<RegolaOggetto> = [
  [(p) => isStringaNonVuota(p.payload_cifrato), 'payload_cifrato obbligatorio.'],
  [(p) => isIvBase64Valido(p.iv), 'IV non valido (attesi 96 bit in Base64).'],
  [
    (p) => p.versione_algoritmo === VERSIONE_ALGORITMO_ATTESA,
    'Versione algoritmo E2EE non supportata.',
  ],
  [
    (p) => isStringaNonVuota(p.dek_cifrata_cdf),
    'dek_cifrata_cdf obbligatoria per la cifratura E2EE.',
  ],
  [(p) => isStringaNonVuota(p.key_version_id), 'key_version_id obbligatorio.'],
  [(p) => isIvOpzionaleValido(p.iv_dek_utente), 'iv_dek_utente non valido.'],
]

const REGOLE_METADATO_STATISTICO: ReadonlyArray<RegolaOggetto> = [
  [(m) => isValoreInSet(m.tipologia, TIPOLOGIE_VALIDE), 'Tipologia di segnalazione non valida.'],
  [
    (m) => isValoreInSet(m.componenteAccademica, COMPONENTI_VALIDE),
    'Componente accademica non valida.',
  ],
  [(m) => isInteroNelRange(m.anno, 2024, 2100), 'Anno metadato statistico non valido.'],
  [(m) => isInteroNelRange(m.mese, 1, 12), 'Mese metadato statistico non valido.'],
]

function validaOggettoConRegole(
  valore: unknown,
  erroreTipo: string,
  regole: ReadonlyArray<RegolaOggetto>
): string | null {
  if (!isOggetto(valore)) {
    return erroreTipo
  }
  for (const [verifica, errore] of regole) {
    if (!verifica(valore)) {
      return errore
    }
  }
  return null
}

function validaPayloadCifrato(payload: unknown): string | null {
  return validaOggettoConRegole(
    payload,
    'Campo payloadCifrato mancante o non valido.',
    REGOLE_PAYLOAD_CIFRATO
  )
}

function validaMetadatoStatistico(meta: unknown): string | null {
  return validaOggettoConRegole(
    meta,
    'Campo metadatoStatistico mancante o non valido.',
    REGOLE_METADATO_STATISTICO
  )
}

function trovaCampoInChiaroProibito(body: Record<string, unknown>): string | null {
  const trovato = CAMPI_IN_CHIARO_PROIBITI.find((campo) => campo in body)
  if (!trovato) {
    return null
  }
  return `Campo sensibile in chiaro non ammesso: "${trovato}". Trasmettere solo payload cifrati E2EE.`
}

function validaNumeroAllegati(valore: unknown): string | null {
  if (isInteroNonNegativoOpzionale(valore)) {
    return null
  }
  return 'numeroAllegati deve essere un intero non negativo.'
}

function validaIdBozza(valore: unknown): string | null {
  if (valore === undefined || valore === null) {
    return null
  }
  return isUuidValido(valore) ? null : 'idBozza deve essere un UUID valido.'
}

function validaEventiDiarioIds(valore: unknown): string | null {
  if (valore === undefined) {
    return null
  }
  if (!Array.isArray(valore)) {
    return 'eventiDiarioIds deve essere un array di UUID.'
  }
  for (const id of valore) {
    if (!isUuidValido(id)) {
      return 'Ogni elemento di eventiDiarioIds deve essere un UUID valido.'
    }
  }
  return null
}

const REGOLE_RIFERIMENTO_ALLEGATO: ReadonlyArray<RegolaOggetto> = [
  [(a) => !('nomeFile' in a) && !('mimeType' in a), 'Metadati allegato in chiaro non ammessi.'],
  [(a) => isUuidValido(a.id), 'ID allegato non valido (atteso UUID).'],
  [(a) => a.bucket === BUCKET_ALLEGATI_ATTESO, 'Bucket allegato non consentito.'],
  [(a) => isStoragePathOpaco(a.storagePath), 'storagePath allegato non conforme al formato opaco.'],
  [(a) => isIvBase64Valido(a.iv), 'IV allegato non valido (attesi 96 bit in Base64).'],
  [
    (a) => a.versioneAlgoritmo === VERSIONE_ALGORITMO_ATTESA,
    'Versione algoritmo E2EE allegato non supportata.',
  ],
  [(a) => isStringaNonVuota(a.dekCifrataCdf), 'dekCifrataCdf allegato obbligatoria.'],
  [(a) => isStringaNonVuota(a.keyVersionId), 'keyVersionId allegato obbligatorio.'],
  [(a) => isIvOpzionaleValido(a.ivDekUtente), 'ivDekUtente allegato non valido.'],
  [
    (a) => isInteroNelRange(a.dimensioneBytes, 1, MAX_ALLEGATO_BYTES),
    'dimensioneBytes allegato non valida (1 byte - 50 MiB).',
  ],
]

function validaAllegatiRiferimenti(valore: unknown): string | null {
  if (valore === undefined) {
    return null
  }
  if (!Array.isArray(valore)) {
    return 'allegatiRiferimenti deve essere un array.'
  }
  for (const item of valore) {
    const errore = validaOggettoConRegole(
      item,
      'Elemento in allegatiRiferimenti non valido.',
      REGOLE_RIFERIMENTO_ALLEGATO
    )
    if (errore) {
      return errore
    }
  }
  return null
}

function primaValidazioneFallita(
  controlli: ReadonlyArray<() => string | null>
): string | null {
  for (const controllo of controlli) {
    const errore = controllo()
    if (errore) {
      return errore
    }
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

  const errore = primaValidazioneFallita([
    () => trovaCampoInChiaroProibito(body),
    () => validaIdBozza(body.idBozza),
    () => validaPayloadCifrato(body.payloadCifrato),
    () => validaMetadatoStatistico(body.metadatoStatistico),
    () => validaEventiDiarioIds(body.eventiDiarioIds),
    () => validaNumeroAllegati(body.numeroAllegati),
    () => validaAllegatiRiferimenti(body.allegatiRiferimenti),
  ])

  if (errore) {
    return { valido: false, errore }
  }

  return {
    valido: true,
    dati: body as unknown as RichiestaInvioSegnalazioneBody,
  }
}

function estraiBearerToken(req: Request): string | null {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null
  }
  return authHeader.slice('Bearer '.length).trim()
}

async function verificaUtenteAutorizzato(
  req: Request,
  autenticaJwt: DipendenzeHandlerInvio['autenticaJwt']
): Promise<{ utente: UtenteAutenticato } | { errore: Response }> {
  const token = estraiBearerToken(req)
  if (token === null) {
    return { errore: rispostaJson({ error: 'Token di autenticazione mancante.' }, 401) }
  }

  const utente = await autenticaJwt(token)
  if (!utente) {
    return { errore: rispostaJson({ error: 'Sessione non valida o scaduta.' }, 401) }
  }

  if (utente.ruolo !== 'UTENTE') {
    return {
      errore: rispostaJson(
        { error: 'Operazione riservata esclusivamente al ruolo UTENTE.' },
        403
      ),
    }
  }

  return { utente }
}

async function leggiEValidaBody(
  req: Request
): Promise<{ dati: RichiestaInvioSegnalazioneBody } | { errore: Response }> {
  let rawBody: unknown
  try {
    rawBody = await req.json()
  } catch {
    return { errore: rispostaJson({ error: 'Payload JSON malformato.' }, 400) }
  }

  const validazione = validaRichiestaInvio(rawBody)
  if (!validazione.valido) {
    return { errore: rispostaJson({ error: validazione.errore }, 400) }
  }

  return { dati: validazione.dati }
}

export class ErrorePermessoRpcError extends Error {
  readonly status: number

  constructor(message: string, status = 403) {
    super(message)
    this.name = 'ErrorePermessoRpcError'
    this.status = status
  }
}

async function eseguiInvioSegnalazione(
  utenteId: string,
  dati: RichiestaInvioSegnalazioneBody,
  eseguiRpcInvio: DipendenzeHandlerInvio['eseguiRpcInvio']
): Promise<Response> {
  try {
    const esito = await eseguiRpcInvio(utenteId, dati)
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
  } catch (err) {
    if (err instanceof ErrorePermessoRpcError) {
      return rispostaJson({ error: err.message }, err.status)
    }
    return rispostaJson(
      { error: 'Errore interno durante la registrazione della segnalazione.' },
      500
    )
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

    const auth = await verificaUtenteAutorizzato(req, dipendenze.autenticaJwt)
    if ('errore' in auth) {
      return auth.errore
    }

    const parsed = await leggiEValidaBody(req)
    if ('errore' in parsed) {
      return parsed.errore
    }

    return eseguiInvioSegnalazione(auth.utente.id, parsed.dati, dipendenze.eseguiRpcInvio)
  }
}

function costruisciParametriRpc(ownerId: string, body: RichiestaInvioSegnalazioneBody) {
  return {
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
    p_allegati: body.allegatiRiferimenti ?? [],
  }
}

function estraiRisultatoRpc(data: unknown, error: unknown): RisultatoRpcInvio {
  if (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : ''
    if (code === '42501') {
      throw new ErrorePermessoRpcError(
        'Operazione negata: riferimenti non appartenenti al segnalante.',
        403
      )
    }
    throw new Error('RPC rpc_invia_segnalazione fallita.')
  }
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('RPC rpc_invia_segnalazione fallita.')
  }
  return data[0] as RisultatoRpcInvio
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
      const { data, error } = await adminClient.rpc(
        'rpc_invia_segnalazione',
        costruisciParametriRpc(ownerId, body)
      )
      return estraiRisultatoRpc(data, error)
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