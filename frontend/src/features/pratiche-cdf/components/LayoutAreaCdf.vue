<script setup lang="ts">
import logoPharos from '../../../assets/logo-pharos-chiaro.png';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { gestoreAccesso } from '../../../core/composizione';
import { nuoveDaPrendereInCarico } from '../services/contatoreNuovePratiche';

const route = useRoute();
const router = useRouter();

/** Esce, svuota le chiavi in memoria e torna alla pagina di accesso. */
async function esci(): Promise<void> {
  await gestoreAccesso.esci();
  await router.push('/accesso');
}

const voci = [
  {
    gruppo: 'Principale',
    elementi: [
      { etichetta: 'Dashboard', icona: 'pi-th-large', nomeRoute: 'cdf-dashboard', badge: true },
    ],
  },
  {
    gruppo: 'Gestione',
    elementi: [
      { etichetta: 'Pratiche', icona: 'pi-file', nomeRoute: 'cdf-dashboard', badge: false },
      { etichetta: 'Report', icona: 'pi-chart-bar', nomeRoute: null, badge: false },
    ],
  },
  {
    gruppo: 'Impostazioni',
    elementi: [
      { etichetta: 'Gestione Assenza', icona: 'pi-calendar', nomeRoute: null, badge: false },
    ],
  },
];

function isAttiva(nomeRoute: string | null, etichetta: string): boolean {
  if (!nomeRoute) return false;
  const inDettaglio = route.name === 'cdf-dettaglio-pratica';
  if (etichetta === 'Pratiche') return inDettaglio;
  if (etichetta === 'Dashboard') return route.name === 'cdf-dashboard';
  return false;
}
</script>

<template>
  <div class="flex min-h-screen flex-col bg-[#fdeee8] text-slate-900">
    <a
      href="#contenuto-principale"
      class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:font-semibold focus:text-slate-900 focus:shadow"
    >
      Vai al contenuto principale
    </a>

    <header class="flex items-center justify-between bg-[#232f54] px-6 py-4 text-white">
      <div class="flex items-center gap-4">
        <img
          :src="logoPharos"
          alt="Logo Pharos"
          class="h-12 w-auto"
          data-testid="logo-pharos"
        />
        <span class="text-2xl font-bold tracking-wider">PHAROS</span>
        <span class="text-sm tracking-widest text-slate-200">Area Consigliere di Fiducia</span>
      </div>

      <div class="flex items-center gap-5">
        <span
          class="relative inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10"
          role="img"
          :aria-label="`Notifiche: ${nuoveDaPrendereInCarico} nuove segnalazioni`"
          data-testid="campanella-notifiche"
        >
          <i class="pi pi-bell" aria-hidden="true" />
          <span
            v-if="nuoveDaPrendereInCarico > 0"
            class="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold"
          >
            {{ nuoveDaPrendereInCarico }}
          </span>
        </span>

        <div class="flex items-center gap-3">
          <span
            class="flex h-10 w-10 items-center justify-center rounded-full bg-[#5b6dc7] text-sm font-bold"
            aria-hidden="true"
          >
            CDF
          </span>
          <div class="leading-tight">
            <p class="text-sm font-semibold">Consigliere di Fiducia</p>
            <p class="text-xs text-slate-300">Accesso riservato</p>
          </div>
        </div>

        <button
          type="button"
          class="inline-flex items-center gap-2 rounded border border-white/40 px-3 py-2 text-sm font-semibold text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          data-testid="btn-esci"
          @click="esci"
        >
          <i class="pi pi-sign-out" aria-hidden="true" />
          Esci
        </button>
      </div>
    </header>

    <div class="flex flex-1">
      <nav aria-label="Navigazione principale" class="hidden w-64 shrink-0 border-r border-slate-200 bg-white py-6 md:block">
        <div v-for="blocco in voci" :key="blocco.gruppo" class="mb-6">
          <p class="px-6 pb-2 text-xs font-semibold uppercase tracking-widest text-slate-600">
            {{ blocco.gruppo }}
          </p>
          <ul>
            <li v-for="voce in blocco.elementi" :key="voce.etichetta">
              <component
                :is="voce.nomeRoute ? RouterLink : 'span'"
                v-bind="voce.nomeRoute ? { to: { name: voce.nomeRoute } } : {}"
                :class="[
                  'flex items-center gap-3 border-l-4 px-6 py-3 text-base',
                  isAttiva(voce.nomeRoute, voce.etichetta)
                    ? 'border-[#7a68b8] bg-[#f3f0fb] font-semibold text-[#5d4ea0]'
                    : 'border-transparent text-slate-700',
                  voce.nomeRoute ? 'hover:bg-slate-50' : 'cursor-not-allowed opacity-60',
                ]"
              >
                <i :class="['pi', voce.icona]" aria-hidden="true" />
                <span class="flex-1">{{ voce.etichetta }}</span>
                <span v-if="!voce.nomeRoute" class="sr-only">(non ancora disponibile)</span>
                <span
                  v-if="voce.badge && nuoveDaPrendereInCarico > 0"
                  class="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white"
                >
                  {{ nuoveDaPrendereInCarico }}
                </span>
              </component>
            </li>
          </ul>
        </div>
      </nav>

      <div id="contenuto-principale" class="flex-1">
        <slot />
      </div>
    </div>
  </div>
</template>
