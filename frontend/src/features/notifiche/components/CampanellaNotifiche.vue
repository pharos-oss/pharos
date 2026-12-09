<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '../../../core/supabase/client'
import { useSessioneStore } from '../../../core/stores/sessione'
import { ClientNotifiche, type NotificaClient, type TrasportoNotifiche } from '../services/clientNotifiche'
import { PreferenzeNotifiche, type TrasportoPreferenze } from '../services/preferenzeNotifiche'
import { preferenzeSupabase, trasportoSupabase } from '../services/trasportoSupabase'

// I trasporti si possono passare dall'esterno (test); di norma si usano quelli di Supabase.
const props = defineProps<{
  trasporto?: TrasportoNotifiche
  trasportoPreferenze?: TrasportoPreferenze
  /** «scura» per le intestazioni su sfondo scuro (area CDF); di default «chiara». */
  variante?: 'chiara' | 'scura'
}>()

const router = useRouter()
const sessione = useSessioneStore()

const TITOLI: Record<NotificaClient['tipo'], string> = {
  PRESA_IN_CARICO: 'Segnalazione presa in carico',
  AGGIORNAMENTO: 'Aggiornamento sulla tua segnalazione',
  INTEGRAZIONI_RICHIESTE: 'Richieste di integrazioni',
  CHIUSURA: 'Pratica chiusa',
  NUOVA_SEGNALAZIONE: 'Nuova segnalazione',
  INTEGRAZIONI_RICEVUTE: 'Integrazioni ricevute',
  ITER_INTERROTTO: 'Iter interrotto',
}

const aperto = ref(false)
const elenco = ref<NotificaClient[]>([])
const emailAttiva = ref(false)
const errore = ref<string | null>(null)

let client: ClientNotifiche | null = null
let preferenze: PreferenzeNotifiche | null = null
let smetti: (() => void) | null = null

const nonLette = computed(() => elenco.value.filter((n) => !n.letta).length)

const classiPulsante = computed(() =>
  props.variante === 'scura'
    ? 'border-white/40 text-white hover:bg-white/10'
    : 'border-slate-300 text-slate-700 hover:bg-slate-100',
)

function creaTrasporti(): { n: TrasportoNotifiche; p: TrasportoPreferenze } | null {
  if (props.trasporto && props.trasportoPreferenze) return { n: props.trasporto, p: props.trasportoPreferenze }
  if (!supabase || !sessione.idUtente) return null
  return { n: trasportoSupabase(supabase, sessione.idUtente), p: preferenzeSupabase(supabase, sessione.idUtente) }
}

onMounted(async () => {
  const trasporti = creaTrasporti()
  if (!trasporti) return
  client = new ClientNotifiche(trasporti.n)
  preferenze = new PreferenzeNotifiche(trasporti.p)
  smetti = client.alCambiamento(() => {
    elenco.value = [...(client?.elenco ?? [])]
  })
  try {
    await client.avvia()
    await preferenze.carica()
    emailAttiva.value = preferenze.emailAttiva
  } catch {
    errore.value = 'Notifiche non disponibili al momento.'
  }
})

onUnmounted(() => {
  smetti?.()
  client?.ferma()
})

async function apri(n: NotificaClient): Promise<void> {
  errore.value = null
  try {
    if (!n.letta) await client?.segnaLetta(n.id)
  } catch {
    errore.value = 'Impossibile segnare la notifica come letta.'
    return
  }
  if (n.idPratica) {
    aperto.value = false
    // Il CDF apre il dettaglio nella sua area; l'utente nella propria.
    const base = sessione.ruolo === 'CDF' ? '/cdf/pratiche' : '/pratiche'
    await router.push(`${base}/${n.idPratica}`)
  }
}

async function cambiaEmail(evento: Event): Promise<void> {
  const attiva = (evento.target as HTMLInputElement).checked
  errore.value = null
  try {
    if (attiva) await preferenze?.attivaEmail()
    else await preferenze?.disattivaEmail()
    emailAttiva.value = preferenze?.emailAttiva ?? attiva
  } catch {
    errore.value = 'Impossibile salvare la preferenza.'
    emailAttiva.value = preferenze?.emailAttiva ?? false
  }
}

function formatta(iso: string): string {
  return new Date(iso).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })
}
</script>

<template>
  <div class="relative">
    <button
      type="button"
      class="relative inline-flex h-9 w-9 items-center justify-center rounded-full border focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7a68b8]"
      :class="classiPulsante"
      :aria-label="`Notifiche: ${nonLette} da leggere`"
      :aria-expanded="aperto"
      data-testid="btn-notifiche"
      @click="aperto = !aperto"
    >
      <i class="pi pi-bell" aria-hidden="true" />
      <span
        v-if="nonLette > 0"
        class="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white"
        data-testid="badge-notifiche"
      >
        {{ nonLette }}
      </span>
    </button>

    <section
      v-if="aperto"
      class="absolute right-0 z-40 mt-2 w-80 rounded border border-slate-200 bg-white p-3 shadow-lg"
      aria-label="Elenco notifiche"
      data-testid="pannello-notifiche"
    >
      <p v-if="errore" class="mb-2 text-sm text-red-700" role="alert" data-testid="errore-notifiche">{{ errore }}</p>

      <p v-if="elenco.length === 0" class="py-4 text-center text-sm text-slate-600" data-testid="nessuna-notifica">
        Nessuna notifica.
      </p>
      <ul v-else class="max-h-72 divide-y divide-slate-100 overflow-y-auto">
        <li v-for="n in elenco" :key="n.id">
          <button
            type="button"
            class="flex w-full flex-col gap-1 px-1 py-2 text-left hover:bg-slate-50"
            :data-testid="`notifica-${n.id}`"
            @click="apri(n)"
          >
            <span class="flex items-center gap-2 text-sm" :class="n.letta ? 'text-slate-600' : 'font-semibold text-slate-900'">
              <span v-if="!n.letta" class="h-2 w-2 rounded-full bg-blue-600" aria-label="Non letta" />
              {{ TITOLI[n.tipo] }}
            </span>
            <span class="text-xs text-slate-600">{{ n.messaggioGenerico }}</span>
            <span class="text-xs text-slate-500">{{ formatta(n.dataInvio) }}</span>
          </button>
        </li>
      </ul>

      <label class="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 text-sm text-slate-700">
        <input type="checkbox" :checked="emailAttiva" data-testid="check-email" @change="cambiaEmail" />
        Ricevi le notifiche anche per e-mail
      </label>
    </section>
  </div>
</template>
