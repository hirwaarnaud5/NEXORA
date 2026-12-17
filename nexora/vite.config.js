import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  envPrefix: ['VITE_', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY'],
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'Nexora General Business Logo.png',
        'Nexora Mattress Logo Icon.png',
        'NGB Lettermark App Icon.png',
        'nexora-app-icon-192.png',
        'nexora-app-icon-512.png',
      ],
      manifest: {
        name: 'Nexora Rwandafoam Shop Manager',
        short_name: 'Nexora Shop',
        description: 'Sales and profit management for a Rwandafoam shop.',
        theme_color: '#163a67',
        background_color: '#f5f7fb',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/nexora-app-icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/nexora-app-icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
    }),
  ],
})
