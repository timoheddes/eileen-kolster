import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Build-time only: bundles src/entry-prerender.tsx for Node so
// scripts/prerender-meta.mjs can render each page's content to static HTML.
// Asset file names match the client build, which hashes the same content.
export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: {
    ssr: 'src/entry-prerender.tsx',
    outDir: 'node_modules/.prerender',
    emptyOutDir: true,
    copyPublicDir: false,
  },
  ssr: {
    // Bundle everything except React itself, so CSS and media imports in
    // dependencies resolve the same way as in the browser build.
    noExternal: true,
    external: ['react', 'react-dom'],
  },
});
