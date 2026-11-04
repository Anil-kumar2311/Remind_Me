import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot, '')
  const backendPort = env.PORT || '5000'

  return {
    plugins: [react()],
    server: {
      port: 8000,
      proxy: {
        '/api': {
          target: `http://localhost:${backendPort}`
        }
      },
      watch: {
        usePolling: true,
      },
    },
  }
})
