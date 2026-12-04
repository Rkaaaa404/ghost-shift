import { describe, expect, it } from 'vitest';
import { getLedger } from './ledger-memo';
import { MAX_BODY_BYTES, parseNarrateBody } from './request';

const VALID = {
  caseId: 'case-1',
  witness: 'belt',
  cursor: 375,
  pins: ['EV-SPD-015610', 'EV-STS-015620-B1'],
  question: { text: 'What did you see?' },
};

function post(
  body: unknown,
  headers: Record<string, string> = { 'content-type': 'application/json' },
  method = 'POST',
): Request {
  const init: RequestInit = { method, headers };
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  return new Request('http://localhost/api/narrate', init);
}

async function reject(req: Request) {
  const r = await parseNarrateBody(req);
  expect(r.ok).toBe(false);
  return r.ok ? null : r.error;
}

describe('parseNarrateBody', () => {
  it('accepts a valid body without accusation', async () => {
    const r = await parseNarrateBody(post(VALID));
    expect(r).toEqual({ ok: true, value: VALID });
  });

  it('accepts a valid body with an accusation whose cursor exceeds the request cursor', async () => {
    const body = {
      ...VALID,
      question: { intent: 'cause' },
      accusation: { hypothesis: 'H3-jam', pins: ['EV-SPD-015611'], cursor: 380 },
    };
    const r = await parseNarrateBody(post(body));
    expect(r).toEqual({ ok: true, value: body });
  });

  it('rejects non-POST with 405', async () => {
    for (const method of ['GET', 'PUT', 'DELETE']) {
      expect(await reject(post(VALID, undefined, method))).toEqual({
        status: 405,
        message: 'Method not allowed',
      });
    }
  });

  it('rejects a non-JSON content type with 400', async () => {
    expect(
      await reject(post(VALID, { 'content-type': 'text/plain' })),
    ).toEqual({ status: 400, message: 'Bad request' });
    expect((await reject(post(VALID, {})))?.status).toBe(400);
  });

  it('rejects an oversize body with 413 by header and by stream', async () => {
    const big = JSON.stringify({ ...VALID, question: { text: 'x'.repeat(5000) } });
    const withHeader = post(big, {
      'content-type': 'application/json',
      'content-length': String(big.length),
    });
    expect((await reject(withHeader))?.status).toBe(413);

    // Streamed body with no Content-Length header.
    const bytes = new TextEncoder().encode(big);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, 3000));
        controller.enqueue(bytes.slice(3000));
        controller.close();
      },
    });
    const streamed = new Request('http://localhost/api/narrate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: stream,
      duplex: 'half',
    } as RequestInit);
    expect(streamed.headers.get('content-length')).toBeNull();
    expect(await reject(streamed)).toEqual({
      status: 413,
      message: 'Payload too large',
    });
  });

  it('does not answer 413 for a body of exactly 4096 bytes', async () => {
    const base = JSON.stringify({ ...VALID, question: { text: '' } });
    const pad = MAX_BODY_BYTES - base.length;
    const text = JSON.stringify({ ...VALID, question: { text: 'x'.repeat(pad) } });
    expect(text.length).toBe(MAX_BODY_BYTES);
    // The field limit (400 characters) applies, not the size limit.
    expect((await reject(post(text)))?.status).toBe(400);
  });

  it('rejects invalid JSON with 400', async () => {
    expect((await reject(post('{not json')))?.status).toBe(400);
    expect((await reject(post('')))?.status).toBe(400);
    expect((await reject(post('[]')))?.status).toBe(400);
    expect((await reject(post('null')))?.status).toBe(400);
  });

  const bad: [string, unknown][] = [
    ['missing key', { ...VALID, pins: undefined }],
    ['extra key', { ...VALID, extra: 1 }],
    ['unregistered caseId', { ...VALID, caseId: 'case-2' }],
    ['upper-case caseId', { ...VALID, caseId: 'Case-1' }],
    ['empty caseId', { ...VALID, caseId: '' }],
    ['numeric caseId', { ...VALID, caseId: 1 }],
    ['null caseId', { ...VALID, caseId: null }],
    ['unknown witness', { ...VALID, witness: 'ghost' }],
    ['non-string witness', { ...VALID, witness: 3 }],
    ['fractional cursor', { ...VALID, cursor: 1.5 }],
    ['negative cursor', { ...VALID, cursor: -1 }],
    ['cursor over 900', { ...VALID, cursor: 901 }],
    ['string cursor', { ...VALID, cursor: '10' }],
    ['pins not an array', { ...VALID, pins: 'EV-SPD-015610' }],
    ['too many pins', { ...VALID, pins: Array.from({ length: 65 }, () => 'EV-A') }],
    ['malformed pin', { ...VALID, pins: ['nope'] }],
    ['pin with lowercase', { ...VALID, pins: ['EV-spd-1'] }],
    ['pin too long', { ...VALID, pins: ['EV-' + 'A'.repeat(25)] }],
    ['non-string pin', { ...VALID, pins: [5] }],
    ['unknown intent', { ...VALID, question: { intent: 'gossip' } }],
    ['question with both keys', { ...VALID, question: { intent: 'cause', text: 'x' } }],
    ['question empty object', { ...VALID, question: {} }],
    ['question text too long', { ...VALID, question: { text: 'x'.repeat(401) } }],
    ['question text not a string', { ...VALID, question: { text: 4 } }],
    ['question not an object', { ...VALID, question: 'why' }],
    ['accusation not an object', { ...VALID, accusation: 'H3-jam' }],
    ['accusation missing pins', { ...VALID, accusation: { hypothesis: 'H3-jam', cursor: 5 } }],
    ['accusation extra key', { ...VALID, accusation: { hypothesis: 'H3-jam', pins: [], cursor: 5, x: 1 } }],
    ['accusation bad cursor', { ...VALID, accusation: { hypothesis: 'H3-jam', pins: [], cursor: 901 } }],
    ['accusation bad pins', { ...VALID, accusation: { hypothesis: 'H3-jam', pins: ['x'], cursor: 5 } }],
    ['accusation hypothesis too long', { ...VALID, accusation: { hypothesis: 'H'.repeat(41), pins: [], cursor: 5 } }],
    ['accusation hypothesis not a string', { ...VALID, accusation: { hypothesis: 3, pins: [], cursor: 5 } }],
  ];
  it.each(bad)('rejects %s with a generic 400', async (_name, body) => {
    expect(await reject(post(body))).toEqual({
      status: 400,
      message: 'Bad request',
    });
  });
});

describe('getLedger', () => {
  it('returns the same object on repeated calls', () => {
    const a = getLedger('case-1');
    const b = getLedger('case-1');
    expect(b).toBe(a);
    expect(a.byId('EV-SPD-015610')).toBeDefined();
  });
});
