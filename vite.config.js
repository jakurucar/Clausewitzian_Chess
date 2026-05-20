import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  define: {
    // Explicitly bind VITE_TEST_MODE to Vite mode so no .env file can leak it
    // into a production build. build:e2e uses --mode test → true; all other
    // builds (including dev:client) → false. This means E2E tests MUST use the
    // build:e2e output — running playwright against dev:client will not work.
    'import.meta.env.VITE_TEST_MODE': JSON.stringify(mode === 'test'),
  },
  server: {
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3000',
        ws: true,
        changeOrigin: true,
      },
    },
  },
}));
