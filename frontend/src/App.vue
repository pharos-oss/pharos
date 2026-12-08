<script setup lang="ts">
import { computed } from 'vue'
import Button from 'primevue/button'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { useSessioneStore } from './core/stores/sessione.ts'
import { gestoreAccesso } from './core/composizione'
import CampanellaNotifiche from './features/notifiche/components/CampanellaNotifiche.vue'
import LayoutAreaCdf from './features/pratiche-cdf/components/LayoutAreaCdf.vue'

const router = useRouter()
const route = useRoute()
const sessione = useSessioneStore()

// Le rotte `/cdf/...` usano il layout dell'area Consigliere di Fiducia (MU_07 / MU_08).
const isAreaCdf = computed(() => route.meta.area === 'cdf')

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

  <div v-else class="min-h-screen bg-slate-50 text-slate-900">
    <a
      href="#contenuto-principale"
      class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:font-semibold focus:text-slate-900 focus:shadow"
    >
      Vai al contenuto principale
    </a>

    <header class="border-b border-slate-200 bg-white">
      <nav
        aria-label="Navigazione principale"
        class="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3"
      >
        <div class="flex items-center gap-6">
          <RouterLink
            to="/segnalazioni/nuova"
            class="text-lg font-bold tracking-tight text-slate-900"
          >
            Pharos
          </RouterLink>
          <RouterLink
            to="/segnalazioni/nuova"
            class="text-sm font-medium text-slate-700 hover:text-slate-900"
          >
            Nuova segnalazione
          </RouterLink>
          <RouterLink to="/diario" class="text-sm font-medium text-slate-700 hover:text-slate-900">
            Diario delle evidenze
          </RouterLink>
          <RouterLink
            to="/pratiche"
            class="text-sm font-medium text-slate-700 hover:text-slate-900"
          >
            Stato pratiche
          </RouterLink>
          <RouterLink
            to="/rubrica"
            class="text-sm font-medium text-slate-700 hover:text-slate-900"
          >
            Servizi di supporto
          </RouterLink>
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
