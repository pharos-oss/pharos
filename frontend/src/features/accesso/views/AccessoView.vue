<script setup lang="ts">
import { ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Password from 'primevue/password'
import { useRouter } from 'vue-router'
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
  <main class="mx-auto flex max-w-md flex-col gap-6 p-6">
    <header class="flex flex-col gap-1">
      <h1 class="text-2xl font-bold">Accedi a Pharos</h1>
      <p class="text-sm text-gray-600">Usa le tue credenziali dell'Università.</p>
    </header>

    <Message v-if="errore" severity="error" role="alert" data-testid="errore-accesso">
      {{ errore }}
    </Message>

    <form class="flex flex-col gap-4" @submit.prevent="accedi">
      <div class="flex flex-col gap-2">
        <label for="accesso-email" class="font-medium">E-mail istituzionale</label>
        <InputText id="accesso-email" v-model="email" type="email" autocomplete="username" required />
      </div>
      <div class="flex flex-col gap-2">
        <label for="accesso-password" class="font-medium">Password</label>
        <Password
          v-model="password"
          input-id="accesso-password"
          :feedback="false"
          toggle-mask
          autocomplete="current-password"
          required
          fluid
        />
      </div>
      <Button type="submit" label="Accedi" :loading="inCorso" data-testid="btn-accedi" />
    </form>
  </main>
</template>
