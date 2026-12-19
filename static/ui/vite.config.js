import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));

// `npm run preview:local` swaps the Forge bridge for an in-memory Jira. Builds never do.
export default defineConfig(({ mode }) => ({
  root: at('.'),
  base: './',
  plugins: [react()],
  resolve: mode === 'memory' ? { alias: { '@forge/bridge': at('../../dev/bridge.js') } } : {},
  server: { port: 5199, fs: { allow: [at('../..')] } },
  build: { outDir: at('../dist'), emptyOutDir: true },
}));
