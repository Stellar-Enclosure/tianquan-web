import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { egonFaviconPlugin } from '@stellar-enclosure/stellar-enclosure-web-shared/vite-plugin'

export default defineConfig(({ mode }) => {
  const configuredBase = loadEnv(mode, process.cwd(), 'VITE_').VITE_BASE_PATH ?? '/'
  if (
    !configuredBase.startsWith('/') ||
    configuredBase.startsWith('//') ||
    /[\\?#%]/.test(configuredBase) ||
    /\/{2,}/.test(configuredBase) ||
    configuredBase.split('/').some((segment) => segment === '.' || segment === '..')
  ) {
    throw new Error('Invalid VITE_BASE_PATH')
  }
  const basePath = configuredBase === '/' ? '/' : configuredBase.replace(/\/?$/, '/')

  return {
    base: basePath,
    plugins: [react(), egonFaviconPlugin()],
    resolve: {
      dedupe: ['react', 'react-dom', 'antd', 'react-router-dom', '@ant-design/icons'],
    },
    server: {
      host: '127.0.0.1',
      port: 18121,
      strictPort: true,
      proxy: {
        '/api/v1/tianquan': {
          target: 'http://127.0.0.1:18120',
          changeOrigin: true,
        },
        '/.well-known': {
          target: 'http://127.0.0.1:18120',
          changeOrigin: true,
        },
      },
    },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 1200,
    },
    test: {
      environment: 'jsdom',
      fileParallelism: false,
      setupFiles: './src/test/setup.ts',
      exclude: ['node_modules/**', 'dist/**'],
    },
  }
})
