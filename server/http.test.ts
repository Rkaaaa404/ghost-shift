import { request as httpRequest, createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  afterEach,
  beforeAll,
  afterAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { GET, POST } from '../api/narrate';
import {
  MAX_REQUEST_BYTES,
  createRequestListener,
  readListenConfig,
  type NarrateRoutes,
} from './http';

interface Started {
  base: string;
  log: ReturnType<typeof vi.fn>;
  calls: { route: string; forwardedFor: string | null }[];
}

const servers: Server[] = [];

/** Starts a loopback listener on port 0 around fake routes that record calls. */
async function start(override: Partial<NarrateRoutes> = {}): Promise<Started> {
  const calls: Started['calls'] = [];
  const reply = (route: string) => async (request: Request) => {
    calls.push({
      route,
      forwardedFor: request.headers.get('x-forwarded-for'),
    });
    return new Response(JSON.stringify({ route }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const routes: NarrateRoutes = {
    POST: override.POST ?? reply('POST'),
    GET: override.GET ?? reply('GET'),
  };
  const log = vi.fn();
  const server = createServer(createRequestListener(routes, log));
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { base: `http://127.0.0.1:${port}`, log, calls };
}

afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

/** Sends a body with Transfer-Encoding: chunked (no Content-Length). */
function postChunked(
  base: string,
  chunks: Buffer[],
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const url = new URL('/api/narrate', base);
    const req = httpRequest(
      url,
      { method: 'POST', headers: { 'Transfer-Encoding': 'chunked' } },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (part: string) => (body += part));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
      },
    );
    // The server may close the socket after its 413, so a write error is expected.
    req.on('error', reject);
    for (const chunk of chunks) req.write(chunk);
    req.end();
  });
}

describe('routing (Requirement 1.2)', () => {
  it('sends GET /api/narrate to the GET route and ignores the query string', async () => {
    const s = await start();
    const res = await fetch(`${s.base}/api/narrate?probe=1`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ route: 'GET' });
    expect(s.calls).toEqual([{ route: 'GET', forwardedFor: null }]);
  });

  it.each(['POST', 'PUT', 'DELETE'])(
    'sends %s /api/narrate to the POST route',
    async (method) => {
      const s = await start();
      const res = await fetch(`${s.base}/api/narrate`, { method, body: '{}' });
      expect(res.status).toBe(200);
      expect(s.calls.map((c) => c.route)).toEqual(['POST']);
    },
  );

  it('answers any other path with a JSON 404 and calls no route', async () => {
    const s = await start();
    const res = await fetch(`${s.base}/other`);
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.json()).toEqual({ error: 'Not found' });
    expect(s.calls).toHaveLength(0);
  });
});

describe('body size (Requirement 1.4)', () => {
  it('answers 413 for a declared length over the limit, without calling the route', async () => {
    const s = await start();
    const res = await fetch(`${s.base}/api/narrate`, {
      method: 'POST',
      body: 'x'.repeat(8193),
    });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'Payload too large' });
    expect(s.calls).toHaveLength(0);
  });

  it('answers 413 for a streamed body over the limit, without calling the route', async () => {
    const s = await start();
    const result = await postChunked(s.base, [
      Buffer.alloc(4096, 0x61),
      Buffer.alloc(4097, 0x61),
    ]);
    expect(result.status).toBe(413);
    expect(result.body).toContain('Payload too large');
    expect(s.calls).toHaveLength(0);
  });

  it('passes a body at the limit to the route', async () => {
    const s = await start();
    const res = await fetch(`${s.base}/api/narrate`, {
      method: 'POST',
      body: 'x'.repeat(MAX_REQUEST_BYTES),
    });
    expect(res.status).toBe(200);
    expect(s.calls.map((c) => c.route)).toEqual(['POST']);
  });
});

describe('errors (Requirement 1.6, 1.7)', () => {
  it('answers 500 with no detail and logs one fixed line when the route throws', async () => {
    const s = await start({
      POST: async () => {
        throw new Error('boom: secret-detail');
      },
    });
    const res = await fetch(`${s.base}/api/narrate`, {
      method: 'POST',
      body: '{}',
    });
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'Server error' });
    expect(text).not.toContain('boom');
    expect(text).not.toContain('secret-detail');
    expect(s.log.mock.calls).toEqual([['{"evt":"server-error"}']]);
  });
});

describe('headers (Requirement 1.1)', () => {
  it('passes X-Forwarded-For to the route unchanged', async () => {
    const s = await start();
    await fetch(`${s.base}/api/narrate`, {
      method: 'POST',
      body: '{}',
      headers: { 'X-Forwarded-For': '203.0.113.7, 10.0.0.1' },
    });
    expect(s.calls[0]?.forwardedFor).toBe('203.0.113.7, 10.0.0.1');
  });
});

describe('readListenConfig (Requirement 1.3)', () => {
  it('uses loopback 127.0.0.1 and port 8787 by default', () => {
    expect(readListenConfig({})).toEqual({
      ok: true,
      host: '127.0.0.1',
      port: 8787,
    });
  });

  it('accepts ::1 and an explicit port', () => {
    expect(readListenConfig({ HOST: '::1', PORT: '9000' })).toEqual({
      ok: true,
      host: '::1',
      port: 9000,
    });
  });

  it.each(['0.0.0.0', 'localhost', '192.168.1.5', ''])(
    'refuses HOST %j',
    (host) => {
      const config = readListenConfig({ HOST: host });
      expect(config.ok).toBe(false);
    },
  );

  it.each(['0', '65536', 'abc', '80.5', '-1'])('refuses PORT %j', (port) => {
    const config = readListenConfig({ PORT: port });
    expect(config.ok).toBe(false);
    if (!config.ok) expect(config.message).not.toContain(port);
  });

  it('never echoes a refused HOST', () => {
    const config = readListenConfig({ HOST: '0.0.0.0' });
    expect(config.ok).toBe(false);
    if (!config.ok) expect(config.message).not.toContain('0.0.0.0');
  });
});

describe('real route (Requirement 12.1, F15)', () => {
  const saved: Record<string, string | undefined> = {};
  const keys = ['NARRATE_LIVE', 'GEMINI_API_KEY'];

  beforeAll(() => {
    for (const key of keys) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterAll(() => {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  it('answers a valid POST with a cached or template narration, and GET with 405', async () => {
    const s = await start({ POST, GET });
    const body = JSON.stringify({
      caseId: 'case-1',
      witness: 'belt',
      cursor: 400,
      pins: [],
      question: { text: 'What did you feel?' },
    });
    const post = await fetch(`${s.base}/api/narrate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    expect(post.status).toBe(200);
    const json = (await post.json()) as { source?: string };
    expect(['cache', 'template']).toContain(json.source);

    const probe = await fetch(`${s.base}/api/narrate`);
    expect(probe.status).toBe(405);
    expect(probe.headers.get('content-type')).toContain('application/json');
  });
});
