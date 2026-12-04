import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { apiMiddleware } from './server/middleware.mjs'

// base 用相对路径，构建产物可直接放到任意静态目录托管。
// /api/* 走服务端网关，key 只存在于服务端环境变量，不进入前端 bundle。
export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'llm-api-gateway',
      configureServer(server) {
        server.middlewares.use(apiMiddleware())
      },
      configurePreviewServer(server) {
        server.middlewares.use(apiMiddleware())
      },
    },
  ],
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 900 },
})
