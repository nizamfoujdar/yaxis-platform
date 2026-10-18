import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Override when the API runs elsewhere, e.g. a second checkout on another port.
      '/api': process.env.VITE_API_TARGET || 'http://localhost:4000',
    },
  },
})
