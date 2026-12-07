<script setup lang="ts">
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import {
  ETICHETTE_COMPONENTE,
  ETICHETTE_TIPOLOGIA,
  type RiepilogoSegnalazione,
} from '../types/segnalazione'

defineProps<{
  visible: boolean
  riepilogo: RiepilogoSegnalazione | null
  inInvio?: boolean
}>()

const emit = defineEmits<{
  'update:visible': [visibile: boolean]
  conferma: []
  annulla: []
}>()
</script>

<template>
  <Dialog
    :visible="visible"
    modal
    header="Riepilogo prima dell'invio"
    :closable="!inInvio"
    :dismissable-mask="!inInvio"
    class="w-full max-w-xl"
    @update:visible="emit('update:visible', $event)"
  >
    <div v-if="riepilogo" class="flex flex-col gap-4">
      <Message severity="info" :closable="false">
        {{ riepilogo.informativaPrivacy }}
      </Message>

      <dl class="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
        <div>
          <dt class="font-semibold text-slate-700">Tipologia</dt>
          <dd class="text-slate-900">{{ ETICHETTE_TIPOLOGIA[riepilogo.tipologia] }}</dd>
        </div>
        <div>
          <dt class="font-semibold text-slate-700">Componente accademica (solo statistica anonima)</dt>
          <dd class="text-slate-900">{{ ETICHETTE_COMPONENTE[riepilogo.componenteAccademica] }}</dd>
        </div>
        <div v-if="riepilogo.titolo">
          <dt class="font-semibold text-slate-700">Oggetto</dt>
          <dd class="text-slate-900">{{ riepilogo.titolo }}</dd>
        </div>
        <div>
          <dt class="font-semibold text-slate-700">Anteprima descrizione (cifrata E2E all'invio)</dt>
          <dd class="whitespace-pre-line text-slate-900">{{ riepilogo.anteprimaDescrizione }}</dd>
        </div>
        <div>
          <dt class="font-semibold text-slate-700">Materiale allegato</dt>
          <dd class="text-slate-900">
            {{ riepilogo.numeroEventiDiario }} eventi del diario · {{ riepilogo.numeroAllegatiTotali }} allegati totali
          </dd>
        </div>
      </dl>
    </div>

    <template #footer>
      <div class="flex justify-end gap-3">
        <Button
          type="button"
          label="Torna al modulo"
          severity="secondary"
          outlined
          :disabled="inInvio"
          @click="emit('annulla')"
        />
        <Button
          type="button"
          label="Conferma e invia al CDF"
          :loading="inInvio"
          @click="emit('conferma')"
        />
      </div>
    </template>
  </Dialog>
</template>
