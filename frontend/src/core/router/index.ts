import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: '/segnalazioni/nuova',
  },
  {
    path: '/segnalazioni/nuova',
    name: 'nuova-segnalazione',
    component: () => import('../../features/segnalazione/views/invioSegnalazioneView.vue'),
    meta: {
      titolo: 'Nuova segnalazione',
    },
  },
  {
    path: '/pratiche',
    name: 'pratiche-utente',
    component: {
      template:
        '<section class="mx-auto max-w-3xl px-4 py-6"><h1 class="text-xl font-bold text-slate-900">Le mie segnalazioni</h1><p class="mt-2 text-sm text-slate-700">Area di monitoraggio stato pratiche in preparazione.</p></section>',
    },
    meta: {
      titolo: 'Le mie segnalazioni',
    },
  },
  /*
   * Area Consigliere di Fiducia (NP_02_CDF, MU_07 / MU_08).
   * L'autorizzazione effettiva è applicata lato server dalle Edge Functions
   * (`authGuard`: ruolo CDF + MFA); qui si definisce solo la navigazione.
   * `meta.area = 'cdf'` fa montare a `App.vue` il layout dedicato del CDF.
   */
  {
    path: '/cdf',
    name: 'cdf-dashboard',
    component: () => import('../../features/pratiche-cdf/views/DashboardCdfView.vue'),
    meta: { titolo: 'Dashboard Segnalazioni', area: 'cdf' },
  },
  {
    path: '/cdf/pratiche/:idPratica',
    name: 'cdf-dettaglio-pratica',
    component: () => import('../../features/pratiche-cdf/views/DettaglioPraticaCdfView.vue'),
    meta: { titolo: 'Dettaglio pratica', area: 'cdf' },
  },
]

export function creaRouterPharos() {
  return createRouter({
    history: createWebHistory(),
    routes,
  })
}

const router = creaRouterPharos()

export default router
