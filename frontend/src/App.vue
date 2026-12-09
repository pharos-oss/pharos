<script setup lang="ts">
import { computed } from 'vue'
import Button from 'primevue/button'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { useSessioneStore } from './core/stores/sessione.ts'
import { gestoreAccesso } from './core/composizione'
import CampanellaNotifiche from './features/notifiche/components/CampanellaNotifiche.vue'
import LayoutAreaCdf from './features/pratiche-cdf/components/LayoutAreaCdf.vue'
import logoPharos from './assets/logo-pharos.png'

const router = useRouter()
const route = useRoute()
const sessione = useSessioneStore()

// Le rotte `/cdf/...` usano il layout dell'area Consigliere di Fiducia (MU_07 / MU_08).
const isAreaCdf = computed(() => route.meta.area === 'cdf')

// Sulle pagine di accesso e di verifica a due passaggi i link di navigazione rimbalzerebbero
// tutti su /accesso: restano solo il logo e l'uscita rapida.
const mostraNavigazione = computed(() => sessione.isAutenticato && !route.meta.mfa)

function vaiAPratiche(): void {
  void router.push('/pratiche')
}

function tornaAllaHome(): void {
  void router.push('/')
}

async function esci(): Promise<void> {
  await gestoreAccesso.esci()
  await router.push('/accesso')
}
</script>

<template>
  <LayoutAreaCdf v-if="isAreaCdf">
    <RouterView />
  </LayoutAreaCdf>

  <div v-else class="min-h-screen bg-[#fdeee8] text-[#232f54]">
    <a
      href="#contenuto-principale"
      class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:font-semibold focus:text-slate-900 focus:shadow"
    >
      Vai al contenuto principale
    </a>

    <header class="border-b border-[#e8e4f5] bg-white">
      <nav
        aria-label="Navigazione principale"
        class="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3"
      >
        <div class="flex items-center gap-6">
          <RouterLink
            v-if="mostraNavigazione"
            to="/segnalazioni/nuova"
            class="flex items-center gap-2 text-xl font-bold tracking-tight text-[#7a68b8]"
          >
            <img :src="logoPharos" alt="" class="h-9 w-auto" data-testid="logo-pharos" />
            Pharos
          </RouterLink>
          <span v-else class="flex items-center gap-2 text-xl font-bold tracking-tight text-[#7a68b8]">
            <img :src="logoPharos" alt="" class="h-9 w-auto" data-testid="logo-pharos" />
            Pharos
          </span>
          <template v-if="mostraNavigazione">
            <RouterLink
              to="/segnalazioni/nuova"
              class="text-sm font-medium text-slate-700 hover:text-[#5d4ea0]"
            >
              Nuova segnalazione
            </RouterLink>
            <RouterLink to="/diario" class="text-sm font-medium text-slate-700 hover:text-[#5d4ea0]">
              Diario delle evidenze
            </RouterLink>
            <RouterLink
              to="/pratiche"
              class="text-sm font-medium text-slate-700 hover:text-[#5d4ea0]"
            >
              Stato pratiche
            </RouterLink>
            <RouterLink
              to="/rubrica"
              class="text-sm font-medium text-slate-700 hover:text-slate-900"
            >
              Servizi di supporto
            </RouterLink>
          </template>
        </div>

        <div class="flex items-center gap-2">
          <CampanellaNotifiche v-if="sessione.isAutenticato" />
          <Button
            v-if="sessione.isAutenticato"
            type="button"
            label="Esci"
            severity="secondary"
            size="small"
            outlined
            data-testid="btn-esci"
            @click="esci"
          />
          <Button
            type="button"
            label="Uscita rapida"
            severity="danger"
            size="small"
            aria-label="Uscita rapida di emergenza (Panic Button)"
            @click="sessione.attivaPanicButton()"
          />
        </div>
      </nav>
    </header>

    <div id="contenuto-principale">
      <RouterView v-slot="{ Component }">
        <component
          :is="Component"
          @vai-a-pratiche="vaiAPratiche"
          @torna-home="tornaAllaHome"
        />
      </RouterView>
    </div>
  </div>
</template>
