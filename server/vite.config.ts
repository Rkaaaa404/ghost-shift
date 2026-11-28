import { defineConfig } from 'vite';

// Server_Bundle: one ESM file with every package inlined, run by Node on the VM.
// Build with `npx vite build -c server/vite.config.ts`. The client build is not affected.
export default defineConfig({
  ssr: { noExternal: true },
  publicDir: false,
  build: {
    ssr: 'server/index.ts',
    outDir: 'dist-server',
    emptyOutDir: true,
    target: 'node26',
    rollupOptions: {
      output: {
        format: 'es',
        entryFileNames: 'server.mjs',
        codeSplitting: false,
      },
    },
  },
});
