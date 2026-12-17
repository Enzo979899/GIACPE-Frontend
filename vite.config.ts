import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const backend = process.env.GIACPE_BACKEND_URL ?? 'http://127.0.0.1:8080';

export default defineConfig(({ mode }) => ({
  cacheDir: process.env.GIACPE_VITE_CACHE,
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: mode === 'mocked-e2e' ? undefined : {
      '^/api(?:/|\\?|$)': { target: backend, changeOrigin: true },
      '^/activate(?:\\?|$)': { target: backend, changeOrigin: true },
    },
  },
}));
