import type { IncomingMessage, ServerResponse } from 'node:http';

/** Largest request body the Narrate_Server reads (Requirement 1.4). */
export const MAX_REQUEST_BYTES = 8192;

const NARRATE_PATH = '/api/narrate';
const SERVER_ERROR_LINE = '{"evt":"server-error"}';

/** The two route functions exported by `api/narrate.ts`. */
export interface NarrateRoutes {
  POST(request: Request): Promise<Response>;
  GET(request: Request): Promise<Response>;
}

export type ListenConfig =
  | { ok: true; host: '127.0.0.1' | '::1'; port: number }
  | { ok: false; message: string };

/** Headers that describe the Node connection, not the request body. */
const HOP_BY_HOP = new Set(['connection', 'keep-alive', 'transfer-encoding']);

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extra: Record<string, string> = {},
): void {
  res.writeHead(status, { 'Content-Type': 'application/json', ...extra });
  res.end(JSON.stringify(body));
}

/**
 * Reads the body up to MAX_REQUEST_BYTES. Resolves `null` as soon as the limit
 * is passed, so the caller can answer 413 without buffering the rest.
 */
function collectBody(req: IncomingMessage): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_REQUEST_BYTES) {
        settled = true;
        resolve(null);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
  });
}

function toWebHeaders(req: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined || HOP_BY_HOP.has(name)) continue;
    headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  return headers;
}

async function handle(
  routes: NarrateRoutes,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const method = req.method ?? 'GET';
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
  if (pathname !== NARRATE_PATH) {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }

  const declared = Number(req.headers['content-length'] ?? 0);
  if (method !== 'GET' && declared > MAX_REQUEST_BYTES) {
    sendJson(res, 413, { error: 'Payload too large' }, { Connection: 'close' });
    res.once('finish', () => req.socket.destroy());
    return;
  }

  let body: Buffer | undefined;
  if (method !== 'GET') {
    const collected = await collectBody(req);
    if (collected === null) {
      sendJson(
        res,
        413,
        { error: 'Payload too large' },
        { Connection: 'close' },
      );
      res.once('finish', () => req.socket.destroy());
      return;
    }
    body = collected;
  }

  const request = new Request(`http://localhost${NARRATE_PATH}`, {
    method,
    headers: toWebHeaders(req),
    body: body === undefined || body.length === 0 ? undefined : body,
  });
  const route = method === 'GET' ? routes.GET : routes.POST;
  const response = await route(request);

  res.statusCode = response.status;
  response.headers.forEach((value, name) => res.setHeader(name, value));
  res.end(Buffer.from(await response.arrayBuffer()));
}

/**
 * Node request listener around the `api/narrate.ts` exports. It never throws,
 * and it logs only a fixed server-error line, never the request or the error.
 */
export function createRequestListener(
  routes: NarrateRoutes,
  log: (line: string) => void = console.log,
): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    handle(routes, req, res).catch(() => {
      log(SERVER_ERROR_LINE);
      if (res.headersSent) {
        res.end();
      } else {
        sendJson(res, 500, { error: 'Server error' });
      }
    });
  };
}

const LOOPBACK_HOSTS = ['127.0.0.1', '::1'] as const;

/**
 * Reads HOST and PORT. The messages name the variable and never echo its value.
 */
export function readListenConfig(
  env: Readonly<Record<string, string | undefined>>,
): ListenConfig {
  const host = env.HOST ?? '127.0.0.1';
  const loopback = LOOPBACK_HOSTS.find((allowed) => allowed === host);
  if (loopback === undefined) {
    return { ok: false, message: 'HOST must be 127.0.0.1 or ::1' };
  }
  const rawPort = env.PORT ?? '8787';
  const port = /^\d+$/.test(rawPort) ? Number(rawPort) : NaN;
  if (!(port >= 1 && port <= 65535)) {
    return { ok: false, message: 'PORT must be an integer from 1 to 65535' };
  }
  return { ok: true, host: loopback, port };
}
