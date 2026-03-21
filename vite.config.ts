import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'logo_192.png', 'logo_512.png'],
      manifest: {
        name: 'Qelto Lyne Salon | Luxe Experience',
        short_name: 'QeltoLyne',
        description: 'Premium Salon Booking & Real-time Queue Management',
        theme_color: '#020617',
        background_color: '#020617',
        display: 'standalone',
        icons: [
          {
            src: 'logo_192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'logo_512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ],
  server: {
    port: 5173,
    host: '0.0.0.0',
    allowedHosts: ['lyne.qelto.in'],
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        timeout: 60000,
        proxyTimeout: 60000
      },
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
        timeout: 60000,
        proxyTimeout: 60000
      }
    }
  }
})
