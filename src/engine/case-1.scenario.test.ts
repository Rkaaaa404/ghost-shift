import { describe, expect, it, vi } from 'vitest';
import cacheJson from '../data/cases/case-1/testimony-cache.json';
import { CASE_1_ENGINE } from './case-1';
import { check, reveal } from './checker/check';
import { parseTestimonyCache } from './narrator/cache';
import { narrate } from './narrator/narrate';
import { validateResponse } from './narrator/validator';
import { defaultLedger } from './test-support/ledgers';
import { WITNESSES } from './witnesses';

vi.setConfig({ testTimeout: 300_000 });

const ledger = defaultLedger();
const parsed = parseTestimonyCache(cacheJson);
if (!parsed.ok) throw new Error('committed testimony cache does not parse');
const cache = parsed.value;

const H3_PINS = ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'];

function verdictAt(hypothesis: string, pins: string[], cursor: number) {
  const r = check(ledger, { hypothesis, pins, cursor });
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
}

describe('Case 1 scenario replay with the model off', () => {
  it('checker oracles on the default seed', () => {
    expect(verdictAt('H1-motor-thermal', [], 370).verdict).toBe('insufficient');
    const h1 = verdictAt('H1-motor-thermal', [], 371);
    expect(h1.verdict).toBe('contradicted');
    expect(h1.contradictingIds).toEqual(['EV-SPD-015611']);
    expect(verdictAt('H2-bearing', [], 0).verdict).toBe('contradicted');
    const h3 = verdictAt('H3-jam', H3_PINS, 420);
    expect(h3.verdict).toBe('supported');
    expect(h3.missingEvidence).toEqual([]);
    expect(
      verdictAt('H3-jam', ['EV-SPD-015611', 'EV-STS-015620-B1'], 420).verdict,
    ).toBe('insufficient');
  });

  it('Reveal at 900 lists all six steps', () => {
    const r = reveal(ledger, verdictAt('H1-motor-thermal', [], 900), 900);
    if (!r.ok) throw new Error(JSON.stringify(r.error));
    expect(r.value.steps.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('every witness at every bucket start is silent or valid testimony', async () => {
    let testimonies = 0;
    for (const witness of WITNESSES) {
      for (const cursor of CASE_1_ENGINE.bucketStarts) {
        const out = await narrate(
          {
            caseId: 'case-1',
            witness,
            cursor,
            pins: [],
            question: { intent: 'timeline' },
            verdict: null,
          },
          { ledger, config: CASE_1_ENGINE, cache },
        );
        if (!out.ok) throw new Error(out.error.message);
        const n = out.value;
        if (n.kind === 'silent') {
          expect(witness).toBe('night-watch');
          expect(cursor).toBeLessThan(340);
          continue;
        }
        testimonies += 1;
        const v = validateResponse(
          { claims: n.claims, unsupported: n.unsupported },
          {
            ledger,
            cursor,
            witness,
            pins: new Set(),
            supportedState: false,
          },
        );
        expect(v.ok, `${witness}@${cursor}`).toBe(true);
      }
    }
    expect(testimonies).toBeGreaterThan(0);
  });
});
