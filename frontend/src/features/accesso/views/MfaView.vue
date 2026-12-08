<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import { useRouter } from 'vue-router'
import logo from '../../../assets/logo-pharos-chiaro.png'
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
  <main class="min-h-screen bg-[#fdeee8] text-[#232f54]">
    <div class="bg-[#232f54] px-5 py-4">
      <div class="mx-auto flex max-w-md items-center gap-3">
        <img :src="logo" alt="" class="h-9 w-auto" />
        <span class="text-lg font-bold tracking-wide text-white">PHAROS</span>
        <span class="text-sm tracking-wide text-slate-300">Area Consigliere di Fiducia</span>
      </div>
    </div>

    <div class="mx-auto flex max-w-md flex-col gap-5 px-5 py-8">
      <header class="flex flex-col gap-1">
        <h1 class="text-2xl font-bold">Verifica in due passaggi</h1>
        <p v-if="attivazione" class="text-sm text-slate-600">
          Per proteggere le segnalazioni, il Consigliere di Fiducia deve collegare un'app di
          autenticazione (per esempio Google Authenticator). Si fa una volta sola.
        </p>
        <p v-else class="text-sm text-slate-600">
          Inserisci il codice a 6 cifre mostrato dalla tua app di autenticazione.
        </p>
      </header>

      <Message v-if="errore" severity="error" role="alert" data-testid="errore-mfa">
        {{ errore }}
      </Message>

      <section
        v-if="attivazione"
        class="flex flex-col gap-3 rounded-3xl border border-[#e8e4f5] bg-white p-5 shadow-sm"
        data-testid="attivazione-mfa"
      >
        <p class="text-sm font-semibold">1. Inquadra il codice QR con l'app di autenticazione.</p>
        <img
          :src="attivazione.qrCode"
          alt="Codice QR per l'app di autenticazione"
          class="h-48 w-48 self-center"
        />
        <p class="text-sm text-slate-600">
          Se non puoi inquadrarlo, inserisci a mano questa chiave:
          <code class="break-all rounded bg-[#f3f0fb] px-1 font-mono" data-testid="segreto-mfa">{{
            attivazione.segreto
          }}</code>
        </p>
        <p class="text-sm font-semibold">2. Scrivi qui sotto il codice a 6 cifre che l'app ti mostra.</p>
      </section>

      <form
        v-if="!caricamento && fattoreId"
        class="flex flex-col gap-4 rounded-3xl border border-[#e8e4f5] bg-white p-5 shadow-sm"
        @submit.prevent="verifica"
      >
        <div class="flex flex-col gap-2">
          <label for="mfa-codice" class="text-sm font-semibold text-slate-600">Codice a 6 cifre</label>
          <InputText
            id="mfa-codice"
            v-model="codice"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="6"
            required
            fluid
            class="rounded-xl! border-[#d9d3ee]! bg-[#f8f7fd]! py-3! text-center! text-xl! tracking-[0.4em]"
            data-testid="mfa-codice"
          />
        </div>
        <Button
          type="submit"
          label="Verifica"
          :loading="inCorso"
          fluid
          class="rounded-2xl! border-[#7a68b8]! bg-[#7a68b8]! py-3! font-bold! hover:bg-[#5d4ea0]!"
          data-testid="btn-verifica-mfa"
        />
      </form>
    </div>
  </main>
</template>
