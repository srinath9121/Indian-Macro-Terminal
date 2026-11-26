import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-charts': ['recharts'],
          'vendor-motion': ['framer-motion'],
          'vendor-three': ['three'],
          'vendor-globe': ['globe.gl', 'react-globe.gl'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
  },
  server: {
    proxy: {
      // Clean backend (port 8001 on IPv4)
      '/api/macro':    { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/api/market':   { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/api/adani':    { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/api/signals':  { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/api/alerts':   { target: 'http://127.0.0.1:8001', changeOrigin: true },
      '/api': {
        target: 'http://127.0.0.1:8001',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://127.0.0.1:8001',
        ws: true,
      },
    },
  },
})
