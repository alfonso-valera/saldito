import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      workbox: { clientsClaim: true, globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'] },
      manifest: {
        name: 'Saldito', short_name: 'Saldito', lang: 'es',
        description: 'Cuánto gastas al mes y al año, claro.',
        start_url: './', display: 'standalone',
        background_color: '#f4f5f7', theme_color: '#f4f5f7',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
