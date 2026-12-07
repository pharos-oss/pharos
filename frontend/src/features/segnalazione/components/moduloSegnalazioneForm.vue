<script setup lang="ts">
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import { validaAllegatoSegnalazione } from '../domain/gestoreStatoSegnalazione'
import {
  COMPONENTI_ACCADEMICHE,
  ETICHETTE_COMPONENTE,
  ETICHETTE_TIPOLOGIA,
  TIPOLOGIE_SEGNALAZIONE,
  type AllegatoSegnalazioneInput,
  type DatiModuloSegnalazione,
  type EventoDiarioSelezionabile,
  type RisultatoValidazione,
} from '../types/segnalazione'

const props = defineProps<{
  modelValue: DatiModuloSegnalazione
  eventiDiario: EventoDiarioSelezionabile[]
  erroriCampi?: RisultatoValidazione['erroriCampi']
  avvisoGlobale?: string | null
  inInvio?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [valore: DatiModuloSegnalazione]
  'richiedi-riepilogo': []
  'salva-bozza': []
}>()

const erroreAllegatoLocale = ref<string | null>(null)

const opzioniTipologia = computed(() =>
  TIPOLOGIE_SEGNALAZIONE.map((value) => ({
    value,
    label: ETICHETTE_TIPOLOGIA[value],
  }))
)

const opzioniComponente = computed(() =>
  COMPONENTI_ACCADEMICHE.map((value) => ({
    value,
    label: ETICHETTE_COMPONENTE[value],
  }))
)

function aggiornaCampo<K extends keyof DatiModuloSegnalazione>(
  chiave: K,
  valore: DatiModuloSegnalazione[K]
): void {
  emit('update:modelValue', {
    ...props.modelValue,
    [chiave]: valore,
  })
}

