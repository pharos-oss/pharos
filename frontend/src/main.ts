import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import PrimeVue from 'primevue/config'
import Aura from '@primeuix/themes/aura'
import 'primeicons/primeicons.css'
import './style.css'
import App from './App.vue'
<<<<<<< HEAD
import router from './core/router'
=======
import { router } from './core/router'
>>>>>>> 034f985 (feat: Ultime modifiche e inserimento file.)

createApp(App)
  .use(createPinia())
  .use(router)
  .use(PrimeVue, { theme: { preset: Aura } })
  .mount('#app')
