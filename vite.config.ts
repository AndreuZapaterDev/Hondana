import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-32.png', 'icon-180.png'],
      manifest: {
        name: 'Hondana',
        short_name: 'Hondana',
        description: 'Mi colección de manga',
        lang: 'es',
        start_url: '/',
        display: 'standalone',
        background_color: '#0E0E11',
        theme_color: '#0E0E11',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,woff2}'] },
    }),
  ],
  server: {
    port: 5173,
    strictPort: true,
    watch: process.env.CHOKIDAR_USEPOLLING ? { usePolling: true, interval: 300 } : undefined,
    proxy: {
      // Supabase local (en la misma red de Docker), reenviado al navegador.
      // Solo las rutas de la API: /supabase/functions/_shared es código que la app importa.
      '^/supabase/(auth|rest|storage|functions)/v1/': {
        target: 'http://supabase_kong_hondana:8000',
        rewrite: (path) => path.replace(/^\/supabase/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
  },
})
