import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  server: {
    // The page and the API share one origin, as they do in production, so the
    // session cookie works without opening up cross-origin access.
    proxy: {
      '/api': 'http://127.0.0.1:3001',
    },
  },
  build: {
    sourcemap: false, // don't publish readable source to visitors
  },
});
