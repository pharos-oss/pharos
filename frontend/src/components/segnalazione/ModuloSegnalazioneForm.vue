<script setup lang="ts">
import { computed } from 'vue';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import Message from 'primevue/message';
import Select from 'primevue/select';
import Tag from 'primevue/tag';
import Textarea from 'primevue/textarea';
import {
  CodiceErroreInvio,
  TipologiaSegnalazione,
  type DatiComposizioneSegnalazione,
  type ErroreInvio,
  type EventoDiarioLocale,
  type UUID,
} from '../../types/segnalazione';

export interface OpzioneTipologia {
  readonly label: string;
  readonly value: TipologiaSegnalazione;
  readonly descrizioneBreve: string;
}

const OPZIONI_TIPOLOGIA: readonly OpzioneTipologia[] = [
  {
    label: 'Molestia sessuale',
    value: TipologiaSegnalazione.MOLESTIA_SESSUALE,
    descrizioneBreve: 'Comportamenti indesiderati a connotazione sessuale.',
  },
  {
    label: 'Molestia morale / Psicologica',
    value: TipologiaSegnalazione.MOLESTIA_MORALE,
    descrizioneBreve: 'Condotte lesive della dignità o dell’integrità psicologica.',
  },
  {
    label: 'Mobbing / Straining',
    value: TipologiaSegnalazione.MOBBING,
    descrizioneBreve: 'Vessazioni sistematiche o isolamento in ambito lavorativo/accademico.',
  },
  {
    label: 'Straining',
    value: TipologiaSegnalazione.STRAINING,
    descrizioneBreve: 'Singola azione ostile con effetti duraturi sulle condizioni di lavoro/studio.',
  },
  {
    label: 'Discriminazione',
    value: TipologiaSegnalazione.DISCRIMINAZIONE,
    descrizioneBreve: 'Trattamento sfavorevole per genere, orientamento, origine o disabilità.',
  },
  {
    label: 'Atti persecutori (Stalking)',
    value: TipologiaSegnalazione.STALKING,
    descrizioneBreve: 'Minacce o molestie reiterate che generano stato d’ansia o timore.',
  },
  {
    label: 'Violenza di genere',
    value: TipologiaSegnalazione.VIOLENZA_GENERE,
    descrizioneBreve: 'Violenza fisica, psicologica o verbale basata sul genere.',
  },
  {
    label: 'Abuso di potere / Autorità',
    value: TipologiaSegnalazione.ABUSO,
    descrizioneBreve: 'Prevaricazione nell’esercizio di ruoli accademici o amministrativi.',
  },
  {
    label: 'Altra situazione di disagio o violazione',
    value: TipologiaSegnalazione.ALTRO,
    descrizioneBreve: 'Altre fattispecie rilevanti per il Codice di Condotta di Ateneo.',
  },
];

const props = defineProps<{
  modelValue: DatiComposizioneSegnalazione;
  eventiDisponibili: readonly EventoDiarioLocale[];
  erroreCorrente: ErroreInvio | null;
  isElaborazione: boolean;
  messaggioSalvataggioBozza: string | null;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: DatiComposizioneSegnalazione): void;
  (e: 'richiedi-riepilogo'): void;
  (e: 'salva-bozza'): void;
}>();

const erroreTipologia = computed<string | null>(() =>
  props.erroreCorrente?.codice === CodiceErroreInvio.TIPOLOGIA_MANCANTE
    ? props.erroreCorrente.messaggio
    : null,
);

const erroreDescrizione = computed<string | null>(() =>
  props.erroreCorrente?.codice === CodiceErroreInvio.DESCRIZIONE_VUOTA
    ? props.erroreCorrente.messaggio
    : null,
);

const erroreGeneraleOEventi = computed<ErroreInvio | null>(() => {
  if (!props.erroreCorrente) return null;
  if (
    props.erroreCorrente.codice === CodiceErroreInvio.TIPOLOGIA_MANCANTE ||
    props.erroreCorrente.codice === CodiceErroreInvio.DESCRIZIONE_VUOTA
  ) {
    return null;
  }
  return props.erroreCorrente;
});

