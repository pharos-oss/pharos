<script setup lang="ts">
import { ref } from 'vue';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import Message from 'primevue/message';
import { validaAllegato } from '../domain/allegatoValidator';
import type { GestoreDiario } from '../services/gestoreDiario';

const props = defineProps<{
  diarioId: string;
  dekDiario: CryptoKey;
  gestoreDiario: GestoreDiario;
}>();

const emit = defineEmits<{
  (e: 'evento-salvato', eventoId: string): void;
}>();

const data = ref('');
const ora = ref('');
const luogo = ref('');
const descrizione = ref('');
const allegati = ref<File[]>([]);

const erroreAllegato = ref<string | null>(null);
const erroreGenerale = ref<string | null>(null);
const salvataggioInCorso = ref(false);

function onFileChange(event: Event): void {
  erroreAllegato.value = null;
  const input = event.target as HTMLInputElement;
  const files = input.files ? Array.from(input.files) : [];

  for (const file of files) {
    const esito = validaAllegato(file);
    if (!esito.valido) {
      erroreAllegato.value = esito.errore ?? 'Allegato non conforme.';
      input.value = '';
      return;
    }
  }

  allegati.value = [...allegati.value, ...files];
  input.value = '';
}

function rimuoviAllegato(index: number): void {
  allegati.value.splice(index, 1);
}

async function salvaEvento(): Promise<void> {
  erroreGenerale.value = null;

  if (!data.value || !ora.value || !luogo.value.trim() || !descrizione.value.trim()) {
    erroreGenerale.value = 'Compila tutti i campi obbligatori (data, ora, luogo e descrizione).';
    return;
  }

  salvataggioInCorso.value = true;
  try {
    const salvato = await props.gestoreDiario.registraEvento({
      diarioId: props.diarioId,
      dekDiario: props.dekDiario,
      evento: {
        data: data.value,
        ora: ora.value,
        luogo: luogo.value.trim(),
        descrizione: descrizione.value.trim(),
      },
      allegati: allegati.value,
    });

    data.value = '';
    ora.value = '';
    luogo.value = '';
    descrizione.value = '';
    allegati.value = [];
    emit('evento-salvato', salvato.id);
  } catch (err) {
    erroreGenerale.value =
      err instanceof Error ? err.message : 'Errore durante il salvataggio cifrato. Riprova.';
  } finally {
    salvataggioInCorso.value = false;
  }
}
</script>

<template>
  <form class="flex flex-col gap-4 max-w-xl" @submit.prevent="salvaEvento" novalidate>
    <Message v-if="erroreGenerale" severity="error" role="alert" aria-live="assertive">
      {{ erroreGenerale }}
    </Message>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div class="flex flex-col gap-1">
        <label for="evento-data" class="font-medium">Data *</label>
        <InputText id="evento-data" v-model="data" type="date" required />
      </div>

      <div class="flex flex-col gap-1">
        <label for="evento-ora" class="font-medium">Ora *</label>
        <InputText id="evento-ora" v-model="ora" type="time" required />
      </div>
    </div>

    <div class="flex flex-col gap-1">
      <label for="evento-luogo" class="font-medium">Luogo *</label>
      <InputText
        id="evento-luogo"
        v-model="luogo"
        placeholder="Es. Aula A3, Laboratorio, Chat"
        required
      />
    </div>

    <div class="flex flex-col gap-1">
      <label for="evento-descrizione" class="font-medium">Descrizione *</label>
      <Textarea
        id="evento-descrizione"
        v-model="descrizione"
        rows="5"
        autoResize
        required
      />
    </div>

    <div class="flex flex-col gap-2">
      <label for="evento-allegati" class="font-medium">
        Allegati probatori (max 50 MB: PNG, JPEG, WEBP, PDF, audio)
      </label>
      <input
        id="evento-allegati"
        type="file"
        multiple
        accept=".png,.jpg,.jpeg,.webp,.pdf,.mp3,.m4a,.wav,.ogg,.webm"
        class="block w-full text-sm"
        @change="onFileChange"
      />

      <Message v-if="erroreAllegato" severity="warn" role="alert" aria-live="assertive">
        {{ erroreAllegato }}
      </Message>

      <ul v-if="allegati.length > 0" class="flex flex-col gap-1 list-disc pl-5 text-sm">
        <li
          v-for="(file, idx) in allegati"
          :key="`${file.name}-${idx}`"
          class="flex items-center justify-between"
        >
          <span>{{ file.name }} ({{ (file.size / 1024 / 1024).toFixed(2) }} MB)</span>
          <Button
            type="button"
            label="Rimuovi"
            severity="secondary"
            text
            size="small"
            @click="rimuoviAllegato(idx)"
          />
        </li>
      </ul>
    </div>

    <Button
      type="submit"
      label="Salva evento nel diario"
      :loading="salvataggioInCorso"
      class="self-start"
    />
  </form>
</template>