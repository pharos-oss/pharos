<script setup lang="ts">
import { etichettaStato } from '../domain/statoPraticaUtente'
import { formattaDataOra } from '../domain/formattazione'
import type { VoceCronologia } from '../types/statoSegnalazione'

defineProps<{ voci: VoceCronologia[] }>()

const MESSAGGI_NOTA_NON_LEGGIBILE = {
  DIARIO_BLOCCATO: 'Sblocca il diario (qui sopra) per leggere questa nota del Consigliere di Fiducia.',
  DECIFRATURA_FALLITA: 'Non è stato possibile decifrare questa nota.',
} as const
</script>

<template>
  <ol class="relative" aria-label="Cronologia degli stati" data-testid="cronologia-stati">
    <li
      v-for="(voce, indice) in voci"
      :key="voce.id"
      class="relative pb-8 pl-10 last:pb-0"
      :aria-current="voce.corrente ? 'step' : undefined"
      data-testid="voce-cronologia"
    >
      <span
        v-if="indice < voci.length - 1"
        class="absolute left-[11px] top-6 h-full w-0.5 bg-violet-200"
        aria-hidden="true"
      />
      <span
        class="absolute left-0 top-1 flex h-6 w-6 items-center justify-center rounded-full text-white"
        :class="voce.corrente ? 'bg-violet-700' : 'bg-emerald-600'"
        aria-hidden="true"
      >
        <i v-if="!voce.corrente" class="pi pi-check text-[10px]" />
        <span v-else class="h-2 w-2 rounded-full bg-white" />
      </span>

      <h3 class="text-lg font-semibold text-slate-900">{{ etichettaStato(voce.stato) }}</h3>
      <p class="text-sm text-slate-600">{{ formattaDataOra(voce.data) }}</p>

      <blockquote
        v-for="nota in voce.note"
        :key="nota.id"
        class="mt-3 rounded-r-xl border-l-4 border-violet-600 bg-violet-50 px-4 py-3"
        data-testid="nota-cdf"
      >
        <p class="text-sm font-bold text-slate-900">Nota del Consigliere di Fiducia:</p>
        <p v-if="nota.testo !== null" class="mt-1 whitespace-pre-line text-slate-800">
          {{ nota.testo }}
        </p>
        <p v-else class="mt-1 text-slate-700" data-testid="nota-non-leggibile">
          {{ MESSAGGI_NOTA_NON_LEGGIBILE[nota.motivoNonLeggibile ?? 'DIARIO_BLOCCATO'] }}
        </p>
      </blockquote>
    </li>
  </ol>
</template>
