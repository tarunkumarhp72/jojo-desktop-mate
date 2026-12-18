import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const path = (p: string): string => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  // Relative URLs work both at a domain root and under /jojo-desktop-mate/ on GitHub Pages.
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@shared': path('../src/shared'),
      '@avatar': path('../src/renderer/src/avatar/scene'),
      '@': path('./src')
    },
    // The avatar code lives in ../src; make it use this folder's packages.
    dedupe: ['react', 'react-dom', 'three', '@react-three/fiber', '@react-three/drei']
  },
  server: { port: 5210, strictPort: true, fs: { allow: ['..'] } },
  build: { chunkSizeWarningLimit: 1200 }
})
