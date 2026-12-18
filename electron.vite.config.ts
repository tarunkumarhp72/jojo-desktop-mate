import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin, loadEnv } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const shared = resolve('src/shared')

export default defineConfig(({ command, mode }) => {
  // The 3T API key lives only in .env.local on the build machine (git ignores it),
  // or in the JOJO_3T_API_KEY environment variable. It is written into the built app.
  const key = process.env.JOJO_3T_API_KEY ?? loadEnv(mode, process.cwd(), 'JOJO_').JOJO_3T_API_KEY ?? ''
  if (command === 'build' && !key) {
    throw new Error('JOJO_3T_API_KEY is missing: add it to .env.local (see .env.example) before building jojo.')
  }

  return {
    main: {
      plugins: [externalizeDepsPlugin()],
      resolve: { alias: { '@shared': shared } },
      define: { __JOJO_3T_API_KEY__: JSON.stringify(key) }
    },
    preload: {
      plugins: [externalizeDepsPlugin()],
      resolve: { alias: { '@shared': shared } }
    },
    renderer: {
      root: 'src/renderer',
      resolve: {
        alias: {
          '@shared': shared,
          '@renderer': resolve('src/renderer/src')
        }
      },
      plugins: [react(), tailwindcss()],
      build: {
        rollupOptions: {
          input: {
            avatar: resolve('src/renderer/avatar.html'),
            settings: resolve('src/renderer/settings.html'),
            topbar: resolve('src/renderer/topbar.html')
          }
        }
      }
    }
  }
})
