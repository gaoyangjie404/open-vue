import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: { proxy: {
    '/api': process.env.ORIGIN_API || 'http://127.0.0.1:18080',
    '/ws': { target: (process.env.ORIGIN_API || 'http://127.0.0.1:18080').replace(/^http/, 'ws'), ws: true }
  } }
})
