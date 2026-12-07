<script setup lang="ts">
import { ref, watch } from 'vue';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import Message from 'primevue/message';
import type { GestoreBozze } from '../services/gestoreBozze';
import type { BozzaInChiaro, RiepilogoBozza } from '../types/bozza';

const props = defineProps<{
  utenteId: string;
  dekUtente: CryptoKey;
  gestoreBozze: GestoreBozze;
  bozzaAttiva?: RiepilogoBozza | null;
  avvisoEventiRimossi?: string | null;
}>();

const emit = defineEmits<{
  (e: 'bozza-salvata', bozzaId: string): void;
  (e: 'procedi-invio', payload: { bozzaId: string; contenuto: BozzaInChiaro }): void;
}>();

const bozzaId = ref<string | undefined>(undefined);
const tipologia = ref('');
const descrizione = ref('');
const eventiDiarioIds = ref<string[]>([]);

const messaggioSuccesso = ref<string | null>(null);
const errore = ref<string | null>(null);
const salvataggioInCorso = ref(false);

function caricaDaBozza(bozza: RiepilogoBozza | null | undefined): void {
  errore.value = null;
  messaggioSuccesso.value = null;

  if (!bozza) {
    bozzaId.value = undefined;
    tipologia.value = '';
    descrizione.value = '';
    eventiDiarioIds.value = [];
    return;
  }

  bozzaId.value = bozza.id;
  tipologia.value = bozza.contenuto.tipologia;
  descrizione.value = bozza.contenuto.descrizione;
  eventiDiarioIds.value = [...bozza.contenuto.eventiDiarioIds];
}

watch(() => props.bozzaAttiva, caricaDaBozza, { immediate: true });

function costruisciContenuto(): BozzaInChiaro {
  return {
    tipologia: tipologia.value,
    descrizione: descrizione.value,
    eventiDiarioIds: [...eventiDiarioIds.value],
  };
}

function formattaErrore(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Errore durante il salvataggio della bozza. I dati sono stati mantenuti.';
}

async function eseguiSalvataggio(): Promise<void> {
  const res = await props.gestoreBozze.salvaBozza({
    bozzaId: bozzaId.value,
    utenteId: props.utenteId,
    dekUtente: props.dekUtente,
    contenuto: costruisciContenuto(),
  });

  bozzaId.value = res.id;
  const dataLocale = new Date(res.ultimoSalvataggio).toLocaleString('it-IT');
  messaggioSuccesso.value = `Bozza salvata in forma cifrata (${dataLocale}).`;
  emit('bozza-salvata', res.id);
}

async function onSalvaBozza(): Promise<void> {
  errore.value = null;
  messaggioSuccesso.value = null;
  salvataggioInCorso.value = true;

  try {
    await eseguiSalvataggio();
  } catch (err) {
    errore.value = formattaErrore(err);
  } finally {
    salvataggioInCorso.value = false;
  }
}

function onProcediInvio(): void {
  if (!bozzaId.value) return;
  emit('procedi-invio', {
    bozzaId: bozzaId.value,
    contenuto: costruisciContenuto(),
  });
}
</script>

<template>
  <form class="flex flex-col gap-4 max-w-xl" @submit.prevent="onSalvaBozza" novalidate>
    <Message v-if="errore" severity="error" role="alert" aria-live="assertive">
      {{ errore }}
    </Message>

    <Message v-if="avvisoEventiRimossi" severity="warn" role="alert" aria-live="polite">
      {{ avvisoEventiRimossi }}
    </Message>

    <Message v-if="messaggioSuccesso" severity="success" role="status" aria-live="polite">
      {{ messaggioSuccesso }}
    </Message>

    <div class="flex flex-col gap-1">
      <label for="bozza-tipologia" class="font-medium">Tipologia</label>
      <InputText
        id="bozza-tipologia"
        v-model="tipologia"
        placeholder="Es. Molestia morale, Mobbing"
      />
    </div>

    <div class="flex flex-col gap-1">
      <label for="bozza-descrizione" class="font-medium">Descrizione</label>
      <Textarea
        id="bozza-descrizione"
        v-model="descrizione"
        rows="5"
        autoResize
      />
    </div>

    <p v-if="eventiDiarioIds.length > 0" class="text-sm text-gray-600">
      Eventi dal diario collegati alla bozza: {{ eventiDiarioIds.length }}
    </p>

    <div class="flex flex-wrap gap-3">
      <Button
        type="submit"
        label="Salva bozza"
        severity="secondary"
        :loading="salvataggioInCorso"
      />
      <Button
        v-if="bozzaId"
        type="button"
        label="Procedi con l'invio"
        @click="onProcediInvio"
      />
    </div>
  </form>
</template>