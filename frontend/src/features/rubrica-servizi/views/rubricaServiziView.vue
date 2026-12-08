<script setup lang="ts">
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  categoriePresenti,
  filtraServizi,
  hrefMappa,
  hrefTelefono,
  PRESENTAZIONE_CATEGORIE,
  serviziNazionali,
  urlHttpSicuro,
} from '../domain/rubrica'
import { creaGestoreRubricaSupabase } from '../services/adattatoriRubrica'
import type { GestoreRubrica } from '../services/gestoreRubrica'
import type { CategoriaServizio, FonteElenco, ServizioTerritoriale } from '../types/rubrica'

const props = defineProps<{ gestoreRubrica?: GestoreRubrica }>()

const gestore = props.gestoreRubrica ?? creaGestoreRubricaSupabase()

const servizi = ref<ServizioTerritoriale[]>([])
const fonte = ref<FonteElenco>('RETE')
const inCaricamento = ref(true)
const testo = ref('')
const categoria = ref<CategoriaServizio | null>(null)

const categorie = computed(() => categoriePresenti(servizi.value))
const risultati = computed(() =>
  filtraServizi(servizi.value, { testo: testo.value, categoria: categoria.value })
)
const alternative = computed(() => serviziNazionali(servizi.value))

async function carica(): Promise<void> {
  inCaricamento.value = true
  const esito = await gestore.carica()
  servizi.value = esito.servizi
  fonte.value = esito.fonte
  inCaricamento.value = false
}

function selezionaCategoria(valore: CategoriaServizio | null): void {
  categoria.value = categoria.value === valore ? null : valore
}

// Appena torna la connessione l'elenco viene riallineato.
function allaRiconnessione(): void {
  void carica()
}

onMounted(() => {
  void carica()
  window.addEventListener('online', allaRiconnessione)
})
onBeforeUnmount(() => window.removeEventListener('online', allaRiconnessione))
</script>

