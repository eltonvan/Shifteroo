import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// `--mode app` builds what goes inside the Android app: no service worker, since
// the files are already on the phone.
export default defineConfig(({ mode }) => ({
  build: { outDir: mode === 'app' ? 'dist-app' : 'dist' },
  plugins: [
    react(),
    // Keeps the app's own files on the device so the tablet can start without a
    // connection. API responses are never cached here.
    VitePWA({
      disable: mode === 'app',
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      workbox: {
        // Without this "/" would be answered from the saved copy as well.
        directoryIndex: null,
        navigateFallbackDenylist: [
          // These belong to the server, not to the app's own pages.
          /^\/api/, /^\/admin/, /^\/static/,
          // Public pages: always the current prices and legal texts, never a saved old version.
          /^\/(\?.*)?$/, /^\/(impressum|datenschutz|agb|av-vertrag|anbieterwechsel|leistungen)\b/,
        ],
      },
      manifest: {
        name: 'Shifteroo',
        short_name: 'Shifteroo',
        lang: 'de',
        start_url: '/app',
        display: 'standalone',
        background_color: '#F6FAFB',
        theme_color: '#141A45',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  server: { port: 5173 },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: true,
  },
}))
