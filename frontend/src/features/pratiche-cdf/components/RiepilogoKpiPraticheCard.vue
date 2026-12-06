<script setup lang="ts">
import { computed } from 'vue';
import type { KpiDashboardCdf } from '../types/pratica';

const props = defineProps<{
  kpi: KpiDashboardCdf;
}>();

const schedeKpi = computed(() => [
  {
    titolo: 'Nuove (da prendere in carico)',
    valore: props.kpi.nuoveDaPrendereInCarico,
    sottotitolo: 'Segnalazioni in stato «Inviata»',
    classeCard: 'border-2 border-indigo-600',
    classeValore: 'text-indigo-700',
    testId: 'kpi-nuove-pratiche',
  },
  {
    titolo: 'In lavorazione',
    valore: props.kpi.inLavorazione,
    sottotitolo: 'Prese in carico o attive',
    classeCard: 'border border-slate-200',
    classeValore: 'text-slate-900',
  },
  {
    titolo: 'In attesa integrazioni',
    valore: props.kpi.inAttesaIntegrazioni,
    sottotitolo: 'In attesa di riscontro utente',
    classeCard: 'border border-slate-200',
    classeValore: 'text-amber-800',
  },
  {
    titolo: 'Chiuse (anno corrente)',
    valore: props.kpi.chiuseAnnoCorrente,
    sottotitolo: 'Pratiche concluse in sola lettura',
    classeCard: 'border border-slate-200',
    classeValore: 'text-emerald-800',
  },
]);
</script>

<template>
  <section aria-label="Riepilogo numerico delle pratiche" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <article
      v-for="scheda in schedeKpi"
      :key="scheda.titolo"
      :class="['rounded-xl bg-white p-4 shadow-sm', scheda.classeCard]"
      :data-testid="scheda.testId"
    >
      <p class="text-sm font-medium text-slate-700">{{ scheda.titolo }}</p>
      <p :class="['mt-2 text-3xl font-bold', scheda.classeValore]">{{ scheda.valore }}</p>
      <p class="mt-1 text-xs text-slate-600">{{ scheda.sottotitolo }}</p>
    </article>
  </section>
</template>
