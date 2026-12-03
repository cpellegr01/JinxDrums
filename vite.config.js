import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    /* Clear of SAM (5173/5174) and SokkerLiga (5175/5176). */
    port: 5177,
    proxy: { '/api': 'http://127.0.0.1:5178' },
  },
});
