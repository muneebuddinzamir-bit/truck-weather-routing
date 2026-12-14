import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the browser calls /api on this server, which passes it to Django.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': process.env.API_PROXY ?? 'http://127.0.0.1:8000' } },
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1200 },
})
