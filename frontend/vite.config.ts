import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      // Local-disk fallback for project photo uploads (see backend/src/lib/storage.js)
      // — once S3_BUCKET etc. are set on the API, uploads go straight to R2/S3 and
      // this proxy simply never gets hit.
      '/uploads': 'http://localhost:4000',
    },
  },
})
