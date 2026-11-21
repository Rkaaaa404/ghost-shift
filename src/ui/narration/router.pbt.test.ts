import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  CASE_1_ENGINE,
  QUESTION_INTENTS,
  effectiveVerdict,
  narrate,
  validateResponse,
} from '../../engine';
import type { NarrateRequest, Narration, Question } from '../../engine';
import {
  caseDataFor,
  narrationPool,
  runSteps,
  readyState,
  stepsArb,
} from '../test-support/arbitraries';
import { createFakeFetch } from '../test-support/fake-fetch';
import type { FetchScript } from '../test-support/fake-fetch';
import { visiblePins } from '../state/selectors';
import type { UiState } from '../state/state';
import { acceptLiveReply } from './accept-reply';
import { buildNarrateBody, buildNarrateRequest } from './request-body';
import { routeQuestion } from './router';

const data = caseDataFor();
let pool: readonly Narration[] = [];

beforeAll(async () => {
  pool = await narrationPool(data);
});

function finalState(steps: Parameters<typeof runSteps>[0]): UiState {
  const trace = runSteps(steps, { data, pool });
  return trace.length === 0 ? readyState(data) : trace[trace.length - 1]!.after;
}

const questionArb: fc.Arbitrary<Question> = fc.oneof(
  fc.constantFrom(...QUESTION_INTENTS).map((intent): Question => ({ intent })),
  fc
    .string({ minLength: 1, maxLength: 200, unit: 'grapheme' })
    .map((text): Question => ({ text })),
);

/** A reply body: a mutation of a real Narration, or arbitrary JSON. */
function replyArb(n: Narration): fc.Arbitrary<unknown> {
  return fc.oneof(
    {
      weight: 3,
      arbitrary: fc
        .record({
          tweak: fc.constantFrom(
            'none',
            'witness',
            'cursor',
            'source',
            'future-id',
            'kind',
            'drop-claims',
          ),
          source: fc.constantFrom('live', 'cache', 'template', 'séance'),
        })
        .map(({ tweak, source }) => {
          const base: Record<string, unknown> = { ...n };
          if (n.kind === 'testimony') base.source = source;
          switch (tweak) {
            case 'witness':
              base.witness = n.witness === 'belt' ? 'drive' : 'belt';
              break;
            case 'cursor':
              base.cursor = n.cursor + 1;
              break;
            case 'source':
              base.source = 'model';
              break;
            case 'future-id':
              base.claims = [
                { text: 'Later.', evidence_ids: ['EV-SPD-020500'] },
              ];
              break;
            case 'kind':
              base.kind = 'verdict';
              break;
            case 'drop-claims':
              delete base.claims;
              break;
          }
          return base;
        }),
    },
    { weight: 1, arbitrary: fc.jsonValue() },
    { weight: 1, arbitrary: fc.string() },
  );
}

const scriptArb = (n: Narration): fc.Arbitrary<FetchScript> =>
  fc.oneof(
    {
      // An unmodified, well-formed 200 reply, so the accept path is exercised
      // on every run instead of only when the mutation branch happens to
      // produce a valid body (about 1.4% of cases, which made the vacuity
      // guard below flaky).
      weight: 3,
      arbitrary: fc
        .constantFrom('live', 'cache', 'template')
        .map(
          (source): FetchScript => ({
            kind: 'reply',
            status: 200,
            headers: { 'Content-Type': 'application/json' },
            body: n.kind === 'testimony' ? { ...n, source } : { ...n },
          }),
        ),
    },
    {
      weight: 6,
      arbitrary: fc.record({
        kind: fc.constant('reply' as const),
        status: fc.constantFrom(200, 200, 200, 201, 204, 400, 404, 405, 500),
        headers: fc.constantFrom<Readonly<Record<string, string>>>(
          { 'Content-Type': 'application/json' },
          { 'Content-Type': 'text/html' },
          {},
        ),
        body: replyArb(n),
      }),
    },
    { weight: 1, arbitrary: fc.constant<FetchScript>({ kind: 'throw' }) },
    { weight: 1, arbitrary: fc.constant<FetchScript>({ kind: 'hang' }) },
    { weight: 1, arbitrary: fc.constant<FetchScript>({ kind: 'hang-deaf' }) },
  );

/** A request target from the pool and a fetch script whose replies are built from it. */
const caseArb = (): fc.Arbitrary<[Narration, FetchScript]> =>
  fc
    .nat(10_000)
    .map((pick) => pool[pick % pool.length] as Narration)
    .chain((n) => scriptArb(n).map((s): [Narration, FetchScript] => [n, s]));

