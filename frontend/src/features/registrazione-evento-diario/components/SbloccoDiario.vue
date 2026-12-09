<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Button from 'primevue/button'
import Message from 'primevue/message'
import Password from 'primevue/password'
import { gestoreCifraturaClient } from '../../../core/crypto/gestoreCifraturaClient'
import { useSessioneStore } from '../../../core/stores/sessione'
import { supabase } from '../../../core/supabase/client'
import { GestoreSbloccoDiario, type StatoDiario } from '../services/gestoreSbloccoDiario'

const props = defineProps<{ gestore?: GestoreSbloccoDiario }>()
const emit = defineEmits<{ sbloccato: [] }>()

const gestore =
  props.gestore ?? new GestoreSbloccoDiario(supabase, gestoreCifraturaClient, useSessioneStore())

const stato = ref<StatoDiario | null>(null)
const passphrase = ref('')
const conferma = ref('')
const errore = ref<string | null>(null)
const inCorso = ref(false)
const recoveryKey = ref<string | null>(null)
const recoverySalvata = ref(false)

onMounted(async () => {
  try {
    stato.value = await gestore.stato()
  } catch (e) {
    errore.value = e instanceof Error ? e.message : 'Diario non disponibile.'
  }
})

async function sblocca(): Promise<void> {
  if (inCorso.value) return
  errore.value = null
  inCorso.value = true
  try {
    await gestore.sblocca(passphrase.value)
    emit('sbloccato')
  } catch (e) {
    errore.value = e instanceof Error ? e.message : 'Sblocco non riuscito.'
    passphrase.value = ''
  } finally {
    inCorso.value = false
  }
}

async function crea(): Promise<void> {
  if (inCorso.value) return
  errore.value = null
  if (passphrase.value !== conferma.value) {
    errore.value = 'Le due password non coincidono.'
    return
  }
  inCorso.value = true
  try {
    recoveryKey.value = await gestore.crea(passphrase.value)
  } catch (e) {
    errore.value = e instanceof Error ? e.message : 'Creazione non riuscita.'
  } finally {
    inCorso.value = false
  }
}

function continua(): void {
  gestore.completaCreazione()
  emit('sbloccato')
}
</script>

<template>
  <section
    class="flex flex-col gap-4 rounded-3xl border border-[#e8e4f5] bg-white p-6 shadow-sm"
    data-testid="sblocco-diario"
  >
    <Message v-if="errore" severity="error" role="alert" data-testid="errore-diario">
      {{ errore }}
    </Message>

    <div v-if="recoveryKey" class="flex flex-col gap-4">
      <h2 class="text-xl font-bold">Salva la tua chiave di recupero</h2>
      <p class="text-sm text-slate-600">
        Se dimentichi la password, solo questa chiave permette di riaprire il diario. Non viene
        salvata da nessuna parte e non sarà più mostrata.
      </p>
      <code
        class="break-all rounded-xl bg-[#f3f0fb] p-3 font-mono text-sm"
        data-testid="recovery-key"
        >{{ recoveryKey }}</code
      >
      <label class="flex items-center gap-2 text-sm">
        <input v-model="recoverySalvata" type="checkbox" data-testid="check-recovery" />
        L'ho copiata in un posto sicuro.
      </label>
      <Button
        type="button"
        label="Continua"
        :disabled="!recoverySalvata"
        fluid
        class="rounded-2xl! border-[#7a68b8]! bg-[#7a68b8]! py-3! font-bold!"
        data-testid="btn-continua"
        @click="continua"
      />
    </div>

    <form v-else-if="stato === 'presente'" class="flex flex-col gap-4" @submit.prevent="sblocca">
      <div class="flex flex-col gap-1">
        <h2 class="text-xl font-bold">Sblocca il tuo diario</h2>
        <p class="text-sm text-slate-600">
          Inserisci la password del diario. Resta solo sul tuo dispositivo.
        </p>
      </div>
      <Password
        v-model="passphrase"
        :feedback="false"
        toggle-mask
        autocomplete="current-password"
        aria-label="Password del diario"
        required
        fluid
        input-class="rounded-xl! border-[#d9d3ee]! bg-[#f8f7fd]! py-3!"
        input-id="sblocco-passphrase"
      />
      <Button
        type="submit"
        label="Sblocca"
        :loading="inCorso"
        fluid
        class="rounded-2xl! border-[#7a68b8]! bg-[#7a68b8]! py-3! font-bold!"
        data-testid="btn-sblocca"
      />
    </form>

    <form v-else-if="stato === 'assente'" class="flex flex-col gap-4" @submit.prevent="crea">
      <div class="flex flex-col gap-1">
        <h2 class="text-xl font-bold">Crea il tuo diario</h2>
        <p class="text-sm text-slate-600">
          Scegli una password di almeno 8 caratteri. Serve a proteggere le tue evidenze: senza
          di lei nessuno, nemmeno noi, può leggerle.
        </p>
      </div>
      <Password
        v-model="passphrase"
        :feedback="false"
        toggle-mask
        autocomplete="new-password"
        aria-label="Nuova password"
        placeholder="Password"
        required
        fluid
        input-class="rounded-xl! border-[#d9d3ee]! bg-[#f8f7fd]! py-3!"
        input-id="sblocco-passphrase"
      />
      <Password
        v-model="conferma"
        :feedback="false"
        toggle-mask
        autocomplete="new-password"
        aria-label="Ripeti la password"
        placeholder="Ripeti la password"
        required
        fluid
        input-class="rounded-xl! border-[#d9d3ee]! bg-[#f8f7fd]! py-3!"
        input-id="sblocco-conferma"
      />
      <Button
        type="submit"
        label="Crea il diario"
        :loading="inCorso"
        fluid
        class="rounded-2xl! border-[#7a68b8]! bg-[#7a68b8]! py-3! font-bold!"
        data-testid="btn-crea-diario"
      />
    </form>

    <p v-else-if="!errore" class="text-sm text-slate-500">Caricamento…</p>
  </section>
</template>
