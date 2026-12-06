import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Pharos',
        short_name: 'Pharos',
        description: 'Piattaforma riservata di supporto e segnalazione',
        theme_color: '#1e3a5f',
        background_color: '#ffffff',
        display: 'standalone',
        lang: 'it',
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            // ADR-002 Sez. 4.6: nessun caching per Edge Functions, REST sensibili e Storage
            urlPattern: /\/(functions|storage|auth)\/v1\//,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /\/rest\/v1\/servizio_territoriale/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'servizi-territoriali-cache',
            },
          },
          {
            urlPattern: /\/rest\/v1\//,
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});