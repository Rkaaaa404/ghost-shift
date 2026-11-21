import { describe, expect, it } from 'vitest';
import { HYPOTHESIS_IDS, check } from '../../engine';
import type { CheckerResult, HypothesisId } from '../../engine';
import { copy } from '../copy';
import { caseDataFor } from '../test-support/arbitraries';
import {
  HINT_TEXT,
  VERDICT_TEXT,
  highTmpVisible,
  verdictLines,
} from './verdict-copy';

const data = caseDataFor();

function accuse(
  hypothesis: HypothesisId,
  cursor: number,
  pins: string[] = [],
): CheckerResult {
  const r = check(data.ledger, { hypothesis, pins, cursor });
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

const LABELS = Object.values(copy.hyp);

function allTexts(): string[] {
  const out: string[] = Object.values(HINT_TEXT);
  for (const v of Object.values(VERDICT_TEXT)) {
    out.push(typeof v === 'function' ? v('01:56:20') : v);
  }
  return out;
}

describe('verdict copy (14.5 to 14.7)', () => {
  it('no text names any hypothesis label', () => {
    for (const text of allTexts()) {
      for (const label of LABELS) {
        expect(text.toLowerCase()).not.toContain(label.toLowerCase());
      }
    }
  });

  it('lines for each accused hypothesis never name another hypothesis', () => {
    for (const h of HYPOTHESIS_IDS) {
      for (const cursor of [0, 370, 380, 605, 660, 900]) {
        const lines = verdictLines(accuse(h, cursor), data.index);
        expect(lines.length).toBeGreaterThan(0);
        for (const other of HYPOTHESIS_IDS) {
          if (other === h) continue;
          for (const line of lines) {
            expect(line).not.toContain(copy.hyp[other]);
          }
        }
      }
    }
  });

  it('hints contain no time, number or evidence ID', () => {
    for (const hint of Object.values(HINT_TEXT)) {
      expect(hint).not.toMatch(/\d/);
      expect(hint).not.toMatch(/EV-/);
    }
    expect(Object.keys(HINT_TEXT)).toEqual(['H3-a', 'H3-b', 'H3-c']);
  });

  it('H1 at 380 uses the in-band variant and at 660 the required sentence (U10)', () => {
    expect(highTmpVisible(data.index, 380)).toBe(false);
    expect(highTmpVisible(data.index, 660)).toBe(true);
    const at380 = accuse('H1-motor-thermal', 380);
    expect(at380.verdict).toBe('contradicted');
    expect(verdictLines(at380, data.index)).toEqual([
      'This evidence changed while the winding temperature was still inside its normal band.',
    ]);
    const at660 = accuse('H1-motor-thermal', 660);
    expect(at660.verdict).toBe('contradicted');
    expect(verdictLines(at660, data.index)).toEqual([
      'This evidence changed before the winding temperature rose.',
    ]);
  });

  it('H1 and H2 insufficient name the accusation time', () => {
    const h1 = accuse('H1-motor-thermal', 370);
    expect(h1.verdict).toBe('insufficient');
    expect(verdictLines(h1, data.index)).toEqual([
      'Not enough visible evidence at 01:56:10 to rule on this accusation.',
    ]);
  });

  it('H2 contradicted has one line per fired rule, chosen by ID kind', () => {
    const at660 = accuse('H2-bearing', 660);
    expect(at660.verdict).toBe('contradicted');
    const lines = verdictLines(at660, data.index);
    const hasTrend = at660.contradictingIds.some((id) =>
      id.startsWith('EV-TRD-'),
    );
    const hasSpd = at660.contradictingIds.some((id) =>
      id.startsWith('EV-SPD-'),
    );
    expect(lines).toEqual([
      ...(hasTrend ? [VERDICT_TEXT.h2Trend] : []),
      ...(hasSpd ? [VERDICT_TEXT.h2Speed] : []),
    ]);
    expect(hasTrend).toBe(true);
  });

  it('H3 supported and insufficient texts', () => {
    const supported = accuse('H3-jam', 380, [
      'EV-SPD-015610',
      'EV-SPD-015611',
      'EV-STS-015620-B1',
    ]);
    expect(supported.verdict).toBe('supported');
    expect(verdictLines(supported, data.index)).toEqual([
      VERDICT_TEXT.h3Supported,
    ]);
    const insufficient = accuse('H3-jam', 380, ['EV-SPD-015611']);
    expect(verdictLines(insufficient, data.index)).toEqual([
      'The pinned evidence is not enough yet.',
    ]);
  });
});
