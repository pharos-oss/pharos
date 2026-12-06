<script setup lang="ts">
import type { KpiDashboardCdf } from '../types/pratica';

defineProps<{
  kpi: KpiDashboardCdf;
}>();
</script>

<template>
  <section aria-label="Riepilogo numerico delle pratiche" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <article
      class="rounded-xl border-2 border-indigo-600 bg-white p-4 shadow-sm"
      data-testid="kpi-nuove-pratiche"
    >
      <p class="text-sm font-medium text-slate-700">Nuove (da prendere in carico)</p>
      <p class="mt-2 text-3xl font-bold text-indigo-700">{{ kpi.nuoveDaPrendereInCarico }}</p>
      <p class="mt-1 text-xs text-slate-600">Segnalazioni in stato «Inviata»</p>
    </article>

    <article class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p class="text-sm font-medium text-slate-700">In lavorazione</p>
      <p class="mt-2 text-3xl font-bold text-slate-900">{{ kpi.inLavorazione }}</p>
      <p class="mt-1 text-xs text-slate-600">Prese in carico o attive</p>
    </article>

    <article class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p class="text-sm font-medium text-slate-700">In attesa integrazioni</p>
      <p class="mt-2 text-3xl font-bold text-amber-800">{{ kpi.inAttesaIntegrazioni }}</p>
      <p class="mt-1 text-xs text-slate-600">In attesa di riscontro utente</p>
    </article>

    <article class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p class="text-sm font-medium text-slate-700">Chiuse (anno corrente)</p>
      <p class="mt-2 text-3xl font-bold text-emerald-800">{{ kpi.chiuseAnnoCorrente }}</p>
      <p class="mt-1 text-xs text-slate-600">Pratiche concluse in sola lettura</p>
    </article>
  </section>
</template>
