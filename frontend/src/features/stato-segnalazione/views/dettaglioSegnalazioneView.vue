<script setup lang="ts">
import Button from 'primevue/button'
import Message from 'primevue/message'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSessioneStore } from '../../../core/stores/sessione'
import BadgeStatoPratica from '../components/badgeStatoPratica.vue'
import CronologiaStatiPratica from '../components/cronologiaStatiPratica.vue'
import { formattaData } from '../domain/formattazione'
import { isSolaLettura } from '../domain/statoPraticaUtente'
import { etichettaTipologia } from '../domain/tipologia'
import { etichettaEsitoPratica } from '../../pratiche-cdf/domain/esitoPratica'
import { creaGestoreConsultazioneSupabase } from '../services/adattatoriConsultazioneSupabase'
import InvioIntegrazioniForm from '../../invio-integrazioni/components/InvioIntegrazioniForm.vue'
import SbloccoDiario from '../../registrazione-evento-diario/components/SbloccoDiario.vue'
import {
  creaGestoreIntegrazioniSupabase,
  type GestoreIntegrazioni,
} from '../../invio-integrazioni/services/gestoreIntegrazioni'
import { caricaChiavePubblicaCdfAttiva } from '../../segnalazione/services/adattatoriSegnalazioneSupabase'
import type {
  EventoDiarioSelezionabile,
  RichiestaIntegrazioneCdf,
  RisultatoInvioIntegrazione,
} from '../../invio-integrazioni/types/integrazione'
import type { EventoDiarioSelezionabile as EventoDiarioCompleto } from '../../segnalazione/types/segnalazione'
import type { GestoreConsultazioneSegnalazioni } from '../services/gestoreConsultazioneSegnalazioni'
import type { DettaglioSegnalazione } from '../types/statoSegnalazione'

const props = defineProps<{
  gestoreConsultazione?: GestoreConsultazioneSegnalazioni
  gestoreIntegrazioni?: GestoreIntegrazioni
  idUtente?: string
  chiavePubblicaCDF?: CryptoKey
  keyVersionId?: string
  eventiDiario?: EventoDiarioSelezionabile[]
}>()

const route = useRoute()
const router = useRouter()
const sessione = useSessioneStore()
const gestore = props.gestoreConsultazione ?? creaGestoreConsultazioneSupabase()

const dettaglio = ref<DettaglioSegnalazione | null>(null)
const inCaricamento = ref(true)
let composizioneIntegrazioni: ReturnType<typeof creaGestoreIntegrazioniSupabase> | null = null
const gestoreIntegrazioni = shallowRef<GestoreIntegrazioni | null>(
  props.gestoreIntegrazioni ?? null,
)
const eventiDiarioCaricati = ref<EventoDiarioCompleto[]>([])
const chiavePubblicaCDF = ref<CryptoKey | null>(props.chiavePubblicaCDF ?? null)
const keyVersionId = ref(props.keyVersionId ?? '')
const erroreConfigurazioneIntegrazioni = ref<string | null>(null)
const messaggioConfermaIntegrazioni = ref<string | null>(null)

const idUtente = computed(() => props.idUtente ?? sessione.idUtente ?? '')
const richiestaIntegrazione = computed<RichiestaIntegrazioneCdf | null>(() => {
  const pratica = dettaglio.value
  if (!pratica || pratica.statoCorrente !== 'IN_ATTESA_INTEGRAZIONI') return null

  const transizione = pratica.cronologia.find(
    (voce) => voce.stato === 'IN_ATTESA_INTEGRAZIONI',
  )
  const nota = transizione?.note.find((voce) => voce.testo?.trim())
  return {
    idPratica: pratica.id,
    codicePratica: pratica.codicePratica,
    statoCorrente: pratica.statoCorrente,
    messaggioCdf:
      nota?.testo ?? 'Il Consigliere di Fiducia ha richiesto ulteriori informazioni o documenti.',
    dataRichiesta: transizione?.data ?? pratica.dataInvio,
  }
})

// Le note del Consigliere di Fiducia sono cifrate con la chiave del diario dell'utente: se il diario è
// bloccato non si possono leggere. In quel caso la pagina offre lo sblocco qui, senza rimandare altrove.
const noteBloccate = computed(() => {
  const pratica = dettaglio.value
  if (!pratica) return false
  return (
    pratica.esitoPratica?.motivoNotaNonLeggibile === 'DIARIO_BLOCCATO' ||
    pratica.cronologia.some((voce) =>
      voce.note.some((nota) => nota.motivoNonLeggibile === 'DIARIO_BLOCCATO'),
    )
  )
})

const eventiDiarioPerModulo = computed(() =>
  props.eventiDiario ?? eventiDiarioCaricati.value,
)

