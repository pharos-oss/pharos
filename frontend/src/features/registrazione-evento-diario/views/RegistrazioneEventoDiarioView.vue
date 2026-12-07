<script setup lang="ts">
import { ref } from 'vue';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import NuovoEventoDiarioForm from '../components/NuovoEventoDiarioForm.vue';
import type { GestoreDiario } from '../services/gestoreDiario';

defineProps<{
  diarioId: string;
  dekDiario: CryptoKey;
  gestoreDiario: GestoreDiario;
}>();

const emit = defineEmits<{
  (e: 'vai-a-segnalazione', eventoId: string): void;
  (e: 'torna-home'): void;
}>();

const mostraDialogPostSalvataggio = ref(false);
const ultimoEventoId = ref<string | null>(null);

function onEventoSalvato(eventoId: string): void {
  ultimoEventoId.value = eventoId;
  mostraDialogPostSalvataggio.value = true;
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

    <NuovoEventoDiarioForm
      :diario-id="diarioId"
      :dek-diario="dekDiario"
      :gestore-diario="gestoreDiario"
      @evento-salvato="onEventoSalvato"
    />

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