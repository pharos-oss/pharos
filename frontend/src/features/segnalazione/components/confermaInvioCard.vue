<script setup lang="ts">
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import type { EsitoInvioSegnalazione } from '../types/segnalazione'

defineProps<{
  esito: EsitoInvioSegnalazione
}>()

const emit = defineEmits<{
  'vai-a-pratiche': []
  'nuova-segnalazione': []
}>()
</script>

<template>
  <section
    aria-live="polite"
    aria-labelledby="titolo-conferma-invio"
    class="flex flex-col gap-5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-6"
  >
    <div class="flex items-center justify-between gap-3">
      <h2 id="titolo-conferma-invio" class="text-xl font-bold text-slate-900">
        Segnalazione inoltrata con successo
      </h2>
      <Tag value="Inviata" severity="success" />
    </div>

    <p class="text-sm text-slate-800">
      Il contenuto è stato cifrato End-to-End sul tuo dispositivo ed è leggibile esclusivamente da te e dal Consigliere di Fiducia, che è stato notificato in forma riservata.
    </p>

    <div class="rounded-lg border border-emerald-300 bg-white p-4">
      <p class="text-xs font-semibold uppercase tracking-wide text-slate-600">
        Codice pratica assegnato
      </p>
      <p class="mt-1 font-mono text-2xl font-bold text-slate-900" data-testid="codice-pratica">
        {{ esito.codicePratica }}
      </p>
      <p class="mt-1 text-xs text-slate-600">
        Conserva questo codice per monitorare l'avanzamento della pratica.
      </p>
    </div>

    <div class="flex flex-wrap gap-3">
      <Button
        type="button"
        label="Monitora stato segnalazioni"
        @click="emit('vai-a-pratiche')"
      />
      <Button
        type="button"
        label="Compila un'altra segnalazione"
        severity="secondary"
        outlined
        @click="emit('nuova-segnalazione')"
      />
    </div>
  </section>
</template>
