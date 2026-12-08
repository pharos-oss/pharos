<script setup lang="ts">
import Button from 'primevue/button';
import Message from 'primevue/message';
import { computed, ref, watch } from 'vue';
import {
  MAX_CARATTERI_NOTA,
  isPraticaModificabile,
  statiSuccessiviSelezionabili,
} from '../domain/avanzamentoIter';
import { ottieniStatoPratica } from '../domain/StatoPraticaState';
import type { GestoreAvanzamentoIter } from '../services/gestoreAvanzamentoIter';
import {
  ErroreAvanzamentoIter,
  type EsitoAggiornamento,
  type StatoSelezionabileCodice,
} from '../types/avanzamento';
import type { PraticaDecifrata, StatoPraticaCodice } from '../types/pratica';

const props = defineProps<{
  pratica: PraticaDecifrata;
  gestore: GestoreAvanzamentoIter;
}>();

const emit = defineEmits<{
  aggiornata: [esito: EsitoAggiornamento];
  /** Lo stato reale è diverso da quello mostrato: la pagina deve rileggerlo dal server. */
  ricarica: [];
  'serve-sblocco': [];
}>();

const statoScelto = ref<StatoPraticaCodice | ''>('');
const testoNota = ref('');
const visibileUtente = ref(true);
const inCorso = ref(false);
const messaggioConferma = ref<string | null>(null);
const avvisoConflitto = ref<string | null>(null);
const erroreSalvataggio = ref<string | null>(null);

const modificabile = computed(() => isPraticaModificabile(props.pratica.statoCorrente));
const statiSuccessivi = computed(() => statiSuccessiviSelezionabili(props.pratica.statoCorrente));
const note = computed(() => props.pratica.noteCdf ?? []);
const conteggio = computed(() => testoNota.value.length);
const notaTroppoLunga = computed(() => testoNota.value.trim().length > MAX_CARATTERI_NOTA);
const richiedeIntegrazioni = computed(() => statoScelto.value === 'IN_ATTESA_INTEGRAZIONI');
const mancaRichiesta = computed(() => richiedeIntegrazioni.value && testoNota.value.trim().length === 0);
const puoSalvare = computed(
  () =>
    !inCorso.value &&
    !notaTroppoLunga.value &&
    !mancaRichiesta.value &&
    (statoScelto.value !== '' || testoNota.value.trim().length > 0),
);

// Con la richiesta di integrazioni la nota deve essere letta dall'utente: la visibilità è forzata
watch(richiedeIntegrazioni, (attiva) => {
  if (attiva) visibileUtente.value = true;
});

