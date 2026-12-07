<script setup lang="ts">
import { computed } from 'vue';
import type { KpiDashboardCdf } from '../types/pratica';

const props = withDefaults(
  defineProps<{
    kpi: KpiDashboardCdf;
    nuoveUltimaSettimana?: number;
  }>(),
  { nuoveUltimaSettimana: 0 },
);

const schedeKpi = computed(() => [
  {
    titolo: 'Nuove (da prendere in carico)',
    valore: props.kpi.nuoveDaPrendereInCarico,
    sottotitolo: `+${props.nuoveUltimaSettimana} questa settimana`,
    classeValore: 'text-[#6d5bb0]',
    testId: 'kpi-nuove-pratiche',
  },
  {
    titolo: 'In lavorazione',
    valore: props.kpi.inLavorazione + props.kpi.inAttesaIntegrazioni,
    sottotitolo: `di cui ${props.kpi.inAttesaIntegrazioni} in attesa integrazioni`,
    classeValore: 'text-[#4a63b0]',
    testId: 'kpi-in-lavorazione',
  },
  {
    titolo: 'In attesa integrazioni',
    valore: props.kpi.inAttesaIntegrazioni,
    sottotitolo: 'Risposta attesa entro 7gg',
    classeValore: 'text-[#9a5b0a]',
    testId: 'kpi-in-attesa-integrazioni',
  },
  {
    titolo: 'Chiuse (anno corrente)',
    valore: props.kpi.chiuseAnnoCorrente,
    sottotitolo: 'Pratiche concluse in sola lettura',
    classeValore: 'text-[#2f7d4a]',
    testId: 'kpi-chiuse',
  },
]);
</script>

<template>
  <section
    aria-label="Riepilogo numerico delle pratiche"
    class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
  >
    <article
      v-for="scheda in schedeKpi"
      :key="scheda.titolo"
      class="rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm"
      :data-testid="scheda.testId"
    >
      <p class="text-base text-slate-700">{{ scheda.titolo }}</p>
      <p :class="['mt-2 text-5xl font-bold', scheda.classeValore]">{{ scheda.valore }}</p>
      <p class="mt-2 text-sm text-slate-600">{{ scheda.sottotitolo }}</p>
    </article>
  </section>
</template>
