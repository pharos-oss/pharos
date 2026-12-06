<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import Message from 'primevue/message';
import RiepilogoKpiPraticheCard from '../components/RiepilogoKpiPraticheCard.vue';
import TabellaSegnalazioniCdf from '../components/TabellaSegnalazioniCdf.vue';
import { gestorePratichePredefinito, type GestorePratiche } from '../services/GestorePratiche';
import type { KpiDashboardCdf, RiepilogoPraticaCdf } from '../types/pratica';

const props = withDefaults(
  defineProps<{
    gestorePratiche?: GestorePratiche;
  }>(),
  {
    gestorePratiche: () => gestorePratichePredefinito,
  },
);

const router = useRouter();

const pratiche = ref<RiepilogoPraticaCdf[]>([]);
const kpi = ref<KpiDashboardCdf>({
  nuoveDaPrendereInCarico: 0,
  inLavorazione: 0,
  inAttesaIntegrazioni: 0,
  chiuseAnnoCorrente: 0,
});
const caricamento = ref(true);
const erroreCaricamento = ref<string | null>(null);

async function caricaDashboard(): Promise<void> {
  caricamento.value = true;
  erroreCaricamento.value = null;
  try {
    const risultato = await props.gestorePratiche.ottieniElencoSegnalazioni();
    pratiche.value = risultato.pratiche;
    kpi.value = risultato.kpi;
  } catch {
    erroreCaricamento.value =
      'Impossibile caricare l’elenco delle segnalazioni. Verifica la connessione o i permessi MFA.';
  } finally {
    caricamento.value = false;
  }
}

function apriDettaglioPratica(idPratica: string): void {
  router.push({ name: 'cdf-dettaglio-pratica', params: { idPratica } });
}

onMounted(caricaDashboard);
</script>

<template>
  <main class="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
    <header class="space-y-1">
      <h1 class="text-2xl font-bold text-slate-900">Dashboard Segnalazioni</h1>
      <p class="text-sm text-slate-700">
        Panoramica delle segnalazioni ricevute e in gestione. I contenuti riservati restano cifrati fino all'apertura della singola pratica.
      </p>
    </header>

    <Message v-if="erroreCaricamento" severity="error" :closable="false">
      {{ erroreCaricamento }}
    </Message>

    <RiepilogoKpiPraticheCard :kpi="kpi" />

    <TabellaSegnalazioniCdf
      :pratiche="pratiche"
      :caricamento="caricamento"
      @apri-pratica="apriDettaglioPratica"
    />

    <footer class="border-t border-slate-200 pt-4 text-xs text-slate-600">
      Pharos — Ogni accesso e operazione sulle pratiche viene registrato nel log inalterabile (RNF_L_02).
    </footer>
  </main>
</template>