async function preparaModuloIntegrazioni(): Promise<void> {
  if (!richiestaIntegrazione.value) return
  if (!idUtente.value) {
    erroreConfigurazioneIntegrazioni.value = 'Accedi nuovamente per inviare le integrazioni.'
    return
  }

  try {
    if (!props.gestoreIntegrazioni || !props.eventiDiario) {
      composizioneIntegrazioni ??= creaGestoreIntegrazioniSupabase()
    }
    if (!gestoreIntegrazioni.value && composizioneIntegrazioni) {
      gestoreIntegrazioni.value = composizioneIntegrazioni.gestore
    }
    if (composizioneIntegrazioni && !props.eventiDiario) {
      eventiDiarioCaricati.value = await composizioneIntegrazioni.lettoreDiario.ottieniTuttiEventi(idUtente.value)
    }

    if (!chiavePubblicaCDF.value) {
      const chiave = await (
        composizioneIntegrazioni?.caricaChiavePubblica ?? caricaChiavePubblicaCdfAttiva
      )()
      if (!chiave) {
        erroreConfigurazioneIntegrazioni.value =
          'Chiave pubblica del Consigliere di Fiducia non disponibile: invio non possibile.'
        return
      }
      chiavePubblicaCDF.value = chiave.chiavePubblicaCDF
      keyVersionId.value = chiave.keyVersionId
    }
  } catch {
    erroreConfigurazioneIntegrazioni.value =
      'Impossibile preparare la cifratura o leggere gli eventi del diario per le integrazioni.'
  }
}

const solaLettura = computed(() =>
  dettaglio.value ? isSolaLettura(dettaglio.value.statoCorrente, dettaglio.value.solaLettura) : false
)
const etichettaAllegati = computed(() => {
  const n = dettaglio.value?.numeroAllegati ?? 0
  return n === 1 ? '1 allegato' : `${n} allegati`
})

function tornaAElenco(conErrore = false): void {
  void router.replace({
    name: 'pratiche-utente',
    query: conErrore ? { errore: 'dettaglio' } : undefined,
  })
}

async function carica(): Promise<void> {
  inCaricamento.value = true
  try {
    dettaglio.value = await gestore.ottieniDettaglio(String(route.params.idPratica))
    erroreConfigurazioneIntegrazioni.value = null
    await preparaModuloIntegrazioni()
  } catch {
    // UC_04 4.a1/4.a2: messaggio di errore e reindirizzamento all'elenco generale.
    tornaAElenco(true)
  } finally {
    inCaricamento.value = false
  }
}

async function alInvioCompletato(_risultato: RisultatoInvioIntegrazione): Promise<void> {
  messaggioConfermaIntegrazioni.value = _risultato.notificaCdfInviata
    ? 'Le integrazioni sono state inviate al Consigliere di Fiducia.'
    : 'Le integrazioni sono state salvate, ma la notifica al Consigliere di Fiducia non è stata confermata. Aggiorna il dettaglio.'
  await carica()
}

function alCambioVisibilita(): void {
  if (document.visibilityState === 'visible' && dettaglio.value) {
    void carica()
  }
}

onMounted(() => {
  void carica()
  document.addEventListener('visibilitychange', alCambioVisibilita)
})
onBeforeUnmount(() => document.removeEventListener('visibilitychange', alCambioVisibilita))
</script>

