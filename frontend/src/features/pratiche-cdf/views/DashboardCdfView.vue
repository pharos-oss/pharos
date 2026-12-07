<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import Message from 'primevue/message';
import RiepilogoKpiPraticheCard from '../components/RiepilogoKpiPraticheCard.vue';
import TabellaSegnalazioniCdf from '../components/TabellaSegnalazioniCdf.vue';
import { gestorePratichePredefinito, type GestorePratiche } from '../services/GestorePratiche';
import { nuoveDaPrendereInCarico } from '../services/contatoreNuovePratiche';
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

const SETTE_GIORNI_MS = 7 * 24 * 60 * 60 * 1000;

const pratiche = ref<RiepilogoPraticaCdf[]>([]);
const kpi = ref<KpiDashboardCdf>({
  nuoveDaPrendereInCarico: 0,
  inLavorazione: 0,
  inAttesaIntegrazioni: 0,
  chiuseAnnoCorrente: 0,
});
const caricamento = ref(true);
const erroreCaricamento = ref<string | null>(null);

const nuoveUltimaSettimana = computed(() => {
  const soglia = Date.now() - SETTE_GIORNI_MS;
  return pratiche.value.filter(
    (p) => p.statoCorrente === 'INVIATA' && new Date(p.dataRicezione).getTime() >= soglia,
  ).length;
});

async function caricaDashboard(): Promise<void> {
  caricamento.value = true;
  erroreCaricamento.value = null;
  try {
    const risultato = await props.gestorePratiche.ottieniElencoSegnalazioni();
    pratiche.value = risultato.pratiche;
    kpi.value = risultato.kpi;
    nuoveDaPrendereInCarico.value = risultato.kpi.nuoveDaPrendereInCarico;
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
  <main class="max-w-7xl space-y-6 px-6 py-8 lg:px-10">
    <header class="space-y-1">
      <h1 class="text-4xl font-bold text-[#232f54]">Dashboard Segnalazioni</h1>
      <p class="text-lg text-slate-700">Panoramica delle segnalazioni ricevute e in gestione.</p>
    </header>

    <Message
      v-if="erroreCaricamento"
      severity="error"
      :closable="false"
      data-testid="errore-caricamento-elenco"
    >
      {{ erroreCaricamento }}
    </Message>

    <RiepilogoKpiPraticheCard :kpi="kpi" :nuove-ultima-settimana="nuoveUltimaSettimana" />

    <TabellaSegnalazioniCdf
      v-if="!erroreCaricamento"
      :pratiche="pratiche"
      :caricamento="caricamento"
      @apri-pratica="apriDettaglioPratica"
    />

    <footer class="pt-6 text-center text-sm text-slate-700">
      Pannello Consigliere di Fiducia · Accesso registrato nell'Audit Log
    </footer>
  </main>
</template>
