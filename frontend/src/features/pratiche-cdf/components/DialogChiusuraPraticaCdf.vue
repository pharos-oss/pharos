<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import {
  OPZIONI_ESITO_PRATICA,
  richiedeNotaConclusivaObbligatoria,
} from '../domain/esitoPratica';
import type { EsitoPraticaCodice } from '../types/pratica';

const props = defineProps<{
  visibile: boolean;
  codicePratica: string;
  errore: string | null;
  inCorso: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:visibile', value: boolean): void;
  (e: 'conferma-chiusura', payload: { esito: EsitoPraticaCodice; notaConclusiva: string }): void;
}>();

const esitoSelezionato = ref<EsitoPraticaCodice | null>(null);
const notaConclusiva = ref('');
const erroreValidazione = ref<string | null>(null);

const notaObbligatoria = computed(() => richiedeNotaConclusivaObbligatoria(esitoSelezionato.value));

watch(
  () => props.visibile,
  (aperto) => {
    if (aperto) {
      esitoSelezionato.value = null;
      notaConclusiva.value = '';
      erroreValidazione.value = null;
    }
  },
);

watch([esitoSelezionato, notaConclusiva], () => {
  if (erroreValidazione.value) {
    erroreValidazione.value = null;
  }
});

function inviaForm(): void {
  if (!esitoSelezionato.value) {
    erroreValidazione.value = 'Seleziona un esito finale prima di procedere alla chiusura.';
    return;
  }

  const notaPulita = notaConclusiva.value.trim();
  if (notaObbligatoria.value && notaPulita.length === 0) {
    erroreValidazione.value =
      'Per l\'esito "Non procedibile" è obbligatorio inserire una nota conclusiva motivata.';
    return;
  }

  erroreValidazione.value = null;
  emit('conferma-chiusura', {
    esito: esitoSelezionato.value,
    notaConclusiva: notaPulita,
  });
}
</script>

<template>
  <Dialog
    :visible="props.visibile"
    modal
    :header="`Chiudi pratica ${props.codicePratica}`"
    :style="{ width: '36rem', maxWidth: '95vw' }"
    data-testid="dialog-chiusura-pratica"
    @update:visible="emit('update:visibile', $event)"
  >
    <form class="space-y-5" novalidate @submit.prevent="inviaForm">
      <Message severity="warn" :closable="false">
        Una volta chiusa, la pratica passerà in sola lettura e non sarà più modificabile né dal
        Consigliere di Fiducia né dall'utente. La chiusura e l'esito saranno registrati
        immodificabilmente nell'Audit Log.
      </Message>

      <Message
        v-if="erroreValidazione"
        severity="error"
        :closable="false"
        role="alert"
        data-testid="errore-validazione-chiusura"
      >
        {{ erroreValidazione }}
      </Message>

      <Message
        v-if="props.errore"
        severity="error"
        :closable="false"
        role="alert"
        data-testid="errore-server-chiusura"
      >
        {{ props.errore }}
      </Message>

      <fieldset class="space-y-3">
        <legend class="text-sm font-semibold text-slate-900">
          Esito finale della pratica <span class="text-red-700" aria-hidden="true">*</span>
        </legend>

        <div class="space-y-2">
          <label
            v-for="opzione in OPZIONI_ESITO_PRATICA"
            :key="opzione.codice"
            :for="`esito-${opzione.codice}`"
            class="flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors"
            :class="
              esitoSelezionato === opzione.codice
                ? 'border-[#6d5bb0] bg-[#f8f7fd]'
                : 'border-slate-200 bg-white hover:border-slate-300'
            "
          >
            <input
              :id="`esito-${opzione.codice}`"
              v-model="esitoSelezionato"
              type="radio"
              name="esito-pratica"
              :value="opzione.codice"
              class="mt-1 h-4 w-4 accent-[#6d5bb0]"
              :data-testid="`radio-esito-${opzione.codice}`"
            />
            <span>
              <span class="block text-sm font-semibold text-slate-900">{{ opzione.etichetta }}</span>
              <span class="block text-xs text-slate-600">{{ opzione.descrizione }}</span>
            </span>
          </label>
        </div>
      </fieldset>

      <div>
        <label
          for="nota-conclusiva-pratica"
          class="mb-1 block text-sm font-semibold text-slate-900"
        >
          Nota conclusiva
          <span v-if="notaObbligatoria" class="text-red-700">(obbligatoria)</span>
          <span v-else class="font-normal text-slate-600">(facoltativa)</span>
        </label>
        <textarea
          id="nota-conclusiva-pratica"
          v-model="notaConclusiva"
          rows="4"
          :aria-required="notaObbligatoria"
          class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#6d5bb0] focus:outline-none focus:ring-2 focus:ring-[#6d5bb0]/30"
          :placeholder="
            notaObbligatoria
              ? 'Inserisci la motivazione dettagliata della non procedibilità...'
              : 'Inserisci eventuali note conclusive visibili in forma cifrata E2EE...'
          "
          data-testid="input-nota-conclusiva"
        />
        <p class="mt-1 text-xs text-slate-600">
          La nota conclusiva viene cifrata End-to-End nel browser prima dell'invio.
        </p>
      </div>

      <div class="flex justify-end gap-2 pt-2">
        <Button
          type="button"
          label="Annulla"
          severity="secondary"
          outlined
          :disabled="props.inCorso"
          data-testid="btn-annulla-chiusura"
          @click="emit('update:visibile', false)"
        />
        <Button
          type="submit"
          label="Conferma chiusura"
          icon="pi pi-lock"
          :loading="props.inCorso"
          :disabled="props.inCorso"
          data-testid="btn-conferma-chiusura"
        />
      </div>
    </form>
  </Dialog>
</template>
