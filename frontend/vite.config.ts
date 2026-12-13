import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    // Keeps the app's own files on the device so the tablet can start without a
    // connection. API responses are never cached here.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      // These belong to the server, not to the app's own pages.
      workbox: { navigateFallbackDenylist: [/^\/api/, /^\/admin/, /^\/static/] },
      manifest: {
        name: 'Shifteroo',
        short_name: 'Shifteroo',
        lang: 'de',
        start_url: '/app',
        display: 'standalone',
        background_color: '#F6FAFB',
        theme_color: '#2148C8',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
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
})
