import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const api = `http://localhost:${process.env.SERVER_PORT ?? 3001}`;

export default defineConfig({
  // GitHub Pages serves the app under /<repo>/; BASE_PATH is set by the deploy workflow.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  resolve: { alias: { '@party/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)) } },
  server: {
    host: true, // reachable from phones on the same Wi-Fi
    port: Number(process.env.CLIENT_PORT ?? 5173),
    proxy: {
      '/api': api,
      '/uploads': api,
      '/socket.io': { target: api, ws: true },
    },
  },
});
