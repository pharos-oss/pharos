import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: '/segnalazioni/nuova',
  },
  {
    path: '/accesso',
    name: 'accesso',
    component: () => import('../../features/accesso/views/AccessoView.vue'),
    meta: { titolo: 'Accesso', pubblica: true },
  },
  {
    path: '/accesso/mfa',
    name: 'accesso-mfa',
    component: () => import('../../features/accesso/views/MfaView.vue'),
    meta: { titolo: 'Verifica in due passaggi', mfa: true },
  },
  {
    path: '/diario',
    name: 'diario-eventi',
    component: () =>
      import('../../features/registrazione-evento-diario/views/RegistrazioneEventoDiarioView.vue'),
    meta: {
      titolo: 'Diario delle evidenze',
    },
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
    component: () => import('../../features/stato-segnalazione/views/elencoSegnalazioniView.vue'),
    meta: {
      titolo: 'Le mie segnalazioni',
    },
  },
  {
    path: '/pratiche/:idPratica',
    name: 'dettaglio-segnalazione',
    component: () => import('../../features/stato-segnalazione/views/dettaglioSegnalazioneView.vue'),
    meta: {
      titolo: 'Dettaglio segnalazione',
    },
  },
  {
    path: '/rubrica',
    name: 'rubrica-servizi',
    component: () => import('../../features/rubrica-servizi/views/rubricaServiziView.vue'),
    meta: {
      titolo: 'Servizi di supporto',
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
