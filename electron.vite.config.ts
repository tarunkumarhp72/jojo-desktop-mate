import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin, loadEnv } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const shared = resolve('src/shared')

export default defineConfig(({ command, mode }) => {
  // The 3T API key lives only in .env.local on the build machine (git ignores it),
  // or in the JOJO_3T_API_KEY environment variable. It is written into the built app.
  const env = loadEnv(mode, process.cwd(), 'JOJO_')
  const key = process.env.JOJO_3T_API_KEY ?? env.JOJO_3T_API_KEY ?? ''
  // Google Calendar is optional: without these the app says it is not set up.
  const googleId = process.env.JOJO_GOOGLE_CLIENT_ID ?? env.JOJO_GOOGLE_CLIENT_ID ?? ''
  const googleSecret = process.env.JOJO_GOOGLE_CLIENT_SECRET ?? env.JOJO_GOOGLE_CLIENT_SECRET ?? ''
  if (command === 'build' && !key) {
    throw new Error('JOJO_3T_API_KEY is missing: add it to .env.local (see .env.example) before building jojo.')
  }

  return {
    // electron-vite leaves code unminified unless asked.
    main: {
      build: { minify: 'esbuild' },
      plugins: [externalizeDepsPlugin()],
      resolve: { alias: { '@shared': shared } },
      define: {
        __JOJO_3T_API_KEY__: JSON.stringify(key),
        __JOJO_GOOGLE_CLIENT_ID__: JSON.stringify(googleId),
        __JOJO_GOOGLE_CLIENT_SECRET__: JSON.stringify(googleSecret)
      }
    },
    preload: {
      build: { minify: 'esbuild' },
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
        minify: 'esbuild',
        rollupOptions: {
          input: {
            avatar: resolve('src/renderer/avatar.html'),
            settings: resolve('src/renderer/settings.html'),
            topbar: resolve('src/renderer/topbar.html'),
            effect: resolve('src/renderer/effect.html')
          }
        }
      }
    }
  }
})