function formattaData(iso: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

function messaggioEsito(esito: EsitoAggiornamento): string {
  const { risposta } = esito;
  const base = risposta.idTransizione
    ? `Stato aggiornato a «${ottieniStatoPratica(risposta.statoCorrente).etichetta}».`
    : 'Nota salvata.';
  if (risposta.notificaInviata === true) return `${base} L’utente è stato avvisato in forma riservata.`;
  if (risposta.notificaInviata === false) {
    return `${base} L’avviso all’utente non è al momento disponibile.`;
  }
  return base;
}

async function salva(): Promise<void> {
  if (!puoSalvare.value) return;
  inCorso.value = true;
  messaggioConferma.value = null;
  avvisoConflitto.value = null;
  erroreSalvataggio.value = null;

  try {
    const esito = await props.gestore.aggiorna(props.pratica, {
      nuovoStato: statoScelto.value === '' ? null : (statoScelto.value as StatoSelezionabileCodice),
      nota: testoNota.value.trim()
        ? { testo: testoNota.value, visibileUtente: richiedeIntegrazioni.value || visibileUtente.value }
        : null,
    });
    messaggioConferma.value = messaggioEsito(esito);
    statoScelto.value = '';
    testoNota.value = '';
    emit('aggiornata', esito);
  } catch (err) {
    if (err instanceof ErroreAvanzamentoIter && err.isConflitto) {
      avvisoConflitto.value = err.message;
      emit('ricarica');
    } else if ((err as { codice?: string } | null)?.codice === 'KEYSTORE_NON_SBLOCCATO') {
      erroreSalvataggio.value =
        'Chiave privata non attiva: sblocca il keystore e riprova. Nulla è stato salvato.';
      emit('serve-sblocco');
    } else {
      erroreSalvataggio.value =
        err instanceof ErroreAvanzamentoIter
          ? `${err.message} Lo stato della pratica è rimasto invariato.`
          : 'Salvataggio non riuscito: lo stato della pratica è rimasto invariato. Riprova.';
    }
  } finally {
    inCorso.value = false;
  }
}
</script>

<template>
  <section
    aria-labelledby="titolo-avanzamento-iter"
    class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    data-testid="pannello-avanzamento-iter"
  >
    <h2 id="titolo-avanzamento-iter" class="border-b border-slate-200 pb-3 text-xl font-semibold text-[#232f54]">
      Avanzamento dell’iter e note
    </h2>

    <Message v-if="messaggioConferma" severity="success" :closable="false" class="mt-4" data-testid="conferma-avanzamento">
      {{ messaggioConferma }}
    </Message>
    <Message v-if="avvisoConflitto" severity="warn" :closable="false" role="alert" class="mt-4" data-testid="conflitto-avanzamento">
      {{ avvisoConflitto }} Lo stato mostrato è stato aggiornato.
    </Message>
    <Message v-if="erroreSalvataggio" severity="error" :closable="false" role="alert" class="mt-4" data-testid="errore-avanzamento">
      {{ erroreSalvataggio }}
    </Message>

    <p
      v-if="pratica.statoCorrente === 'INVIATA'"
      class="mt-4 text-sm text-slate-700"
      data-testid="avanzamento-non-disponibile"
    >
      Prendi in carico la segnalazione per poterne gestire l’avanzamento.
    </p>
    <p v-else-if="!modificabile" class="mt-4 text-sm text-slate-700" data-testid="avanzamento-sola-lettura">
      Pratica {{ ottieniStatoPratica(pratica.statoCorrente).etichetta.toLowerCase() }}: è in sola lettura e non è
      consentita alcuna modifica.
    </p>

    <form v-else class="mt-4 space-y-5" novalidate @submit.prevent="salva">
      <div v-if="statiSuccessivi.length > 0">
        <label for="stato-successivo" class="block text-sm font-semibold text-slate-800">Nuovo stato</label>
        <select
          id="stato-successivo"
          v-model="statoScelto"
          class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#6d5bb0] sm:w-80"
          data-testid="select-stato"
        >
          <option value="">Mantieni lo stato attuale</option>
          <option v-for="stato in statiSuccessivi" :key="stato" :value="stato">
            {{ ottieniStatoPratica(stato).etichetta }}
          </option>
        </select>
      </div>
      <p v-else class="text-sm text-slate-700" data-testid="attesa-integrazioni">
        La pratica è in attesa delle integrazioni dell’utente: lo stato cambierà quando le invierà. Puoi comunque
        aggiungere note.
      </p>

      <div>
        <label for="testo-nota" class="block text-sm font-semibold text-slate-800">
          {{ richiedeIntegrazioni ? 'Cosa serve all’utente (obbligatorio)' : 'Nota o appuntamento' }}
        </label>
        <textarea
          id="testo-nota"
          v-model="testoNota"
          rows="4"
          class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#6d5bb0]"
          :placeholder="
            richiedeIntegrazioni
              ? 'Es. Serve una copia dei messaggi ricevuti dopo il 10/11 e il nome di eventuali testimoni'
              : 'Es. Colloquio conoscitivo fissato per il 20/11 alle ore 10:00'
          "
          aria-describedby="aiuto-nota"
          data-testid="testo-nota"
        />
        <p id="aiuto-nota" class="mt-1 flex justify-between text-xs text-slate-600">
          <span>La nota è cifrata sul tuo dispositivo: il sistema non può leggerla.</span>
          <span :class="notaTroppoLunga ? 'font-semibold text-[#b3261e]' : ''" data-testid="conteggio-nota">
            {{ conteggio }}/{{ MAX_CARATTERI_NOTA }}
          </span>
        </p>
        <p v-if="mancaRichiesta" role="alert" class="mt-1 text-sm text-[#b3261e]" data-testid="errore-richiesta-integrazioni">
          Indica quali informazioni o documenti servono: l’utente li leggerà aprendo la segnalazione.
        </p>
        <p v-if="notaTroppoLunga" role="alert" class="mt-1 text-sm text-[#b3261e]">
          La nota supera la lunghezza massima consentita.
        </p>
      </div>

      <div class="flex items-start gap-2">
        <input
          id="nota-visibile"
          v-model="visibileUtente"
          type="checkbox"
          class="mt-1 h-4 w-4"
          :disabled="richiedeIntegrazioni"
          data-testid="nota-visibile"
        />
        <label for="nota-visibile" class="text-sm text-slate-800">
          Visibile all’utente
          <span class="block text-xs text-slate-600">
            <template v-if="richiedeIntegrazioni">La richiesta di integrazioni è sempre visibile all’utente.</template>
            <template v-else>Se disattivata, la nota resta riservata e solo tu puoi leggerla. Le note visibili generano un avviso
            generico all’utente.</template>
          </span>
        </label>
      </div>

      <Button
        type="submit"
        label="Salva aggiornamento"
        icon="pi pi-check"
        :loading="inCorso"
        :disabled="!puoSalvare"
        data-testid="btn-salva-avanzamento"
      />
    </form>

    <div class="mt-6 border-t border-slate-200 pt-4">
      <h3 class="text-base font-semibold text-[#232f54]">Note registrate</h3>
      <p v-if="note.length === 0" class="mt-2 text-sm text-slate-600" data-testid="nessuna-nota">
        Nessuna nota inserita per questa pratica.
      </p>
      <ul v-else class="mt-3 space-y-3">
        <li
          v-for="nota in note"
          :key="nota.id"
          class="rounded-xl border border-slate-200 bg-[#f8f7fd] p-4"
          data-testid="nota-cdf"
        >
          <p class="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <time :datetime="nota.dataInserimento">{{ formattaData(nota.dataInserimento) }}</time>
            <span
              class="rounded-full px-2 py-0.5 font-semibold"
              :class="nota.visibileUtente ? 'bg-[#dff3e4] text-[#1f6b3a]' : 'bg-slate-200 text-slate-700'"
            >
              {{ nota.visibileUtente ? 'Visibile all’utente' : 'Riservata' }}
            </span>
          </p>
          <p v-if="nota.testo !== null" class="mt-2 whitespace-pre-line text-base text-slate-800">{{ nota.testo }}</p>
          <p v-else class="mt-2 text-sm italic text-slate-600">Nota non leggibile con la chiave attuale.</p>
        </li>
      </ul>
    </div>
  </section>
</template>
