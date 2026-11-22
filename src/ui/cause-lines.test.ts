import { describe, expect, it } from 'vitest';
import { HYPOTHESIS_IDS } from '../engine';
import { copy } from './copy';

/** Cause_Lines (13.7 to 13.11, A6): fixed text that cannot leak the Cursor or rank the causes. */

const SAFETY = /safe|danger|hazard|lockout|caution/i;
const RANKING = /\b(likely|probably|most|best|real|true)\b/i;
const words = (s: string): number => s.trim().split(/\s+/).length;
const lines = Object.entries(copy.causeLine);

describe('Cause_Lines', () => {
  it('has exactly one line per hypothesis label', () => {
    expect(Object.keys(copy.causeLine).sort()).toEqual(
      Object.keys(copy.hyp).sort(),
    );
    expect(Object.keys(copy.causeLine).sort()).toEqual(
      [...HYPOTHESIS_IDS].sort(),
    );
  });

  it.each(lines)('%s: at most 25 words, no ID, time or digit', (_h, line) => {
    expect(words(line)).toBeLessThanOrEqual(25);
    expect(line).not.toMatch(/EV-[A-Z]+-/);
    expect(line).not.toMatch(/\d{1,2}:\d{2}/);
    expect(line).not.toMatch(/\d/);
  });

  it.each(lines)(
    '%s: no hypothesis label, ranking word or safety wording',
    (_h, line) => {
      for (const label of Object.values(copy.hyp)) {
        expect(line.toLowerCase()).not.toContain(label.toLowerCase());
      }
      expect(line).not.toMatch(RANKING);
      expect(line).not.toMatch(SAFETY);
    },
  );

  it('keeps the lines balanced: the longest has at most 1.5 times the words of the shortest', () => {
    const counts = lines.map(([, line]) => words(line));
    expect(Math.max(...counts)).toBeLessThanOrEqual(1.5 * Math.min(...counts));
  });

  it('can fail: the checks catch a ranked, timed line', () => {
    const bad = 'The most likely cause shows at 01:56:20 in EV-SPD-015611.';
    expect(RANKING.test(bad)).toBe(true);
    expect(/\d{1,2}:\d{2}/.test(bad)).toBe(true);
    expect(/EV-[A-Z]+-/.test(bad)).toBe(true);
  });

  it('the legend asks what stopped the line', () => {
    expect(copy.accuse.legend).toBe('What stopped Line 3?');
  });
});
