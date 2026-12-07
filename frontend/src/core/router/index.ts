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
]

export function creaRouterPharos() {
  return createRouter({
    history: createWebHistory(),
    routes,
  })
}

const router = creaRouterPharos()

export default router