function aggiornaTipologia(tipologia: TipologiaSegnalazione | null): void {
  emit('update:modelValue', {
    ...props.modelValue,
    tipologia,
  });
}

function aggiornaDescrizione(descrizione: string): void {
  emit('update:modelValue', {
    ...props.modelValue,
    descrizione,
  });
}

function aggiornaEventiSelezionati(nuoviIds: UUID[]): void {
  emit('update:modelValue', {
    ...props.modelValue,
    eventiIds: nuoviIds,
  });
}

function formattaDataOra(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('it-IT', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

function formattaDimensione(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function gestisciSubmit(): void {
  emit('richiedi-riepilogo');
}
</script>

<template>
  <form
    class="space-y-6"
    novalidate
    aria-labelledby="titolo-modulo-segnalazione"
    @submit.prevent="gestisciSubmit"
  >
    <header class="border-b border-slate-200 pb-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h1
          id="titolo-modulo-segnalazione"
          class="text-2xl font-bold text-slate-900"
        >
          Nuova segnalazione al Consigliere di Fiducia
        </h1>
        <Tag
          v-if="modelValue.bozzaId"
          severity="info"
          value="Bozza locale caricata"
        />
      </div>
      <p class="mt-2 text-sm text-slate-700">
        I dati narrativi e gli allegati vengono cifrati End-to-End sul tuo
        dispositivo prima della trasmissione. I campi contrassegnati con
        <span class="font-semibold text-red-700" aria-hidden="true">*</span>
        <span class="sr-only">asterisco</span> sono obbligatori.
      </p>
    </header>

    <!-- Banner errori bloccanti (allegati non conformi, eventi rimossi/già usati, errori di rete 5xx) -->
    <div
      v-if="erroreGeneraleOEventi"
      role="alert"
      aria-live="assertive"
      class="rounded-lg border border-red-300 bg-red-50 p-4 text-red-900"
    >
      <p class="font-semibold">
        Impossibile completare l'operazione
      </p>
      <p class="mt-1 text-sm">
        {{ erroreGeneraleOEventi.messaggio }}
      </p>
    </div>

    <!-- Conferma salvataggio bozza locale -->
    <Message
      v-if="messaggioSalvataggioBozza"
      severity="success"
      :closable="false"
      role="status"
      aria-live="polite"
    >
      {{ messaggioSalvataggioBozza }}
    </Message>

    <!-- 1. Tipologia di segnalazione (TF_INV_11) -->
    <div class="space-y-2">
      <label
        for="campo-tipologia"
        class="block text-sm font-semibold text-slate-900"
      >
        Tipologia di segnalazione
        <span class="text-red-700" aria-hidden="true">*</span>
      </label>

      <Select
        input-id="campo-tipologia"
        :model-value="modelValue.tipologia"
        :options="[...OPZIONI_TIPOLOGIA]"
        option-label="label"
        option-value="value"
        placeholder="Seleziona la tipologia più pertinente..."
        class="w-full"
        :invalid="Boolean(erroreTipologia)"
        :disabled="isElaborazione"
        :aria-required="true"
        :aria-invalid="Boolean(erroreTipologia)"
        :aria-describedby="
          erroreTipologia ? 'errore-tipologia aiuto-tipologia' : 'aiuto-tipologia'
        "
        @update:model-value="aggiornaTipologia"
      />

      <p id="aiuto-tipologia" class="text-xs text-slate-600">
        La tipologia viene trasmessa esclusivamente come metadato statistico
        anonimo per il monitoraggio CUG, separato dalla tua identità.
      </p>

      <p
        v-if="erroreTipologia"
        id="errore-tipologia"
        role="alert"
        class="text-sm font-medium text-red-700"
      >
        {{ erroreTipologia }}
      </p>
    </div>

    <!-- 2. Descrizione dei fatti (TF_INV_12) -->
    <div class="space-y-2">
      <label
        for="campo-descrizione"
        class="block text-sm font-semibold text-slate-900"
      >
        Descrizione dei fatti
        <span class="text-red-700" aria-hidden="true">*</span>
      </label>

      <Textarea
        id="campo-descrizione"
        :model-value="modelValue.descrizione"
        rows="7"
        auto-resize
        class="w-full"
        placeholder="Descrivi l'accaduto, il contesto e ogni elemento che ritieni utile comunicare al Consigliere di Fiducia..."
        :invalid="Boolean(erroreDescrizione)"
        :disabled="isElaborazione"
        :aria-required="true"
        :aria-invalid="Boolean(erroreDescrizione)"
        :aria-describedby="
          erroreDescrizione
            ? 'errore-descrizione aiuto-descrizione'
            : 'aiuto-descrizione'
        "
        @update:model-value="aggiornaDescrizione"
      />

      <div
        id="aiuto-descrizione"
        class="flex flex-wrap items-center justify-between text-xs text-slate-600"
      >
        <span>
          Contenuto cifrato con chiave AES-256-GCM accessibile solo a te e al
          Consigliere di Fiducia.
        </span>
        <span aria-live="polite">
          {{ modelValue.descrizione.trim().length }} caratteri
        </span>
      </div>

      <p
        v-if="erroreDescrizione"
        id="errore-descrizione"
        role="alert"
        class="text-sm font-medium text-red-700"
      >
        {{ erroreDescrizione }}
      </p>
    </div>

    <!-- 3. Eventi dal Diario cifrato locale (opzionale: 0, 1 o >1 eventi) -->
    <fieldset class="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <legend class="px-1 text-sm font-semibold text-slate-900">
        Eventi del tuo Diario da allegare (opzionale)
      </legend>

      <p class="text-xs text-slate-700">
        Puoi inoltrare la segnalazione anche senza eventi dal diario oppure
        selezionare uno o più episodi già annotati (non inclusi in altre
        segnalazioni). Gli allegati supportati hanno dimensione massima 50 MB.
      </p>

      <div
        v-if="eventiDisponibili.length === 0"
        class="rounded-md border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600"
      >
        Nessun evento disponibile nel tuo Diario locale al momento.
      </div>

      <ul v-else class="space-y-3" role="list">
        <li
          v-for="evento in eventiDisponibili"
          :key="evento.id"
          class="rounded-md border border-slate-200 bg-white p-3 transition-colors hover:border-slate-300"
        >
          <div class="flex items-start gap-3">
            <Checkbox
              :input-id="`evento-${evento.id}`"
              :model-value="[...modelValue.eventiIds]"
              :value="evento.id"
              :disabled="isElaborazione"
              @update:model-value="aggiornaEventiSelezionati"
            />
            <label
              :for="`evento-${evento.id}`"
              class="flex-1 cursor-pointer space-y-1"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-sm font-semibold text-slate-900">
                  {{ formattaDataOra(evento.dataOraEvento) }}
                  <span v-if="evento.luogo" class="font-normal text-slate-600">
                    — {{ evento.luogo }}
                  </span>
                </span>
                <Tag
                  v-if="evento.allegati.length > 0"
                  severity="secondary"
                  :value="`${evento.allegati.length} allegati${evento.allegati.length === 1 ? 'o' : 'i'}`"
                />
              </div>

              <p class="line-clamp-2 text-sm text-slate-700">
                {{ evento.descrizione }}
              </p>

              <ul
                v-if="evento.allegati.length > 0"
                class="mt-1 flex flex-wrap gap-2 text-xs text-slate-600"
              >
                <li
                  v-for="all in evento.allegati"
                  :key="all.id"
                  class="rounded bg-slate-100 px-2 py-0.5"
                >
                  {{ all.nomeFile }} ({{ formattaDimensione(all.dimensioneBytes) }})
                </li>
              </ul>
            </label>
          </div>
        </li>
      </ul>
    </fieldset>

    <!-- Azioni del modulo -->
    <div
      class="flex flex-col-reverse justify-end gap-3 border-t border-slate-200 pt-4 sm:flex-row"
    >
      <Button
        type="button"
        label="Salva bozza locale"
        severity="secondary"
        outlined
        :disabled="isElaborazione"
        @click="emit('salva-bozza')"
      />
      <Button
        type="submit"
        label="Rivedi e invia"
        :loading="isElaborazione"
        :disabled="isElaborazione"
      />
    </div>
  </form>
</template>