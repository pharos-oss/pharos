<script setup lang="ts">
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Tag from 'primevue/tag';
import type { RiepilogoSegnalazionePronto } from '../../services/GestoreSegnalazione';
import { TipologiaSegnalazione } from '../../types/segnalazione';

const ETICHETTE_TIPOLOGIA: Readonly<Record<TipologiaSegnalazione, string>> = {
  [TipologiaSegnalazione.MOLESTIA_SESSUALE]: 'Molestia sessuale',
  [TipologiaSegnalazione.MOLESTIA_MORALE]: 'Molestia morale / Psicologica',
  [TipologiaSegnalazione.MOBBING]: 'Mobbing / Straining',
  [TipologiaSegnalazione.STRAINING]: 'Straining',
  [TipologiaSegnalazione.DISCRIMINAZIONE]: 'Discriminazione',
  [TipologiaSegnalazione.STALKING]: 'Atti persecutori (Stalking)',
  [TipologiaSegnalazione.VIOLENZA_GENERE]: 'Violenza di genere',
  [TipologiaSegnalazione.ABUSO]: 'Abuso di potere / Autorità',
  [TipologiaSegnalazione.ALTRO]: 'Altra situazione di disagio o violazione',
};

const props = defineProps<{
  visible: boolean;
  riepilogo: RiepilogoSegnalazionePronto | null;
  isInvioInCorso: boolean;
  descrizioneFaseInvio: string;
}>();

const emit = defineEmits<{
  (e: 'torna-a-modifica'): void;
  (e: 'conferma-invio'): void;
}>();

function gestisciChiusuraDialog(nuovaVisibilita: boolean): void {
  if (!nuovaVisibilita && !props.isInvioInCorso) {
    emit('torna-a-modifica');
  }
}
</script>

<template>
  <Dialog
    :visible="visible"
    modal
    :closable="!isInvioInCorso"
    :close-on-escape="!isInvioInCorso"
    :draggable="false"
    header="Riepilogo e conferma invio segnalazione"
    class="w-full max-w-2xl"
    aria-describedby="informativa-riservatezza-dialog"
    @update:visible="gestisciChiusuraDialog"
  >
    <div v-if="riepilogo" class="space-y-5">
      <!-- Informativa privacy & cifratura E2E -->
      <section
        id="informativa-riservatezza-dialog"
        class="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950"
        aria-label="Informativa sulla riservatezza e crittografia End-to-End"
      >
        <p class="font-semibold">
          Garanzia di riservatezza e separazione dell'identità
        </p>
        <p class="mt-1 leading-relaxed">
          {{ riepilogo.informativaRiservatezza }}
        </p>
      </section>

      <!-- Dettagli sintetici della segnalazione -->
      <dl class="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        <div class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
          <dt class="text-sm font-semibold text-slate-700">Tipologia</dt>
          <dd class="text-sm text-slate-900 sm:col-span-2">
            {{ ETICHETTE_TIPOLOGIA[riepilogo.tipologia] }}
          </dd>
        </div>

        <div class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
          <dt class="text-sm font-semibold text-slate-700">Descrizione</dt>
          <dd class="whitespace-pre-line text-sm text-slate-900 sm:col-span-2">
            {{ riepilogo.descrizioneNormalizzata }}
          </dd>
        </div>

        <div class="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3">
          <dt class="text-sm font-semibold text-slate-700">
            Eventi del Diario
          </dt>
          <dd class="flex flex-wrap items-center gap-2 text-sm text-slate-900 sm:col-span-2">
            <span>
              {{ riepilogo.eventiSelezionati.length }}
              {{
                riepilogo.eventiSelezionati.length === 1
                  ? 'evento selezionato'
                  : 'eventi selezionati'
              }}
            </span>
            <Tag
              v-if="riepilogo.totaleAllegati > 0"
              severity="info"
              :value="`${riepilogo.totaleAllegati} allegati${riepilogo.totaleAllegati === 1 ? 'o cifrato' : 'i cifrati'}`"
            />
          </dd>
        </div>
      </dl>

      <!-- Stato avanzamento crittografico durante cifratura / upload / invio -->
      <div
        v-if="isInvioInCorso"
        role="status"
        aria-live="polite"
        class="rounded-md border border-slate-300 bg-slate-50 p-3 text-sm font-medium text-slate-800"
      >
        {{ descrizioneFaseInvio }}
      </div>
    </div>

    <template #footer>
      <div class="flex flex-col-reverse justify-end gap-3 sm:flex-row">
        <Button
          type="button"
          label="Torna a modifica"
          severity="secondary"
          outlined
          :disabled="isInvioInCorso"
          @click="emit('torna-a-modifica')"
        />
        <Button
          type="button"
          label="Conferma e invia al Consigliere di Fiducia"
          :loading="isInvioInCorso"
          :disabled="isInvioInCorso"
          @click="emit('conferma-invio')"
        />
      </div>
    </template>
  </Dialog>
</template>