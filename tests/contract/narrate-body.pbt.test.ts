import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { QUESTION_INTENTS } from '../../src/engine';
import type { Narration, Question } from '../../src/engine';
import { parseNarrateBody } from '../../api/_lib/request';
import { buildNarrateBody } from '../../src/ui/narration/request-body';
import {
  applyActions,
  caseDataFor,
  narrationPool,
  readyState,
  runSteps,
  stepsArb,
} from '../../src/ui/test-support/arbitraries';

const data = caseDataFor();
let pool: readonly Narration[] = [];

beforeAll(async () => {
  pool = await narrationPool(data);
});

/** Up to 200 UTF-16 code units, like the textarea's `maxLength`, with control and non-ASCII characters. */
const textArb = fc
  .string({
    minLength: 1,
    maxLength: 200,
    unit: fc.oneof(
      fc.integer({ min: 0, max: 0x1f }).map((c) => String.fromCharCode(c)),
      fc.constantFrom('"', '\\', '\u2028', '\u00e9', '\u6f22', '\u{1f47b}'),
      fc.string({ minLength: 1, maxLength: 1, unit: 'binary' }),
      fc.string({ minLength: 1, maxLength: 1, unit: 'grapheme-ascii' }),
    ),
  })
  .map((s) => {
    let out = '';
    for (const ch of s) {
      if (out.length + ch.length > 200) break;
      out += ch;
    }
    return out;
  })
  .filter((s) => s.length >= 1);

const questionArb: fc.Arbitrary<Question> = fc.oneof(
  fc.constantFrom(...QUESTION_INTENTS).map((intent): Question => ({ intent })),
  textArb.map((text): Question => ({ text })),
);

function post(body: unknown): Request {
  return new Request('http://x/api/narrate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('P16 request shape (9.12, 11.11)', () => {
  it('every body built from a reachable state is accepted by parseNarrateBody', async () => {
    await fc.assert(
      fc.asyncProperty(stepsArb(30), questionArb, async (steps, question) => {
        const trace = runSteps(steps, { data, pool });
        const state = trace.at(-1)?.after ?? readyState(data);
        const body = buildNarrateBody(state, data, question);
        const parsed = await parseNarrateBody(post(body));
        expect(parsed.ok).toBe(true);
        if (parsed.ok) expect(parsed.value).toEqual(body);
      }),
      { numRuns: 200, verbose: 1 },
    );
  }, 60_000);

  it('accepts the worst-case body: 64 pins, a 64-pin accusation and 200 control characters', async () => {
    const ids = data.ledger
      .visibleAt(900)
      .filter((e) => e.kind === 'status-change' || e.kind === 'sample')
      .map((e) => e.id)
      .sort((a, b) => b.length - a.length)
      .slice(0, 64);
    expect(ids).toHaveLength(64);
    const state = applyActions(
      readyState(data, { cursor: 900, maxVisited: 900 }),
      ...ids.map((id) => ({ type: 'pin' as const, id })),
      { type: 'hypothesisSelected', hypothesis: 'H2-bearing' },
      { type: 'accused' },
    );
    expect(state.current?.result.pins).toHaveLength(64);
    const body = buildNarrateBody(state, data, {
      text: '\u0001'.repeat(200),
    });
    const bytes = new TextEncoder().encode(JSON.stringify(body)).byteLength;
    expect(bytes).toBeLessThanOrEqual(4096);
    const parsed = await parseNarrateBody(post(body));
    expect(parsed.ok).toBe(true);
  });
});
