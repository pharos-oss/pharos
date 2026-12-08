<script setup lang="ts">
import { ref } from 'vue';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import Message from 'primevue/message';
import Textarea from 'primevue/textarea';
import { validaAllegato } from '../domain/integrazioneValidator';
import type { GestoreIntegrazioni } from '../services/gestoreIntegrazioni';
import type {
  EventoDiarioSelezionabile,
  RichiestaIntegrazioneCdf,
  RisultatoInvioIntegrazione,
} from '../types/integrazione';

const props = defineProps<{
  richiesta: RichiestaIntegrazioneCdf;
  idUtente: string;
  chiavePubblicaCDF: CryptoKey;
  keyVersionId: string;
  eventiDiario: EventoDiarioSelezionabile[];
  gestoreIntegrazioni: GestoreIntegrazioni;
}>();

const emit = defineEmits<{
  (e: 'integrazione-inviata', risultato: RisultatoInvioIntegrazione): void;
}>();

const notaEsplicativa = ref('');
const eventiSelezionatiIds = ref<string[]>([]);
const nuoviAllegati = ref<File[]>([]);

const errore = ref<string | null>(null);
const invioInCorso = ref(false);

function onSelezioneFile(event: Event): void {
  errore.value = null;
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);

  for (const file of files) {
    const check = validaAllegato(file);
    if (!check.valido) {
      errore.value = check.errore ?? 'Allegato non conforme.';
      input.value = '';
      return;
    }
  }

  nuoviAllegati.value = [...nuoviAllegati.value, ...files];
  input.value = '';
}

function rimuoviAllegato(indice: number): void {
  nuoviAllegati.value = nuoviAllegati.value.filter((_, idx) => idx !== indice);
}

function formattaErrore(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Errore durante l’invio delle integrazioni. I dati sono stati mantenuti.';
}

async function onInvia(): Promise<void> {
  if (invioInCorso.value) return;
  errore.value = null;
  invioInCorso.value = true;

  try {
    const risultato = await props.gestoreIntegrazioni.inviaIntegrazione({
      idPratica: props.richiesta.idPratica,
      idUtente: props.idUtente,
      statoCorrente: props.richiesta.statoCorrente,
      chiavePubblicaCDF: props.chiavePubblicaCDF,
      keyVersionId: props.keyVersionId,
      contenuto: {
        notaEsplicativa: notaEsplicativa.value,
        eventiDiario: props.eventiDiario
          .filter((evento) => eventiSelezionatiIds.value.includes(evento.id))
          .map(({ id, dataEvento, oraEvento, titolo, luogo, descrizione, allegati }) => ({
            id,
            dataEvento,
            oraEvento,
            titolo,
            luogo,
            descrizione,
            allegati,
          })),
        nuoviAllegati: [...nuoviAllegati.value],
      },
    });
    emit('integrazione-inviata', risultato);
  } catch (err) {
    errore.value = formattaErrore(err);
  } finally {
    invioInCorso.value = false;
  }
}
</script>

<template>
  <form
    class="flex flex-col gap-5 max-w-2xl"
    data-testid="invio-integrazioni-form"
    @submit.prevent="onInvia"
    novalidate
  >
    <Message v-if="errore" severity="error" role="alert" aria-live="assertive">
      {{ errore }}
    </Message>

    <section class="p-4 border rounded bg-gray-50 flex flex-col gap-1">
      <h2 class="text-sm font-semibold">Richiesta del Consigliere di Fiducia</h2>
      <p class="text-sm text-gray-800">{{ richiesta.messaggioCdf }}</p>
      <p class="text-xs text-gray-500">
        Pratica {{ richiesta.codicePratica }} — Richiesta del
        {{ new Date(richiesta.dataRichiesta).toLocaleString('it-IT') }}
      </p>
    </section>

    <section class="flex flex-col gap-2">
      <h2 class="text-base font-semibold">Seleziona eventi dal diario</h2>
      <p v-if="eventiDiario.length === 0" class="text-sm text-gray-600">
        Nessun evento disponibile nel diario.
      </p>
      <ul v-else class="flex flex-col gap-2">
        <li
          v-for="evento in eventiDiario"
          :key="evento.id"
          class="flex items-center gap-3 p-2 border rounded"
        >
          <Checkbox
            v-model="eventiSelezionatiIds"
            :input-id="`ev-${evento.id}`"
            :value="evento.id"
          />
          <label :for="`ev-${evento.id}`" class="text-sm cursor-pointer">
            <span class="font-medium">{{ evento.titolo ?? evento.luogo }}</span>
            <span class="text-gray-500">
              ({{ evento.dataEvento }} — {{ evento.allegati.length }} allegati)
            </span>
          </label>
        </li>
      </ul>
    </section>

    <div class="flex flex-col gap-1">
      <label for="integrazione-allegati" class="font-medium">Nuovi allegati (max 50 MB)</label>
      <input
        id="integrazione-allegati"
        type="file"
        multiple
        class="text-sm"
        @change="onSelezioneFile"
      />
      <ul v-if="nuoviAllegati.length > 0" class="flex flex-col gap-1 mt-2">
        <li
          v-for="(file, idx) in nuoviAllegati"
          :key="`${file.name}-${idx}`"
          class="flex items-center justify-between text-sm p-2 border rounded"
        >
          <span>{{ file.name }}</span>
          <Button
            type="button"
            label="Rimuovi"
            severity="danger"
            text
            size="small"
            @click="rimuoviAllegato(idx)"
          />
        </li>
      </ul>
    </div>

    <div class="flex flex-col gap-1">
      <label for="integrazione-nota" class="font-medium">Nota esplicativa</label>
      <Textarea
        id="integrazione-nota"
        v-model="notaEsplicativa"
        rows="4"
        autoResize
        placeholder="Aggiungi eventuali chiarimenti per il Consigliere di Fiducia..."
      />
    </div>

    <div class="flex justify-end">
      <Button
        type="submit"
        label="Invia integrazioni"
        :loading="invioInCorso"
        :disabled="invioInCorso"
      />
    </div>
  </form>
</template>