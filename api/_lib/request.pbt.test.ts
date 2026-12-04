import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { getEngineCase, registeredCaseIds } from '../../src/engine';
import { QUESTION_INTENTS } from '../../src/engine/narrator/intents';
import { WITNESSES } from '../../src/engine/witnesses';
import { parseNarrateBody } from './request';

/** P9 request validation follows the case registry. */

function post(body: unknown): Request {
  return new Request('http://localhost/api/narrate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const pinArb = fc
  .stringMatching(/^[A-Z0-9-]{1,24}$/)
  .map((s) => `EV-${s}`.slice(0, 27));

const questionArb = fc.oneof(
  fc.constantFrom(...QUESTION_INTENTS).map((intent) => ({ intent })),
  fc.string({ maxLength: 100 }).map((text) => ({ text })),
);

const fieldsArb = fc.record({
  witness: fc.constantFrom(...WITNESSES),
  cursor: fc.integer({ min: 0, max: 900 }),
  pins: fc.array(pinArb, { maxLength: 8 }),
  question: questionArb,
});

const rejected = { ok: false, error: { status: 400, message: 'Bad request' } };

describe('P9 request caseId and window', () => {
  it.each([
    ['case-2'],
    ['case-3'],
    ['Case-1'],
    [''],
    [1],
    [null],
    [{ id: 'case-1' }],
    [['case-1']],
  ])(
    'rejects caseId %j with 400 for otherwise valid fields',
    async (caseId) => {
      const base = {
        witness: 'belt',
        cursor: 375,
        pins: [],
        question: { intent: 'observe' },
      };
      expect(await parseNarrateBody(post({ ...base, caseId }))).toEqual(
        rejected,
      );
    },
  );

  it('rejects every caseId that is not registered', async () => {
    const known = registeredCaseIds() as readonly unknown[];
    const seen = { registered: 0, other: 0 };
    const idArb = fc.oneof(
      { weight: 1, arbitrary: fc.constantFrom(...registeredCaseIds()) },
      { weight: 3, arbitrary: fc.string() },
      {
        weight: 1,
        arbitrary: fc.oneof(fc.integer(), fc.boolean(), fc.constant(null)),
      },
    );
    await fc.assert(
      fc.asyncProperty(idArb, fieldsArb, async (caseId, fields) => {
        const result = await parseNarrateBody(post({ caseId, ...fields }));
        const registered = known.includes(caseId);
        seen[registered ? 'registered' : 'other'] += 1;
        expect(result.ok).toBe(registered);
        if (!registered) expect(result).toEqual(rejected);
      }),
      { numRuns: 200 },
    );
    expect(seen.registered).toBeGreaterThan(0);
    expect(seen.other).toBeGreaterThan(0);
  });

  describe.each(registeredCaseIds())('registered case %s', (caseId) => {
    const { windowEndT } = getEngineCase(caseId).config;

    it('accepts arbitrary valid fields and keeps the case id', async () => {
      await fc.assert(
        fc.asyncProperty(fieldsArb, async (fields) => {
          const body = { caseId, ...fields };
          expect(await parseNarrateBody(post(body))).toEqual({
            ok: true,
            value: body,
          });
        }),
        { numRuns: 100 },
      );
    });

    it('rejects a cursor or an accusation cursor past the window', async () => {
      const base = {
        caseId,
        witness: 'belt',
        cursor: windowEndT,
        pins: [],
        question: { intent: 'observe' },
      };
      expect((await parseNarrateBody(post(base))).ok).toBe(true);
      expect(
        await parseNarrateBody(post({ ...base, cursor: windowEndT + 1 })),
      ).toEqual(rejected);
      const accusation = { hypothesis: 'H3-jam', pins: [], cursor: windowEndT };
      expect((await parseNarrateBody(post({ ...base, accusation }))).ok).toBe(
        true,
      );
      expect(
        await parseNarrateBody(
          post({
            ...base,
            accusation: { ...accusation, cursor: windowEndT + 1 },
          }),
        ),
      ).toEqual(rejected);
    });
  });
});
