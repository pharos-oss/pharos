<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import { useSessioneStore } from '../../../core/stores/sessione';
import NuovoEventoDiarioForm from '../components/NuovoEventoDiarioForm.vue';
import { GestoreDiario, type EventoDiarioVisualizzato } from '../services/gestoreDiario';

const sessione = useSessioneStore();
const gestoreDiario = new GestoreDiario();

const emit = defineEmits<{
  (e: 'vai-a-segnalazione', eventoId: string): void;
  (e: 'torna-home'): void;
}>();

const idUtente = computed(() => sessione.idUtente ?? '');
const diarioId = computed(() => sessione.idDiario ?? '');
const diarioDisponibile = computed(
  () =>
    sessione.isAutenticato &&
    sessione.ruolo === 'UTENTE' &&
    sessione.diarioSbloccato &&
    idUtente.value.length > 0 &&
    diarioId.value.length > 0
);
const eventi = ref<EventoDiarioVisualizzato[]>([]);
const erroreCaricamento = ref<string | null>(null);
const mostraDialogPostSalvataggio = ref(false);
const ultimoEventoId = ref<string | null>(null);

async function aggiornaEventi(): Promise<void> {
  if (!diarioDisponibile.value) {
    eventi.value = [];
    return;
  }
  try {
    eventi.value = await gestoreDiario.ottieniEventi(idUtente.value);
    erroreCaricamento.value = null;
  } catch {
    erroreCaricamento.value = 'Impossibile caricare gli eventi locali del diario.';
  }
}

async function sincronizzaEventi(): Promise<void> {
  if (!diarioDisponibile.value || !navigator.onLine) return;
  try {
    await gestoreDiario.sincronizzaPendenti(idUtente.value, true);
    await aggiornaEventi();
  } catch {
    erroreCaricamento.value =
      'Eventi conservati in locale; sincronizzazione non riuscita. Riproverà alla riconnessione.';
  }
}

function onEventoSalvato(eventoId: string): void {
  ultimoEventoId.value = eventoId;
  mostraDialogPostSalvataggio.value = true;
  void aggiornaEventi();
}

function procediConSegnalazione(): void {
  if (!ultimoEventoId.value) return;
  mostraDialogPostSalvataggio.value = false;
  emit('vai-a-segnalazione', ultimoEventoId.value);
}

function mantieniSoloNelDiario(): void {
  mostraDialogPostSalvataggio.value = false;
  emit('torna-home');
}

watch(
  () => [diarioDisponibile.value, idUtente.value],
  () => {
    void aggiornaEventi();
    void sincronizzaEventi();
  },
  { immediate: true }
);

onMounted(() => window.addEventListener('online', sincronizzaEventi));
onUnmounted(() => window.removeEventListener('online', sincronizzaEventi));
</script>

<template>
  <main class="p-4 sm:p-6 max-w-2xl mx-auto flex flex-col gap-6">
    <header class="flex flex-col gap-1">
      <h1 class="text-2xl font-bold">Registra un nuovo evento nel diario</h1>
      <p class="text-sm text-gray-600">
        L'evento e gli allegati vengono salvati in forma cifrata nel tuo diario personale e non
        sono visibili al Consigliere di Fiducia finché non scegli di inviare una segnalazione.
      </p>
    </header>

    <Message v-if="!diarioDisponibile" severity="info" role="status">
      Accedi e sblocca il tuo diario per registrare o consultare gli eventi.
    </Message>

    <template v-else>
      <NuovoEventoDiarioForm
        :id-utente="idUtente"
        :diario-id="diarioId"
        :gestore-diario="gestoreDiario"
        @evento-salvato="onEventoSalvato"
      />

      <section aria-labelledby="eventi-diario-titolo" class="flex flex-col gap-3">
        <h2 id="eventi-diario-titolo" class="text-xl font-semibold">Eventi del diario</h2>
        <Message v-if="erroreCaricamento" severity="error" role="alert">
          {{ erroreCaricamento }}
        </Message>
        <p v-else-if="eventi.length === 0" class="text-sm text-gray-600">
          Non hai ancora registrato eventi nel diario.
        </p>
        <ol v-else class="flex flex-col gap-3">
          <li
            v-for="evento in eventi"
            :key="evento.id"
            class="rounded border border-slate-200 bg-white p-4"
          >
            <div class="flex flex-wrap justify-between gap-2">
              <h3 class="font-semibold">{{ evento.data }} — {{ evento.ora }}</h3>
              <span class="text-sm">{{ evento.stato.replaceAll('_', ' ') }}</span>
            </div>
            <p class="text-sm text-gray-600">{{ evento.luogo }}</p>
            <p class="mt-2 whitespace-pre-wrap">{{ evento.descrizione }}</p>
            <p class="mt-2 text-xs text-gray-600" aria-live="polite">
              {{
                evento.syncStatus === 'synced'
                  ? 'Sincronizzato'
                  : evento.syncStatus === 'error'
                    ? 'Sincronizzazione non riuscita; riproverà alla riconnessione'
                    : 'In attesa di sincronizzazione'
              }}
            </p>
          </li>
        </ol>
      </section>
    </template>

    <Dialog
      v-model:visible="mostraDialogPostSalvataggio"
      modal
      header="Evento salvato nel diario"
      :closable="false"
      class="w-full max-w-md"
    >
      <p class="mb-4 text-sm">
        L'evento è stato cifrato e salvato nel tuo diario delle evidenze. Vuoi inviare ora una
        segnalazione al Consigliere di Fiducia?
      </p>
      <div class="flex flex-wrap gap-3 justify-end">
        <Button
          type="button"
          label="No, torna alla Home"
          severity="secondary"
          @click="mantieniSoloNelDiario"
        />
        <Button
          type="button"
          label="Sì, avvia segnalazione"
          @click="procediConSegnalazione"
        />
      </div>
    </Dialog>
  </main>
</template>