<template>
  <section class="min-h-[calc(100vh-4rem)] bg-[#fdeee8] px-4 py-6">
    <div class="mx-auto max-w-3xl">
      <h1 class="text-2xl font-bold text-slate-900">Servizi di supporto</h1>
      <p class="mt-1 text-slate-800">
        Numeri e centri a cui puoi rivolgerti subito, anche senza fare una segnalazione.
      </p>

      <p
        class="mt-4 rounded-2xl border border-violet-100 bg-white p-4 text-sm text-slate-800"
        data-testid="avviso-privacy"
      >
        <i class="pi pi-lock mr-1" aria-hidden="true"></i>
        Consultare questa pagina è privato: non viene inviata nessuna segnalazione né notifica e
        nessun tuo dato viene condiviso con i servizi.
      </p>

      <Message
        v-if="fonte === 'OFFLINE'"
        severity="info"
        class="mt-4"
        data-testid="avviso-offline"
      >
        Non è stato possibile aggiornare l’elenco (connessione assente o servizio non raggiungibile): stai vedendo l’ultimo elenco salvato su questo dispositivo.
      </Message>
      <Message
        v-else-if="fonte === 'EMERGENZA'"
        severity="warn"
        class="mt-4"
        data-testid="avviso-emergenza"
      >
        L’elenco completo non è disponibile al momento. Ti mostriamo i numeri di emergenza.
      </Message>

      <p v-if="inCaricamento" class="mt-6 text-slate-700" role="status">Caricamento…</p>

      <template v-else>
        <div class="mt-4">
          <label for="ricerca-servizi" class="block text-sm font-semibold text-slate-900">
            Cerca per nome, città o zona
          </label>
          <InputText
            id="ricerca-servizi"
            v-model="testo"
            type="search"
            class="mt-1 w-full"
            placeholder="Es. Padova"
            data-testid="ricerca-servizi"
          />
        </div>

        <div class="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filtra per categoria">
          <button
            v-for="c in categorie"
            :key="c"
            type="button"
            class="rounded-full border px-3 py-1 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-700"
            :class="
              categoria === c
                ? 'border-violet-700 bg-violet-700 text-white'
                : 'border-violet-200 bg-white text-slate-900'
            "
            :aria-pressed="categoria === c"
            data-testid="chip-categoria"
            @click="selezionaCategoria(c)"
          >
            {{ PRESENTAZIONE_CATEGORIE[c].etichetta }}
          </button>
        </div>

        <p class="sr-only" role="status" aria-live="polite" data-testid="annuncio-risultati">
          {{
            risultati.length === 0
              ? 'Nessun servizio trovato.'
              : `${risultati.length} ${risultati.length === 1 ? 'servizio trovato' : 'servizi trovati'}.`
          }}
        </p>

        <div
          v-if="risultati.length === 0"
          class="mt-6 rounded-2xl border border-violet-100 bg-white p-5 text-slate-800"
          data-testid="nessun-risultato"
        >
          <p class="font-semibold">Nessun servizio trovato per questa ricerca.</p>
          <p class="mt-1 text-sm">
            Puoi sempre contattare questi servizi, attivi in tutta Italia:
          </p>
        </div>

        <ul
          class="mt-4 space-y-3"
          aria-label="Elenco dei servizi"
          data-testid="elenco-servizi"
        >
          <li
            v-for="s in risultati.length > 0 ? risultati : alternative"
            :key="s.id"
            class="rounded-2xl border border-violet-100 bg-white p-4 shadow-sm"
            data-testid="scheda-servizio"
          >
            <div class="flex items-start gap-3">
              <span
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                :class="PRESENTAZIONE_CATEGORIE[s.categoria].classiIcona"
                aria-hidden="true"
              >
                <i class="pi" :class="PRESENTAZIONE_CATEGORIE[s.categoria].icona"></i>
              </span>
              <div class="min-w-0">
                <h2 class="text-lg font-semibold text-slate-900">{{ s.nome }}</h2>
                <p class="text-sm text-slate-600">
                  {{ PRESENTAZIONE_CATEGORIE[s.categoria].etichetta }}
                </p>
                <p v-if="s.descrizione" class="mt-1 text-sm text-slate-800">{{ s.descrizione }}</p>
                <p v-if="s.indirizzo" class="mt-1 text-sm text-slate-800">{{ s.indirizzo }}</p>
              </div>
            </div>

            <div class="mt-3 flex flex-wrap gap-2">
              <a
                v-if="s.telefono"
                :href="hrefTelefono(s.telefono)"
                class="rounded-full bg-violet-700 px-4 py-2 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
                data-testid="azione-chiama"
              >
                Chiama {{ s.telefono }}
              </a>
              <a
                v-if="s.email"
                :href="`mailto:${s.email}`"
                class="rounded-full border border-violet-300 px-4 py-2 text-sm font-semibold text-slate-900"
                data-testid="azione-scrivi"
              >
                Scrivi
              </a>
              <a
                v-if="urlHttpSicuro(s.url)"
                :href="urlHttpSicuro(s.url) ?? undefined"
                target="_blank"
                rel="noopener noreferrer"
                class="rounded-full border border-violet-300 px-4 py-2 text-sm font-semibold text-slate-900"
                data-testid="azione-sito"
              >
                Sito web<span class="sr-only"> (si apre in una nuova scheda)</span>
              </a>
              <a
                v-if="s.indirizzo && fonte === 'RETE'"
                :href="hrefMappa(s.indirizzo)"
                target="_blank"
                rel="noopener noreferrer"
                class="rounded-full border border-violet-300 px-4 py-2 text-sm font-semibold text-slate-900"
                data-testid="azione-mappa"
              >
                Mostra sulla mappa<span class="sr-only"> (si apre in una nuova scheda)</span>
              </a>
            </div>
          </li>
        </ul>

        <div class="mt-6 text-center">
          <Button
            type="button"
            label="Aggiorna elenco"
            icon="pi pi-refresh"
            severity="secondary"
            size="small"
            data-testid="aggiorna-rubrica"
            @click="carica"
          />
        </div>
      </template>
    </div>
  </section>
</template>
