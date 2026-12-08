<script setup lang="ts">
import Button from 'primevue/button'
import Message from 'primevue/message'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BadgeStatoPratica from '../components/badgeStatoPratica.vue'
import CronologiaStatiPratica from '../components/cronologiaStatiPratica.vue'
import { formattaData } from '../domain/formattazione'
import { isSolaLettura } from '../domain/statoPraticaUtente'
import { etichettaTipologia } from '../domain/tipologia'
import { creaGestoreConsultazioneSupabase } from '../services/adattatoriConsultazioneSupabase'
import type { GestoreConsultazioneSegnalazioni } from '../services/gestoreConsultazioneSegnalazioni'
import type { DettaglioSegnalazione } from '../types/statoSegnalazione'

const props = defineProps<{
  gestoreConsultazione?: GestoreConsultazioneSegnalazioni
}>()

const route = useRoute()
const router = useRouter()
const gestore = props.gestoreConsultazione ?? creaGestoreConsultazioneSupabase()

const dettaglio = ref<DettaglioSegnalazione | null>(null)
const inCaricamento = ref(true)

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
  } catch {
    // UC_04 4.a1/4.a2: messaggio di errore e reindirizzamento all'elenco generale.
    tornaAElenco(true)
  } finally {
    inCaricamento.value = false
  }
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
      </template>
    </div>
  </section>
</template>
