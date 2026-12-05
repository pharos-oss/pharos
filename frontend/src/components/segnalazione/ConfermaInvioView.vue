<script setup lang="ts">
import { ref } from 'vue';
import Button from 'primevue/button';
import Tag from 'primevue/tag';
import type { Segnalazione } from '../../types/segnalazione';

const props = defineProps<{
  segnalazione: Segnalazione;
}>();

const emit = defineEmits<{
  (e: 'vai-a-pratiche'): void;
  (e: 'nuova-segnalazione'): void;
}>();

const codiceCopiato = ref(false);

async function copiaCodicePratica(): Promise<void> {
  try {
    await navigator.clipboard.writeText(props.segnalazione.codicePratica);
    codiceCopiato.value = true;
    window.setTimeout(() => {
      codiceCopiato.value = false;
    }, 3000);
  } catch {
    codiceCopiato.value = false;
  }
}

function formattaDataInvio(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return iso;
  return new Intl.DateTimeFormat('it-IT', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(data);
}
</script>

<template>
  <section
    class="mx-auto max-w-2xl space-y-6 rounded-xl border border-emerald-200 bg-white p-6 shadow-sm"
    aria-labelledby="titolo-conferma-invio"
  >
    <div class="space-y-2 border-b border-slate-200 pb-4">
      <Tag severity="success" value="Stato pratica: INVIATA" />
      <h1
        id="titolo-conferma-invio"
        class="text-2xl font-bold text-slate-900"
      >
        Segnalazione inoltrata con successo
      </h1>
      <p class="text-sm text-slate-700">
        La tua segnalazione è stata cifrata End-to-End sul dispositivo e
        presa in carico dal sistema per il Consigliere di Fiducia.
      </p>
    </div>

    <!-- Riquadro Codice Pratica -->
    <div
      class="rounded-lg border border-slate-300 bg-slate-50 p-4"
      role="region"
      aria-label="Codice identificativo della pratica"
    >
      <p class="text-xs font-semibold uppercase tracking-wide text-slate-600">
        Codice Pratica
      </p>
      <div class="mt-2 flex flex-wrap items-center justify-between gap-3">
        <code
          class="rounded bg-white px-3 py-1.5 font-mono text-lg font-bold text-slate-950 ring-1 ring-slate-300"
        >
          {{ segnalazione.codicePratica }}
        </code>

        <Button
          type="button"
          :label="codiceCopiato ? 'Codice copiato' : 'Copia codice'"
          severity="secondary"
          outlined
          size="small"
          @click="copiaCodicePratica"
        />
      </div>

      <p
        v-if="codiceCopiato"
        role="status"
        aria-live="polite"
        class="mt-2 text-xs font-medium text-emerald-800"
      >
        Codice pratica copiato negli appunti.
      </p>

      <p class="mt-3 text-xs text-slate-600">
        Inviata il {{ formattaDataInvio(segnalazione.dataInvio) }}. Conserva
        questo codice per consultare gli aggiornamenti di stato o rispondere a
        eventuali richieste di integrazione del Consigliere di Fiducia.
      </p>
    </div>

    <!-- Azioni successive -->
    <div
      class="flex flex-col-reverse justify-end gap-3 border-t border-slate-200 pt-4 sm:flex-row"
    >
      <Button
        type="button"
        label="Compila un'altra segnalazione"
        severity="secondary"
        outlined
        @click="emit('nuova-segnalazione')"
      />
      <Button
        type="button"
        label="Vai alle mie segnalazioni"
        @click="emit('vai-a-pratiche')"
      />
    </div>
  </section>
</template>