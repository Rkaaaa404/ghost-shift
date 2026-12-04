import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { defaultLedger } from '../test-support/ledgers';
import { check, reveal } from './check';
import { HYPOTHESIS_IDS } from './types';

vi.setConfig({ testTimeout: 300_000 });

/**
 * P4 characterization: the digest of every `check` and `reveal` result over a
 * fixed grid, pinned before the checker became table-driven (task 3.3 of
 * case-modules). A refactor of the rules must leave it unchanged.
 */

const ORACLE = ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'];
const PIN_SETS: readonly (readonly string[])[] = [
  [],
  ORACLE,
  [...ORACLE, 'EV-ALM-1'],
  [...ORACLE, 'EV-NOTE-2'],
  ['EV-SPD-015611'],
  ['EV-TMP-020005'],
];
const CURSORS = [0, 339, 340, 370, 371, 380, 381, 605, 660, 900];

const PINNED_DIGEST =
  '9ed76dd6eb589c13ab9b571e9cd85292263abb65148f325646b71566915a5379';

function grid(): { results: unknown[]; verdicts: Set<string> } {
  const ledger = defaultLedger();
  const results: unknown[] = [];
  const verdicts = new Set<string>();
  for (const hypothesis of HYPOTHESIS_IDS) {
    for (const pins of PIN_SETS) {
      for (const cursor of CURSORS) {
        const checked = check(ledger, { hypothesis, pins: [...pins], cursor });
        results.push({ hypothesis, pins, cursor, checked });
        if (!checked.ok) {
          verdicts.add(checked.error.code);
          continue;
        }
        verdicts.add(checked.value.verdict);
        for (const at of [cursor, 660]) {
          results.push({
            revealAt: at,
            revealed: reveal(ledger, checked.value, at),
          });
        }
      }
    }
  }
  return { results, verdicts };
}

describe('P4 checker characterization (Case 1)', () => {
  it('covers every verdict and the BAD_PINS error', () => {
    const { verdicts } = grid();
    expect([...verdicts].sort()).toEqual([
      'BAD_PINS',
      'contradicted',
      'insufficient',
      'supported',
    ]);
  });

  it('keeps the pinned SHA-256 digest of all results', () => {
    const digest = createHash('sha256')
      .update(JSON.stringify(grid().results))
      .digest('hex');
    expect(digest).toBe(PINNED_DIGEST);
  });
});
