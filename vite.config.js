import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    /* Clear of SAM (5173/5174), SokkerLiga (5175/5176) and the front door (5177/5178). */
    port: 5179,
    proxy: { '/api': 'http://127.0.0.1:5180' },
  },
});
