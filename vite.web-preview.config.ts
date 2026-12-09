import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Browser-only preview of the two renderer windows. Useful for styling the UI
 * and checking the 3D scene without launching Electron.
 *
 *   npm run preview:web
 *   http://localhost:5199/avatar.html?reminder=water
 */
export default defineConfig({
  root: 'src/renderer',
  resolve: {
    alias: {
      '@shared': resolve('src/shared'),
      '@renderer': resolve('src/renderer/src')
    }
  },
  plugins: [react(), tailwindcss()],
  server: {
    port: 5199,
    strictPort: true
  },
  build: {
    outDir: resolve('preview-dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        avatar: resolve('src/renderer/avatar.html'),
        settings: resolve('src/renderer/settings.html')
      }
    }
  }
})