<template>
  <section class="min-h-[calc(100vh-4rem)] bg-[#fdeee8] px-4 py-6">
    <div class="mx-auto max-w-2xl">
      <div class="flex items-center gap-3">
        <button
          type="button"
          class="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-100 bg-white text-slate-900 hover:border-violet-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-700"
          aria-label="Torna all'elenco delle segnalazioni"
          data-testid="indietro"
          @click="tornaAElenco()"
        >
          <i class="pi pi-arrow-left" aria-hidden="true" />
        </button>
        <h1 class="text-2xl font-bold text-slate-900">Dettaglio Segnalazione</h1>
      </div>

      <p v-if="inCaricamento && !dettaglio" class="mt-6 text-slate-700" role="status">
        Caricamento…
      </p>

      <template v-if="dettaglio">
        <div class="mt-4 flex justify-end">
          <BadgeStatoPratica :stato="dettaglio.statoCorrente" />
        </div>
        <p class="mt-2 text-lg text-slate-600" data-testid="codice-pratica">
          {{ dettaglio.codicePratica }}
        </p>

        <Message
          v-if="solaLettura"
          severity="info"
          class="mt-4"
          data-testid="avviso-sola-lettura"
        >
          Questa segnalazione è {{ dettaglio.statoCorrente === 'CHIUSA' ? 'chiusa' : 'archiviata' }}:
          puoi consultarla ma non modificarla.
        </Message>

        <section
          v-if="noteBloccate"
          aria-labelledby="titolo-sblocco-note"
          class="mt-4 flex flex-col gap-3"
          data-testid="sblocco-note"
        >
          <div class="rounded-2xl border border-violet-200 bg-white p-5">
            <h2 id="titolo-sblocco-note" class="text-lg font-bold text-slate-900">
              Sblocca il diario per leggere le note
            </h2>
            <p class="mt-1 text-sm text-slate-700">
              Le note del Consigliere di Fiducia non si trovano nel diario: sono cifrate con la chiave
              del tuo diario, che si apre solo con la tua password. Inseriscila qui sotto e le note
              compariranno in questa pagina.
            </p>
          </div>
          <SbloccoDiario @sbloccato="carica" />
        </section>

        <section
          v-if="dettaglio.esitoPratica"
          aria-labelledby="titolo-esito-utente"
          class="mt-4 rounded-2xl border border-violet-200 bg-white p-5"
          data-testid="esito-chiusura-utente"
        >
          <h2 id="titolo-esito-utente" class="text-lg font-bold text-slate-900">
            Esito della chiusura
          </h2>
          <p class="mt-2 text-base font-semibold text-violet-900" data-testid="esito-utente-valore">
            {{ etichettaEsitoPratica(dettaglio.esitoPratica.esito) }}
          </p>
          <p class="mt-1 text-xs text-slate-600">
            Chiusa il {{ formattaData(dettaglio.esitoPratica.dataChiusura) }}
          </p>
          <p
            v-if="dettaglio.esitoPratica.notaConclusiva"
            class="mt-3 whitespace-pre-line rounded-xl bg-violet-50/70 p-3 text-sm text-slate-800"
            data-testid="esito-utente-nota"
          >
            {{ dettaglio.esitoPratica.notaConclusiva }}
          </p>
          <p
            v-else-if="dettaglio.esitoPratica.motivoNotaNonLeggibile === 'DIARIO_BLOCCATO'"
            class="mt-3 text-sm text-slate-600"
            data-testid="esito-utente-nota-bloccata"
          >
            Sblocca il diario qui sopra per leggere la nota conclusiva del Consigliere di Fiducia.
          </p>
          <p
            v-else-if="dettaglio.esitoPratica.motivoNotaNonLeggibile === 'DECIFRATURA_FALLITA'"
            class="mt-3 text-sm text-slate-600"
            data-testid="esito-utente-nota-errore"
          >
            Impossibile decifrare la nota conclusiva.
          </p>
        </section>

        <dl class="mt-4 grid grid-cols-3 gap-3">
          <div class="rounded-2xl border border-violet-100 bg-white p-4">
            <dt class="text-xs font-bold uppercase tracking-wide text-slate-600">Tipologia</dt>
            <dd class="mt-1 font-bold text-slate-900" data-testid="tipologia">
              {{ etichettaTipologia(dettaglio.tipologia) }}
            </dd>
          </div>
          <div class="rounded-2xl border border-violet-100 bg-white p-4">
            <dt class="text-xs font-bold uppercase tracking-wide text-slate-600">Data invio</dt>
            <dd class="mt-1 font-bold text-slate-900" data-testid="data-invio">
              {{ formattaData(dettaglio.dataInvio) }}
            </dd>
          </div>
          <div class="rounded-2xl border border-violet-100 bg-white p-4">
            <dt class="text-xs font-bold uppercase tracking-wide text-slate-600">Eventi</dt>
            <dd class="mt-1 font-bold text-slate-900" data-testid="numero-allegati">
              {{ etichettaAllegati }}
            </dd>
          </div>
        </dl>

        <div class="mt-4 rounded-2xl border border-violet-100 bg-white">
          <h2 class="border-b border-violet-100 px-5 py-4 text-lg font-bold text-slate-900">
            Cronologia stati
          </h2>
          <div class="px-5 py-5">
            <CronologiaStatiPratica :voci="dettaglio.cronologia" />
          </div>
        </div>

        <div class="mt-4 flex justify-end">
          <Button
            type="button"
            label="Aggiorna"
            icon="pi pi-refresh"
            severity="secondary"
            size="small"
            :loading="inCaricamento"
            data-testid="aggiorna-dettaglio"
            @click="carica"
          />
        </div>

        <Message
          v-if="messaggioConfermaIntegrazioni"
          :severity="messaggioConfermaIntegrazioni.includes('non è stata confermata') ? 'warn' : 'success'"
          class="mt-4"
          data-testid="integrazione-inviata"
        >
          {{ messaggioConfermaIntegrazioni }}
        </Message>

        <section
          v-if="richiestaIntegrazione"
          class="mt-4 rounded-2xl border border-violet-100 bg-white p-5"
          aria-labelledby="titolo-invio-integrazioni"
        >
          <h2 id="titolo-invio-integrazioni" class="mb-4 text-xl font-bold text-slate-900">
            Rispondi alla richiesta di integrazioni
          </h2>
          <Message
            v-if="erroreConfigurazioneIntegrazioni"
            severity="error"
            role="alert"
            data-testid="errore-configurazione-integrazioni"
          >
            {{ erroreConfigurazioneIntegrazioni }}
          </Message>
          <InvioIntegrazioniForm
            v-else-if="chiavePubblicaCDF && keyVersionId && idUtente && gestoreIntegrazioni"
            :richiesta="richiestaIntegrazione"
            :id-utente="idUtente"
            :chiave-pubblica-c-d-f="chiavePubblicaCDF"
            :key-version-id="keyVersionId"
            :eventi-diario="eventiDiarioPerModulo"
            :gestore-integrazioni="gestoreIntegrazioni"
            @integrazione-inviata="alInvioCompletato"
          />
          <p v-else class="text-sm text-slate-700" role="status">
            Preparazione dell'invio cifrato…
          </p>
        </section>
      </template>
    </div>
  </section>
</template>
