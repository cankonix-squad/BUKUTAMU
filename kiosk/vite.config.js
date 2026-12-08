import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const shared = fileURLToPath(new URL('../shared/src', import.meta.url))

// Aplikasi kiosk disajikan di /kiosk/ (domain sama dengan aplikasi staf).
export default defineConfig({
  base: '/kiosk/',
  plugins: [react()],
  resolve: {
    alias: { '@shared': shared },
    // Kode di ../shared harus memakai paket dari node_modules project ini.
    dedupe: ['react', 'react-dom', 'react-router-dom', 'tesseract.js'],
  },
  server: {
    port: 5174,
    strictPort: true,
    fs: { allow: ['..'] },
    proxy: { '/api': process.env.API_URL || 'http://localhost:8080' },
  },
})
