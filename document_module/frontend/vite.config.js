import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Proxy kept for non-multipart requests (preview, save, list).
    // Upload goes directly to :8000 to avoid http-proxy stripping the
    // multipart boundary from Content-Type headers.
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        secure: false,
        configure: (proxy) => {
          // Preserve the original Content-Type (including boundary param)
          proxy.on('proxyReq', (proxyReq, req) => {
            if (req.headers['content-type']) {
              proxyReq.setHeader('content-type', req.headers['content-type'])
            }
          })
        },
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
})
