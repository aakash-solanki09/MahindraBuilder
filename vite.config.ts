import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    sourcemap: false,
  },
  server: {
    port: 7001,
    strictPort: true,
    // Safe default: bind only to localhost (never expose Vite dev server publicly)
    host: process.env.VITE_HOST || '127.0.0.1',
    fs: {
      strict: true,
      deny: [
        '.env',
        '.env.*',
        '*.pem',
        '*.key',
        'server/**',
        'docker-compose*.yml',
        '.git/**',
      ],
    },
    hmr: {
      host: process.env.VITE_HMR_HOST || 'localhost',
      port: 7001,
      clientPort: process.env.VITE_HMR_CLIENT_PORT ? parseInt(process.env.VITE_HMR_CLIENT_PORT, 10) : undefined,
      protocol: process.env.VITE_HMR_PROTOCOL === 'https' || process.env.VITE_HMR_PROTOCOL === 'wss' ? 'wss' : 'ws'
    },
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:5011',
        changeOrigin: true,
        secure: false
      },
      '/uploads': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:5011',
        changeOrigin: true,
        secure: false
      }
    }
  },
})
