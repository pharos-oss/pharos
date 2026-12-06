<script setup lang="ts">
import { ref } from 'vue';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import Password from 'primevue/password';

const props = defineProps<{
  visibile: boolean;
  errore: string | null;
  inCorso: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:visibile', value: boolean): void;
  (e: 'conferma-sblocco', passphrase: string): void;
}>();

const passphrase = ref('');

function inviaForm(): void {
  emit('conferma-sblocco', passphrase.value);
}
</script>

<template>
  <Dialog
    :visible="props.visibile"
    modal
    header="Sblocco chiave privata HSM/KMS del Consigliere di Fiducia"
    :style="{ width: '32rem', maxWidth: '95vw' }"
    @update:visible="emit('update:visibile', $event)"
  >
    <form class="space-y-4" @submit.prevent="inviaForm">
      <p class="text-sm text-slate-700">
        I contenuti delle segnalazioni sono cifrati End-to-End. Inserisci la passphrase dedicata
        (minimo 20 caratteri) per sbloccare in RAM la chiave privata di decifratura.
      </p>

      <Message v-if="props.errore" severity="error" :closable="false">
        {{ props.errore }}
      </Message>

      <div>
        <label for="passphrase-keystore-cdf" class="mb-1 block text-sm font-medium text-slate-800">
          Passphrase Keystore CDF
        </label>
        <Password
          id="passphrase-keystore-cdf"
          v-model="passphrase"
          :feedback="false"
          toggle-mask
          fluid
          autocomplete="off"
          required
        />
      </div>

      <div class="flex justify-end gap-2 pt-2">
        <Button
          type="button"
          label="Annulla"
          severity="secondary"
          outlined
          @click="emit('update:visibile', false)"
        />
        <Button
          type="submit"
          label="Sblocca chiave"
          :loading="props.inCorso"
          :disabled="passphrase.trim().length < 20"
        />
      </div>
    </form>
  </Dialog>
</template>
