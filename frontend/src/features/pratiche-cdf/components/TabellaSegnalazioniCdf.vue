<script setup lang="ts">
import { computed, ref } from 'vue';
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Select from 'primevue/select';
import { classiBadgeStato } from '../domain/stileStatoPratica';
import { ottieniStatoPratica } from '../domain/StatoPraticaState';
import type { RiepilogoPraticaCdf, StatoPraticaCodice } from '../types/pratica';

const props = defineProps<{
  pratiche: RiepilogoPraticaCdf[];
  caricamento: boolean;
}>();

const emit = defineEmits<{
  (e: 'apri-pratica', idPratica: string): void;
}>();

const TUTTE_LE_TIPOLOGIE = 'TUTTE';

const filtroRicerca = ref('');
const filtroStato = ref<StatoPraticaCodice | 'TUTTI'>('TUTTI');
const filtroTipologia = ref<string>(TUTTE_LE_TIPOLOGIE);

const opzioniStato: Array<{ label: string; value: StatoPraticaCodice | 'TUTTI' }> = [
  { label: 'Tutti gli stati', value: 'TUTTI' },
  { label: 'Inviata', value: 'INVIATA' },
  { label: 'Presa in carico', value: 'PRESA_IN_CARICO' },
  { label: 'In lavorazione', value: 'IN_LAVORAZIONE' },
  { label: 'In attesa integrazioni', value: 'IN_ATTESA_INTEGRAZIONI' },
  { label: 'Chiusa', value: 'CHIUSA' },
  { label: 'Archiviata', value: 'ARCHIVIATA' },
];

const opzioniTipologia = computed(() => [
  { label: 'Tutte le tipologie', value: TUTTE_LE_TIPOLOGIE },
  ...[...new Set(props.pratiche.map((p) => p.tipologia))]
    .sort((a, b) => a.localeCompare(b, 'it'))
    .map((tipologia) => ({ label: tipologia, value: tipologia })),
]);

const praticheFiltrate = computed(() => {
  const query = filtroRicerca.value.trim().toLowerCase();
  return props.pratiche.filter((pratica) => {
    const matchStato = filtroStato.value === 'TUTTI' || pratica.statoCorrente === filtroStato.value;
    const matchTipologia =
      filtroTipologia.value === TUTTE_LE_TIPOLOGIE || pratica.tipologia === filtroTipologia.value;
    const matchTesto =
      query.length === 0 ||
      pratica.codicePratica.toLowerCase().includes(query) ||
      pratica.tipologia.toLowerCase().includes(query);
    return matchStato && matchTipologia && matchTesto;
  });
});

const conteggioNuove = computed(
  () =>
    props.pratiche.filter((p) => ottieniStatoPratica(p.statoCorrente).isNuovaDaPrendereInCarico)
      .length,
);

function formattaData(isoDate: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(isoDate));
}

function classeRiga(pratica: RiepilogoPraticaCdf): string {
  return ottieniStatoPratica(pratica.statoCorrente).isNuovaDaPrendereInCarico
    ? 'bg-[#f7f4fd] font-medium'
    : '';
}

function classePulsanteAzione(pratica: RiepilogoPraticaCdf): string {
  const base = 'rounded-lg px-4 py-2 text-sm font-semibold transition-colors';
  return ottieniStatoPratica(pratica.statoCorrente).isNuovaDaPrendereInCarico
    ? `${base} bg-[#7a68b8] text-white hover:bg-[#6a58a8]`
    : `${base} border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100`;
}
</script>

<template>
  <section aria-labelledby="titolo-elenco-segnalazioni" class="space-y-4">
    <div class="flex flex-col gap-3 md:flex-row">
      <InputText
        v-model="filtroRicerca"
        type="search"
        aria-label="Cerca per codice o tipologia"
        placeholder="Cerca per codice o tipologia..."
        class="w-full md:w-96"
        data-testid="filtro-ricerca-cdf"
      />
      <Select
        v-model="filtroStato"
        :options="opzioniStato"
        option-label="label"
        option-value="value"
        aria-label="Filtra per stato"
        class="w-full md:w-60"
      />
      <Select
        v-model="filtroTipologia"
        :options="opzioniTipologia"
        option-label="label"
        option-value="value"
        aria-label="Filtra per tipologia"
        class="w-full md:w-60"
      />
    </div>

    <div
      v-if="!caricamento && pratiche.length === 0"
      role="status"
      aria-live="polite"
      class="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"
      data-testid="empty-state-pratiche"
    >
      <h2 id="titolo-elenco-segnalazioni" class="text-lg font-semibold text-slate-900">
        Nessuna segnalazione ricevuta
      </h2>
      <p class="mt-2 text-sm text-slate-700">
        Al momento non sono presenti pratiche nell'area riservata del Consigliere di Fiducia.
      </p>
    </div>

    <template v-else>
      <Message
        v-if="!caricamento && conteggioNuove === 0"
        severity="info"
        :closable="false"
        data-testid="banner-nessuna-nuova"
      >
        Nessuna nuova segnalazione da prendere in carico: tutte le pratiche ricevute risultano già prese in carico o concluse.
      </Message>

      <div class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <h2 id="titolo-elenco-segnalazioni" class="sr-only">Elenco delle segnalazioni ricevute</h2>

        <DataTable
          :value="praticheFiltrate"
          :loading="caricamento"
          :row-class="classeRiga"
          data-key="id"
          responsive-layout="scroll"
        >
          <template #empty>
            <p class="py-6 text-center text-sm text-slate-700" data-testid="empty-filtro-pratiche">
              Nessuna segnalazione corrisponde ai criteri di filtro selezionati.
            </p>
          </template>

          <Column field="codicePratica" header="CODICE">
            <template #body="{ data }">
              <div class="flex items-center gap-2">
                <span
                  v-if="ottieniStatoPratica(data.statoCorrente).isNuovaDaPrendereInCarico"
                  aria-hidden="true"
                  class="inline-block h-2.5 w-2.5 rounded-full bg-[#7a68b8]"
                />
                <span class="text-base font-bold text-slate-900">{{ data.codicePratica }}</span>
              </div>
            </template>
          </Column>

          <Column field="tipologia" header="TIPOLOGIA">
            <template #body="{ data }">
              <span class="text-base text-slate-800">{{ data.tipologia }}</span>
            </template>
          </Column>

          <Column field="dataRicezione" header="DATA RICEZIONE">
            <template #body="{ data }">
              <time :datetime="data.dataRicezione" class="text-base text-slate-800">
                {{ formattaData(data.dataRicezione) }}
              </time>
            </template>
          </Column>

          <Column field="statoCorrente" header="STATO">
            <template #body="{ data }">
              <span :class="classiBadgeStato(data.statoCorrente)">
                {{ ottieniStatoPratica(data.statoCorrente).etichetta }}
              </span>
            </template>
          </Column>

          <Column header="AZIONE">
            <template #body="{ data }">
              <button
                type="button"
                :class="classePulsanteAzione(data)"
                :aria-label="`${ottieniStatoPratica(data.statoCorrente).etichettaAzioneDashboard} segnalazione ${data.codicePratica}`"
                :data-testid="`azione-pratica-${data.codicePratica}`"
                @click="emit('apri-pratica', data.id)"
              >
                {{ ottieniStatoPratica(data.statoCorrente).etichettaAzioneDashboard }}
              </button>
            </template>
          </Column>
        </DataTable>
      </div>
    </template>
  </section>
</template>
