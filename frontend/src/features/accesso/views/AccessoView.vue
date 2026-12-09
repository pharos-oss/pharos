<script setup lang="ts">
import { ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Password from 'primevue/password'
import { useRouter } from 'vue-router'
import logo from '../../../assets/logo-pharos.png'
import { gestoreAccesso } from '../../../core/composizione'
import { PAGINA_MFA, paginaIniziale } from '../services/gestoreAccesso'

const router = useRouter()
const email = ref('')
const password = ref('')
const errore = ref<string | null>(null)
const inCorso = ref(false)

async function accedi(): Promise<void> {
  if (inCorso.value) return
  errore.value = null
  inCorso.value = true
  try {
    const ruolo = await gestoreAccesso.accedi(email.value, password.value)
    await router.push(ruolo === 'CDF' ? PAGINA_MFA : paginaIniziale(ruolo))
  } catch (e) {
    errore.value = e instanceof Error ? e.message : 'Accesso non riuscito.'
  } finally {
    inCorso.value = false
  }
}
</script>

<template>
  <main class="flex min-h-screen flex-col items-center bg-[#fdeee8] px-5 py-10 text-[#232f54]">
    <header class="flex flex-col items-center gap-1 text-center">
      <img :src="logo" alt="" class="h-20 w-auto" />
      <h1 class="text-4xl font-bold text-[#7a68b8]">Pharos</h1>
      <p class="text-lg font-semibold text-[#c9a85c]">Mai più soli.</p>
      <p class="mt-3 max-w-xs text-sm font-medium">
        Le tue segnalazioni arrivano solo al consigliere di fiducia.
      </p>
    </header>

    <section
      class="mt-8 flex w-full max-w-md flex-col gap-5 rounded-3xl border border-[#e8e4f5] bg-white p-6 shadow-sm"
      aria-labelledby="titolo-accesso"
    >
      <div class="flex flex-col gap-1 border-b border-[#ece9f6] pb-3">
        <h2 id="titolo-accesso" class="text-xl font-bold">Accedi a Pharos</h2>
        <p class="text-sm text-slate-500">Usa le tue credenziali dell'Università.</p>
      </div>

      <Message v-if="errore" severity="error" role="alert" data-testid="errore-accesso">
        {{ errore }}
      </Message>

      <form class="flex flex-col gap-4" @submit.prevent="accedi">
        <div class="flex flex-col gap-2">
          <label for="accesso-email" class="text-sm font-semibold text-slate-600">
            E-mail istituzionale
          </label>
          <InputText
            id="accesso-email"
            v-model="email"
            type="email"
            autocomplete="username"
            required
            fluid
            class="rounded-xl! border-[#d9d3ee]! bg-[#f8f7fd]! py-3!"
          />
        </div>
        <div class="flex flex-col gap-2">
          <label for="accesso-password" class="text-sm font-semibold text-slate-600">Password</label>
          <Password
            v-model="password"
            input-id="accesso-password"
            :feedback="false"
            toggle-mask
            autocomplete="current-password"
            required
            fluid
            input-class="rounded-xl! border-[#d9d3ee]! bg-[#f8f7fd]! py-3!"
          />
        </div>
        <Button
          type="submit"
          label="Accedi"
          :loading="inCorso"
          fluid
          class="rounded-2xl! border-[#7a68b8]! bg-[#7a68b8]! py-3! font-bold! hover:bg-[#5d4ea0]!"
          data-testid="btn-accedi"
        />
      </form>
    </section>

    <p class="mt-8 max-w-xs text-center text-xs text-slate-400">
      Questa app non è un servizio di emergenza. In caso di immediato pericolo chiama il 112 o il 1522.
    </p>
  </main>
</template>