function generaIdAllegato(nomeFile: string): string {
  if (typeof crypto === 'undefined') {
    return `${Date.now()}-${nomeFile}`
  }
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${nomeFile}`
}

function valutaFileSelezionato(file: File): {
  allegato?: AllegatoSegnalazioneInput
  errore?: string
} {
  const candidato: AllegatoSegnalazioneInput = {
    id: generaIdAllegato(file.name),
    nomeFile: file.name,
    mimeType: file.type,
    dimensioneBytes: file.size,
    file,
  }

  try {
    validaAllegatoSegnalazione(candidato)
    return { allegato: candidato }
  } catch (err) {
    return {
      errore: err instanceof Error ? err.message : 'Allegato non conforme.',
    }
  }
}

function classificaFileSelezionati(files: File[]): {
  validi: AllegatoSegnalazioneInput[]
  errori: string[]
} {
  const validi: AllegatoSegnalazioneInput[] = []
  const errori: string[] = []

  for (const file of files) {
    const esito = valutaFileSelezionato(file)
    if (esito.allegato) {
      validi.push(esito.allegato)
    }
    if (esito.errore) {
      errori.push(esito.errore)
    }
  }

  return { validi, errori }
}

function onSelezioneFile(evento: Event): void {
  const input = evento.target as HTMLInputElement
  const files = input.files ? Array.from(input.files) : []
  if (files.length === 0) {
    return
  }

  const { validi, errori } = classificaFileSelezionati(files)
  erroreAllegatoLocale.value = errori.length > 0 ? errori.join(' ') : null

  // Mantiene comunque i dati inseriti e gli allegati validi (SC_U_07)
  aggiornaCampo('allegatiAggiuntivi', [...props.modelValue.allegatiAggiuntivi, ...validi])
  input.value = ''
}

function rimuoviAllegato(idAllegato: string): void {
  aggiornaCampo(
    'allegatiAggiuntivi',
    props.modelValue.allegatiAggiuntivi.filter((a) => a.id !== idAllegato)
  )
}

function formattaDimensione(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
</script>

<template>
  <form
    class="flex flex-col gap-6"
    novalidate
    aria-label="Modulo di composizione segnalazione"
    @submit.prevent="emit('richiedi-riepilogo')"
  >
    <Message
      v-if="avvisoGlobale"
      severity="warn"
      role="alert"
      aria-live="assertive"
    >
      {{ avvisoGlobale }}
    </Message>

    <!-- Tipologia di segnalazione -->
    <div class="flex flex-col gap-2">
      <label
        id="label-segnalazione-tipologia"
        for="segnalazione-tipologia"
        class="font-semibold text-slate-900"
      >
        Tipologia di segnalazione <span aria-hidden="true" class="text-red-700">*</span>
      </label>
      <Select
        id="segnalazione-tipologia"
        aria-labelledby="label-segnalazione-tipologia"
        :model-value="modelValue.tipologia"
        :options="opzioniTipologia"
        option-label="label"
        option-value="value"
        placeholder="Seleziona la tipologia"
        :invalid="Boolean(erroriCampi?.tipologia)"
        :aria-describedby="erroriCampi?.tipologia ? 'err-tipologia' : undefined"
        class="w-full"
        @update:model-value="aggiornaCampo('tipologia', $event)"
      />
      <p
        v-if="erroriCampi?.tipologia"
        id="err-tipologia"
        role="alert"
        class="text-sm text-red-700"
      >
        {{ erroriCampi.tipologia }}
      </p>
    </div>

    <!-- Componente accademica (metadato statistico separato) -->
    <div class="flex flex-col gap-2">
      <label
        id="label-segnalazione-componente"
        for="segnalazione-componente"
        class="font-semibold text-slate-900"
      >
        Componente accademica <span aria-hidden="true" class="text-red-700">*</span>
      </label>
      <Select
        id="segnalazione-componente"
        aria-labelledby="label-segnalazione-componente"
        :model-value="modelValue.componenteAccademica"
        :options="opzioniComponente"
        option-label="label"
        option-value="value"
        placeholder="Seleziona la tua componente"
        :invalid="Boolean(erroriCampi?.componenteAccademica)"
        :aria-describedby="erroriCampi?.componenteAccademica ? 'err-componente' : 'hint-componente'"
        class="w-full"
        @update:model-value="aggiornaCampo('componenteAccademica', $event)"
      />
      <p id="hint-componente" class="text-xs text-slate-600">
        Utilizzata esclusivamente in forma aggregata e anonima per le statistiche CUG.
      </p>
      <p
        v-if="erroriCampi?.componenteAccademica"
        id="err-componente"
        role="alert"
        class="text-sm text-red-700"
      >
        {{ erroriCampi.componenteAccademica }}
      </p>
    </div>

    <!-- Titolo opzionale -->
    <div class="flex flex-col gap-2">
      <label for="segnalazione-titolo" class="font-semibold text-slate-900">
        Oggetto / Titolo (opzionale)
      </label>
      <InputText
        id="segnalazione-titolo"
        :model-value="modelValue.titolo ?? ''"
        placeholder="Breve titolo orientativo (cifrato E2E)"
        class="w-full"
        @update:model-value="aggiornaCampo('titolo', $event)"
      />
    </div>

    <!-- Descrizione dei fatti -->
    <div class="flex flex-col gap-2">
      <label for="segnalazione-descrizione" class="font-semibold text-slate-900">
        Descrizione dei fatti <span aria-hidden="true" class="text-red-700">*</span>
      </label>
      <Textarea
        id="segnalazione-descrizione"
        :model-value="modelValue.descrizione"
        rows="6"
        auto-resize
        placeholder="Descrivi l'accaduto con i dettagli che ritieni utili. Il contenuto sarà cifrato prima dell'invio."
        :invalid="Boolean(erroriCampi?.descrizione)"
        :aria-describedby="erroriCampi?.descrizione ? 'err-descrizione' : undefined"
        class="w-full"
        @update:model-value="aggiornaCampo('descrizione', $event)"
      />
      <p
        v-if="erroriCampi?.descrizione"
        id="err-descrizione"
        role="alert"
        class="text-sm text-red-700"
      >
        {{ erroriCampi.descrizione }}
      </p>
    </div>

    <!-- Selezione eventi dal Diario -->
    <fieldset class="flex flex-col gap-3 rounded-lg border border-slate-200 p-4">
      <legend class="px-1 font-semibold text-slate-900">
        Eventi del Diario da allegare ({{ modelValue.eventiSelezionatiIds.length }} selezionati)
      </legend>

      <p v-if="eventiDiario.length === 0" class="text-sm text-slate-600">
        Nessun evento disponibile nel diario locale. Puoi comunque inviare la segnalazione descrivendo i fatti sopra.
      </p>

      <ul v-else class="flex flex-col gap-2">
        <li
          v-for="evento in eventiDiario"
          :key="evento.id"
          class="flex items-start gap-3 rounded-md border border-slate-200 bg-slate-50 p-3"
        >
          <Checkbox
            :input-id="`evento-${evento.id}`"
            :model-value="modelValue.eventiSelezionatiIds"
            :value="evento.id"
            @update:model-value="aggiornaCampo('eventiSelezionatiIds', $event)"
          />
          <label :for="`evento-${evento.id}`" class="flex flex-1 cursor-pointer flex-col gap-1">
            <span class="font-medium text-slate-900">
              {{ evento.titolo || 'Evento del diario' }} — {{ evento.dataEvento }} {{ evento.oraEvento }}
            </span>
            <span class="text-sm text-slate-700">
              {{ evento.luogo }} · {{ evento.allegati.length }} allegati
            </span>
          </label>
        </li>
      </ul>
    </fieldset>

    <!-- Allegati aggiuntivi -->
    <div class="flex flex-col gap-2">
      <label for="segnalazione-allegati" class="font-semibold text-slate-900">
        Allegati aggiuntivi (opzionale, max 50 MB per file)
      </label>
      <input
        id="segnalazione-allegati"
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.mp3,.m4a,.ogg,.wav,.mp4,.webm"
        class="block w-full text-sm text-slate-700 file:mr-4 file:rounded-md file:border-0 file:bg-slate-100 file:px-4 file:py-2 file:font-semibold file:text-slate-800 hover:file:bg-slate-200"
        aria-describedby="hint-allegati"
        @change="onSelezioneFile"
      />
      <p id="hint-allegati" class="text-xs text-slate-600">
        Formati ammessi: JPG, PNG, WebP, PDF, TXT, audio e video MP4/WebM (fino a 50 MB). Tutti i file sono cifrati sul dispositivo.
      </p>

      <Message
        v-if="erroreAllegatoLocale"
        severity="error"
        role="alert"
        aria-live="assertive"
      >
        {{ erroreAllegatoLocale }}
      </Message>

      <ul v-if="modelValue.allegatiAggiuntivi.length > 0" class="mt-2 flex flex-col gap-2">
        <li
          v-for="allegato in modelValue.allegatiAggiuntivi"
          :key="allegato.id"
          class="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-sm"
        >
          <span class="truncate text-slate-800">
            {{ allegato.nomeFile }} ({{ formattaDimensione(allegato.dimensioneBytes) }})
          </span>
          <Button
            type="button"
            label="Rimuovi"
            severity="secondary"
            text
            size="small"
            :aria-label="`Rimuovi allegato ${allegato.nomeFile}`"
            @click="rimuoviAllegato(allegato.id)"
          />
        </li>
      </ul>
    </div>

    <!-- Azioni -->
    <div class="flex flex-wrap items-center justify-end gap-3 pt-2">
      <Button
        type="button"
        label="Salva in bozza"
        severity="secondary"
        outlined
        :disabled="inInvio"
        @click="emit('salva-bozza')"
      />
      <Button
        type="submit"
        label="Rivedi e invia segnalazione"
        :loading="inInvio"
      />
    </div>
  </form>
</template>