describe('router properties', () => {
  it('P14 router fallback: an accepted reply or exactly Local_Narrate, always validated', async () => {
    let acceptedRuns = 0;
    let fallbackRuns = 0;
    await fc.assert(
      fc.asyncProperty(caseArb(), async ([n, script]) => {
        const state = readyState(data, {
          cursor: n.cursor,
          maxVisited: n.cursor,
          selectedWitness: n.witness,
        });
        const question: Question = { intent: 'observe' };
        const req = buildNarrateRequest(state, data, question);
        const body = buildNarrateBody(state, data, question);
        const f = createFakeFetch(script);
        const result = await routeQuestion(
          { req, body, offline: false, signal: new AbortController().signal },
          {
            fetch: f,
            ledger: data.ledger,
            index: data.index,
            cache: data.cache,
            probeTimeoutMs: 5,
            liveTimeoutMs: 5,
          },
        );
        const local = await narrate(req, {
          ledger: data.ledger,
          config: CASE_1_ENGINE,
          cache: data.cache,
        });
        const localBody = local.ok ? local.value : { kind: 'no-answer' };

        let accepted: Narration | null = null;
        if (script.kind === 'reply' && script.status === 200) {
          const raw =
            typeof script.body === 'string'
              ? script.body
              : JSON.stringify(script.body);
          let json: unknown;
          let parsed = true;
          try {
            json = JSON.parse(raw);
          } catch {
            parsed = false;
          }
          if (parsed) accepted = acceptLiveReply(json, req, data);
        }
        if (accepted !== null) {
          acceptedRuns += 1;
          expect(result).toEqual({ body: accepted, live: 'ok' });
        } else {
          fallbackRuns += 1;
          expect(result).toEqual({ body: localBody, live: 'failed' });
        }

        const shown = result.body;
        if (shown.kind === 'testimony') {
          const v = validateResponse(
            { claims: shown.claims, unsupported: shown.unsupported },
            {
              ledger: data.ledger,
              cursor: req.cursor,
              witness: req.witness,
              pins: new Set(req.pins),
              supportedState: effectiveVerdict(req)?.verdict === 'supported',
            },
          );
          expect(v.ok).toBe(true);
        }
      }),
      { numRuns: 100, verbose: 1 },
    );
    // Both branches were exercised, so the property is not vacuous.
    expect(acceptedRuns).toBeGreaterThan(0);
    expect(fallbackRuns).toBeGreaterThan(0);
  }, 60_000);

  it('P15 request carries no future: pins are Visible_Pins, accusation only when effective', () => {
    fc.assert(
      fc.property(
        stepsArb(30),
        questionArb,
        fc.option(fc.constantFrom(...(['belt', 'night-watch'] as const)), {
          nil: undefined,
        }),
        (steps, question, witness) => {
          const state = finalState(steps);
          const body = buildNarrateBody(state, data, question, witness);
          const req: NarrateRequest = buildNarrateRequest(
            state,
            data,
            question,
            witness,
          );
          const expected = [...visiblePins(state, data.index)];
          expect(body.pins).toEqual(expected);
          expect(req.pins).toEqual(expected);
          for (const id of body.pins) {
            expect(data.index.tOf(id)).toBeLessThanOrEqual(state.cursor);
          }
          // Sorted by (t, ID), checked independently of the selector.
          const keyed = body.pins.map(
            (id) => [data.index.tOf(id) ?? 0, id] as const,
          );
          const sorted = [...keyed].sort((a, b) =>
            a[0] !== b[0]
              ? a[0] - b[0]
              : a[1] < b[1]
                ? -1
                : a[1] > b[1]
                  ? 1
                  : 0,
          );
          expect(keyed).toEqual(sorted);
          expect(new Set(body.pins).size).toBe(body.pins.length);

          const effective =
            state.current !== null &&
            state.current.result.cursor <= state.cursor;
          expect('accusation' in body).toBe(effective);
          expect(req.verdict !== null).toBe(effective);
          if (body.accusation !== undefined) {
            expect(body.accusation.cursor).toBeLessThanOrEqual(state.cursor);
          }
          expect(body.cursor).toBe(state.cursor);
          expect(req.cursor).toBe(state.cursor);
          expect(req.witness).toBe(body.witness);
        },
      ),
      { numRuns: 200, verbose: 1 },
    );
  }, 60_000);
});
