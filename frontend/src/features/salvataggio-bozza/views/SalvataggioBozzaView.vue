<script setup lang="ts">
import { onMounted, ref } from 'vue';
import Button from 'primevue/button';
import Message from 'primevue/message';
import BozzaSegnalazioneForm from '../components/BozzaSegnalazioneForm.vue';
import type { GestoreBozze } from '../services/gestoreBozze';
import type { BozzaInChiaro, RiepilogoBozza } from '../types/bozza';

const props = defineProps<{
  utenteId: string;
  dekUtente: CryptoKey;
  gestoreBozze: GestoreBozze;
}>();

const emit = defineEmits<{
  (e: 'procedi-invio', payload: { bozzaId: string; contenuto: BozzaInChiaro }): void;
}>();

const bozze = ref<RiepilogoBozza[]>([]);
const bozzaSelezionata = ref<RiepilogoBozza | null>(null);
const avvisoEventiRimossi = ref<string | null>(null);
const erroreElenco = ref<string | null>(null);

function formattaErrore(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  return fallback;
}

async function caricaElenco(): Promise<void> {
  erroreElenco.value = null;
  try {
    bozze.value = await props.gestoreBozze.elencaBozze(props.dekUtente);
  } catch (err) {
    erroreElenco.value = formattaErrore(err, 'Errore nel caricamento delle bozze.');
  }
}

async function onRiprendiBozza(bozzaId: string): Promise<void> {
  erroreElenco.value = null;
  avvisoEventiRimossi.value = null;

  try {
    const res = await props.gestoreBozze.riprendiBozza(bozzaId, props.dekUtente);
    bozzaSelezionata.value = res.bozza;
    if (res.eventiRimossiIds.length > 0) {
      avvisoEventiRimossi.value =
        `${res.eventiRimossiIds.length} evento/i precedentemente allegati sono stati rimossi dal diario e scollegati da questa bozza.`;
    }
  } catch (err) {
    erroreElenco.value = formattaErrore(err, 'Errore nella ripresa della bozza.');
  }
}

async function onEliminaBozza(bozzaId: string): Promise<void> {
  erroreElenco.value = null;
  try {
    await props.gestoreBozze.eliminaBozza(bozzaId);
    if (bozzaSelezionata.value?.id === bozzaId) {
      bozzaSelezionata.value = null;
    }
    await caricaElenco();
  } catch (err) {
    erroreElenco.value = formattaErrore(err, 'Errore durante l’eliminazione della bozza.');
  }
}

function onProcediInvio(payload: { bozzaId: string; contenuto: BozzaInChiaro }): void {
  emit('procedi-invio', payload);
}

onMounted(caricaElenco);
</script>

<template>
  <main class="p-4 sm:p-6 max-w-2xl mx-auto flex flex-col gap-6">
    <header class="flex flex-col gap-1">
      <h1 class="text-2xl font-bold">Bozze di segnalazione</h1>
      <p class="text-sm text-gray-600">
        Le bozze sono salvate in forma cifrata e visibili solo a te. Nessuna notifica viene
        inviata al Consigliere di Fiducia finché non confermi l'invio definitivo.
      </p>
    </header>

    <Message v-if="erroreElenco" severity="error" role="alert" aria-live="assertive">
      {{ erroreElenco }}
    </Message>

    <section class="flex flex-col gap-2">
      <h2 class="text-lg font-semibold">Le mie bozze salvate</h2>
      <p v-if="bozze.length === 0" class="text-sm text-gray-600">
        Nessuna bozza salvata al momento.
      </p>
      <ul v-else class="flex flex-col gap-2">
        <li
          v-for="bozza in bozze"
          :key="bozza.id"
          class="flex items-center justify-between p-3 border rounded"
        >
          <div>
            <p class="font-medium">{{ bozza.contenuto.tipologia || 'Senza tipologia' }}</p>
            <p class="text-xs text-gray-600">
              Ultimo salvataggio: {{ new Date(bozza.ultimoSalvataggio).toLocaleString('it-IT') }}
            </p>
          </div>
          <div class="flex gap-2">
            <Button
              type="button"
              label="Riprendi"
              size="small"
              @click="onRiprendiBozza(bozza.id)"
            />
            <Button
              type="button"
              label="Elimina"
              severity="danger"
              text
              size="small"
              @click="onEliminaBozza(bozza.id)"
            />
          </div>
        </li>
      </ul>
    </section>

    <section class="flex flex-col gap-3">
      <h2 class="text-lg font-semibold">Composizione bozza</h2>
      <BozzaSegnalazioneForm
        :utente-id="utenteId"
        :dek-utente="dekUtente"
        :gestore-bozze="gestoreBozze"
        :bozza-attiva="bozzaSelezionata"
        :avviso-eventi-rimossi="avvisoEventiRimossi"
        @bozza-salvata="caricaElenco"
        @procedi-invio="onProcediInvio"
      />
    </section>
  </main>
</template>