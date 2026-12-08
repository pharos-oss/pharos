<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import { useRouter } from 'vue-router'
import { gestoreAccesso } from '../../../core/composizione'
import type { AttivazioneMfa } from '../services/gestoreAccesso'

const router = useRouter()
const caricamento = ref(true)
const fattoreId = ref<string | null>(null)
const attivazione = ref<AttivazioneMfa | null>(null)
const codice = ref('')
const errore = ref<string | null>(null)
const inCorso = ref(false)

onMounted(async () => {
  try {
    const stato = await gestoreAccesso.statoMfa()
    if (stato.attivo) {
      fattoreId.value = stato.fattoreId
    } else {
      attivazione.value = await gestoreAccesso.avviaAttivazioneMfa()
      fattoreId.value = attivazione.value.fattoreId
    }
  } catch (e) {
    errore.value = e instanceof Error ? e.message : 'Verifica in due passaggi non disponibile.'
  } finally {
    caricamento.value = false
  }
})

async function verifica(): Promise<void> {
  if (inCorso.value || !fattoreId.value) return
  errore.value = null
  inCorso.value = true
  try {
    await gestoreAccesso.verificaCodiceMfa(fattoreId.value, codice.value)
    await router.push('/cdf')
  } catch (e) {
    errore.value = e instanceof Error ? e.message : 'Verifica non riuscita.'
    codice.value = ''
  } finally {
    inCorso.value = false
  }
}
</script>

<template>
  <main class="mx-auto flex max-w-md flex-col gap-6 p-6">
    <header class="flex flex-col gap-1">
      <h1 class="text-2xl font-bold">Verifica in due passaggi</h1>
      <p v-if="attivazione" class="text-sm text-gray-600">
        Per proteggere le segnalazioni, il Consigliere di Fiducia deve collegare un'app di
        autenticazione (per esempio Google Authenticator). Si fa una volta sola.
      </p>
      <p v-else class="text-sm text-gray-600">
        Inserisci il codice a 6 cifre mostrato dalla tua app di autenticazione.
      </p>
    </header>

    <Message v-if="errore" severity="error" role="alert" data-testid="errore-mfa">
      {{ errore }}
    </Message>

    <section v-if="attivazione" class="flex flex-col gap-3" data-testid="attivazione-mfa">
      <p class="text-sm">1. Inquadra il codice QR con l'app di autenticazione.</p>
      <img :src="attivazione.qrCode" alt="Codice QR per l'app di autenticazione" class="h-48 w-48 self-center" />
      <p class="text-sm">
        Se non puoi inquadrarlo, inserisci a mano questa chiave:
        <code class="break-all font-mono" data-testid="segreto-mfa">{{ attivazione.segreto }}</code>
      </p>
      <p class="text-sm">2. Scrivi qui sotto il codice a 6 cifre che l'app ti mostra.</p>
    </section>

    <form v-if="!caricamento && fattoreId" class="flex flex-col gap-4" @submit.prevent="verifica">
      <div class="flex flex-col gap-2">
        <label for="mfa-codice" class="font-medium">Codice a 6 cifre</label>
        <InputText
          id="mfa-codice"
          v-model="codice"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          required
          data-testid="mfa-codice"
        />
      </div>
      <Button type="submit" label="Verifica" :loading="inCorso" data-testid="btn-verifica-mfa" />
    </form>
  </main>
</template>
