<script setup lang="ts">
import { computed, ref } from 'vue';
import Button from 'primevue/button';
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Select from 'primevue/select';
import Tag from 'primevue/tag';
import { ottieniStatoPratica } from '../domain/StatoPraticaState';
import type { RiepilogoPraticaCdf, StatoPraticaCodice } from '../types/pratica';

const props = defineProps<{
  pratiche: RiepilogoPraticaCdf[];
  caricamento: boolean;
}>();

const emit = defineEmits<{
  (e: 'apri-pratica', idPratica: string): void;
}>();

const filtroRicerca = ref('');
const filtroStato = ref<StatoPraticaCodice | 'TUTTI'>('TUTTI');

const opzioniStato: Array<{ label: string; value: StatoPraticaCodice | 'TUTTI' }> = [
  { label: 'Tutti gli stati', value: 'TUTTI' },
  { label: 'Inviata (Nuova)', value: 'INVIATA' },
  { label: 'Presa in carico', value: 'PRESA_IN_CARICO' },
  { label: 'In lavorazione', value: 'IN_LAVORAZIONE' },
  { label: 'In attesa integrazioni', value: 'IN_ATTESA_INTEGRAZIONI' },
  { label: 'Chiusa', value: 'CHIUSA' },
  { label: 'Archiviata', value: 'ARCHIVIATA' },
];

const praticheFiltrate = computed(() => {
  const query = filtroRicerca.value.trim().toLowerCase();
  return props.pratiche.filter((pratica) => {
    const matchStato = filtroStato.value === 'TUTTI' || pratica.statoCorrente === filtroStato.value;
    const matchTesto =
      query.length === 0 ||
      pratica.codicePratica.toLowerCase().includes(query) ||
      pratica.tipologia.toLowerCase().includes(query);
    return matchStato && matchTesto;
  });
});

const conteggioNuove = computed(
  () => props.pratiche.filter((p) => ottieniStatoPratica(p.statoCorrente).isNuovaDaPrendereInCarico).length,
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
    ? 'bg-indigo-50/80 font-medium'
    : '';
}
</script>

<template>
  <section aria-labelledby="titolo-elenco-segnalazioni" class="space-y-4">
    <div class="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-end">
      <div class="flex-1">
        <label for="ricerca-pratica-cdf" class="mb-1 block text-sm font-medium text-slate-800">
          Cerca per codice o tipologia
        </label>
        <InputText
          id="ricerca-pratica-cdf"
          v-model="filtroRicerca"
          placeholder="Es. #SGN-2026-0048 o Molestia morale"
          class="w-full"
        />
      </div>

      <div class="w-full md:w-64">
        <label for="filtro-stato-cdf" class="mb-1 block text-sm font-medium text-slate-800">
          Filtra per stato
        </label>
        <Select
          id="filtro-stato-cdf"
          v-model="filtroStato"
          :options="opzioniStato"
          option-label="label"
          option-value="value"
          class="w-full"
        />
      </div>
    </div>

    <div
      v-if="!caricamento && pratiche.length === 0"
      role="status"
      aria-live="polite"
      class="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center"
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

      <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <h2 id="titolo-elenco-segnalazioni" class="sr-only">
          Elenco delle segnalazioni ricevute
        </h2>

        <DataTable
          :value="praticheFiltrate"
          :loading="caricamento"
          :row-class="classeRiga"
          data-key="id"
          responsive-layout="scroll"
          striped-rows
        >
          <template #empty>
            <p class="py-6 text-center text-sm text-slate-700" data-testid="empty-filtro-pratiche">
              Nessuna segnalazione corrisponde ai criteri di filtro selezionati.
            </p>
          </template>

          <Column field="codicePratica" header="Codice">
            <template #body="{ data }">
              <div class="flex items-center gap-2">
                <span
                  v-if="ottieniStatoPratica(data.statoCorrente).isNuovaDaPrendereInCarico"
                  aria-hidden="true"
                  class="inline-block h-2.5 w-2.5 rounded-full bg-indigo-700"
                />
                <span class="font-mono text-sm font-semibold text-slate-900">
                  {{ data.codicePratica }}
                </span>
              </div>
            </template>
          </Column>

          <Column field="tipologia" header="Tipologia">
            <template #body="{ data }">
              <span class="text-sm text-slate-800">{{ data.tipologia }}</span>
            </template>
          </Column>

          <Column field="dataRicezione" header="Data ricezione">
            <template #body="{ data }">
              <time :datetime="data.dataRicezione" class="text-sm text-slate-800">
                {{ formattaData(data.dataRicezione) }}
              </time>
            </template>
          </Column>

          <Column field="statoCorrente" header="Stato">
            <template #body="{ data }">
              <Tag
                :value="
                  ottieniStatoPratica(data.statoCorrente).isNuovaDaPrendereInCarico
                    ? 'Nuova · Inviata'
                    : ottieniStatoPratica(data.statoCorrente).etichetta
                "
                :severity="ottieniStatoPratica(data.statoCorrente).severitaBadge"
              />
            </template>
          </Column>

          <Column header="Azione">
            <template #body="{ data }">
              <Button
                :label="ottieniStatoPratica(data.statoCorrente).etichettaAzioneDashboard"
                :severity="
                  ottieniStatoPratica(data.statoCorrente).isNuovaDaPrendereInCarico
                    ? 'primary'
                    : 'secondary'
                "
                :outlined="!ottieniStatoPratica(data.statoCorrente).isNuovaDaPrendereInCarico"
                size="small"
                :aria-label="`${ottieniStatoPratica(data.statoCorrente).etichettaAzioneDashboard} segnalazione ${data.codicePratica}`"
                :data-testid="`azione-pratica-${data.codicePratica}`"
                @click="emit('apri-pratica', data.id)"
              />
            </template>
          </Column>
        </DataTable>
      </div>
    </template>
  </section>
</template>
