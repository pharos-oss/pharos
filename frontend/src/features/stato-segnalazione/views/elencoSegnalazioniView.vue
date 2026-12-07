<script setup lang="ts">
import Button from 'primevue/button'
import Message from 'primevue/message'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSessioneStore } from '../../../core/stores/sessione.ts'
import BadgeStatoPratica from '../components/badgeStatoPratica.vue'
import { formattaData } from '../domain/formattazione'
import { etichettaTipologia } from '../domain/tipologia.ts'
import { creaGestoreConsultazioneSupabase } from '../services/adattatoriConsultazioneSupabase'
import type { GestoreConsultazioneSegnalazioni } from '../services/gestoreConsultazioneSegnalazioni'
import type { VoceElenco } from '../types/statoSegnalazione.ts'

const props = defineProps<{
  gestoreConsultazione?: GestoreConsultazioneSegnalazioni
  idUtente?: string
}>()

const router = useRouter()
const route = useRoute()
const sessione = useSessioneStore()

const gestore = props.gestoreConsultazione ?? creaGestoreConsultazioneSupabase()

const voci = ref<VoceElenco[]>([])
const inCaricamento = ref(true)
const errore = ref(false)

// UC_04 4.a2: dopo un errore nel dettaglio l'utente torna qui con un avviso.
const erroreDaDettaglio = computed(() => route.query.errore === 'dettaglio')

async function carica(): Promise<void> {
  inCaricamento.value = true
  errore.value = false
  try {
    voci.value = await gestore.ottieniElenco(props.idUtente ?? sessione.idUtente ?? '')
  } catch {
    errore.value = true
    voci.value = []
  } finally {
    inCaricamento.value = false
  }
}

function apri(voce: VoceElenco): void {
  if (voce.tipo === 'PRATICA') {
    void router.push({ name: 'dettaglio-segnalazione', params: { idPratica: voce.id } })
  }
}

// Lo stato riflette le transizioni del CDF: si riallinea quando l'utente torna sulla scheda.
function alCambioVisibilita(): void {
  if (document.visibilityState === 'visible') {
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
    <div class="mx-auto max-w-3xl">
      <div class="flex items-center justify-between gap-3">
        <h1 class="text-2xl font-bold text-slate-900">Le mie segnalazioni</h1>
        <Button
          type="button"
          label="Aggiorna"
          icon="pi pi-refresh"
          severity="secondary"
          size="small"
          :loading="inCaricamento"
          data-testid="aggiorna-elenco"
          @click="carica"
        />
      </div>

      <Message
        v-if="erroreDaDettaglio"
        severity="warn"
        class="mt-4"
        data-testid="avviso-errore-dettaglio"
      >
        Non è stato possibile caricare i dettagli della segnalazione. Riprova tra qualche istante.
      </Message>

      <Message v-if="errore" severity="error" class="mt-4" data-testid="errore-caricamento-elenco">
        Impossibile caricare le tue segnalazioni. Controlla la connessione e riprova.
      </Message>

      <p v-else-if="inCaricamento" class="mt-6 text-slate-700" role="status">Caricamento…</p>

      <div
        v-else-if="voci.length === 0"
        class="mt-6 rounded-2xl border border-violet-100 bg-white p-6 text-slate-800"
        data-testid="elenco-vuoto"
      >
        <p class="font-semibold">Non hai ancora inviato nessuna segnalazione.</p>
        <p class="mt-1 text-sm text-slate-700">
          Quando invierai una segnalazione, qui potrai seguirne lo stato di avanzamento.
        </p>
      </div>

      <ul v-else class="mt-6 space-y-3" aria-label="Elenco delle segnalazioni">
        <li v-for="voce in voci" :key="voce.id">
          <button
            v-if="voce.tipo === 'PRATICA'"
            type="button"
            class="flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-white p-4 text-left shadow-sm hover:border-violet-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-700"
            data-testid="voce-pratica"
            @click="apri(voce)"
          >
            <span>
              <span class="block text-sm text-slate-600">{{ voce.codicePratica }}</span>
              <span class="block text-lg font-semibold text-slate-900">
                {{ etichettaTipologia(voce.tipologia) }}
              </span>
              <span class="block text-sm text-slate-600">
                Inviata il {{ formattaData(voce.data) }}
              </span>
            </span>
            <span class="flex items-center gap-2">
              <BadgeStatoPratica :stato="voce.stato" />
              <span v-if="voce.solaLettura" class="text-xs font-medium text-slate-700">
                Sola lettura
              </span>
            </span>
          </button>

          <div
            v-else
            class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-white/70 p-4"
            data-testid="voce-bozza"
          >
            <span>
              <span class="block text-lg font-semibold text-slate-900">
                {{ voce.titolo ?? 'Bozza di segnalazione' }}
              </span>
              <span class="block text-sm text-slate-600">
                Ultimo salvataggio il {{ formattaData(voce.data) }}
              </span>
            </span>
            <span class="inline-flex rounded-full bg-slate-200 px-3 py-1 text-sm font-semibold text-slate-900">
              Bozza
            </span>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
