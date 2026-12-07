<script setup lang="ts">
import { computed } from 'vue'
import { PRESENTAZIONE_STATI } from '../domain/statoPraticaUtente'
import type { StatoPraticaCodice } from '../types/statoSegnalazione'

const props = defineProps<{ stato: StatoPraticaCodice }>()

const presentazione = computed(() => PRESENTAZIONE_STATI[props.stato])
</script>

<template>
  <span
    class="inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold"
    :class="presentazione.classiBadge"
    data-testid="badge-stato"
  >
    {{ presentazione.etichetta }}
  </span>
</template>
