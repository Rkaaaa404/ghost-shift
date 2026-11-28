import { Readable } from 'node:stream';
import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Opt-in, serve-only dev route for `/api/narrate`. Does nothing unless
 * `NARRATE_DEV_ROUTE=on`. The handler is loaded at request time so this file
 * has no static import of `api/`, and the environment stays in this process.
 */
function devNarrateRoute(mode: string): Plugin {
  return {
    name: 'ghost-shift-dev-narrate',
    apply: 'serve',
    configureServer(server) {
      const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
      if (env.NARRATE_DEV_ROUTE !== 'on') return;
      server.middlewares.use('/api/narrate', (req, res) => {
        void (async () => {
          const mod = await server.ssrLoadModule('/api/_lib/handler.ts');
          const handle = mod.handleNarrate as (
            r: Request,
            c: { clientId?: string; env: Record<string, string | undefined> },
          ) => Promise<Response>;
          const url = new URL(
            req.originalUrl ?? '/api/narrate',
            'http://localhost',
          );
          const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
          const request = new Request(url, {
            method: req.method,
            headers: req.headers as HeadersInit,
            body: hasBody ? (Readable.toWeb(req) as ReadableStream) : undefined,
            duplex: 'half',
          } as RequestInit);
          const response = await handle(request, {
            clientId: req.socket.remoteAddress?.slice(0, 64),
            env,
          });
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        })().catch(() => {
          res.statusCode = 500;
          res.end();
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), devNarrateRoute(mode)],
  worker: { format: 'es' },
  test: {
    // Full-app jsdom renders and the scene picking raster take 2-3 s alone and
    // can pass 5 s when the whole suite runs in parallel. This raises the
    // per-test time limit only; no assertion changes.
    testTimeout: 20_000,
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: [
            'src/**/*.test.ts',
            'scripts/**/*.test.ts',
            'api/**/*.test.ts',
            'tests/**/*.test.ts',
            'server/**/*.test.ts',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'ui',
          environment: 'jsdom',
          include: ['src/ui/**/*.test.tsx'],
          setupFiles: ['src/ui/test-support/setup.ts'],
        },
      },
    ],
  },
}));
