import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const shared = fileURLToPath(new URL('../shared/src', import.meta.url))
const api = process.env.API_URL || 'http://localhost:8080'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@shared': shared },
    // Kode di ../shared harus memakai paket dari node_modules project ini.
    dedupe: ['react', 'react-dom', 'react-router-dom', 'tesseract.js'],
  },
  server: {
    fs: { allow: ['..'] },
    proxy: {
      '/api': api,
      // Aplikasi kiosk (npm run dev di kiosk/, port 5174) ikut bisa dibuka lewat port ini.
      '/kiosk/': { target: 'http://localhost:5174', ws: true },
    },
  },
})
