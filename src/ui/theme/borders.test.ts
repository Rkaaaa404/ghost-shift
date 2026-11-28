import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Requirement 9.2 and D18: the border lines of app.css are at most two thirds of
 * the count recorded before the visual pass. Same pattern as the baseline count
 * (room-simplification task 1.1): a line that sets border, border-top, -right,
 * -bottom, -left, or their -width, -style or -color. `outline` is not counted.
 */

/** Border lines in app.css on 2026-11-27, before the visual pass (task 1.1). */
const BORDER_BASELINE = 45;
/** Two thirds of the baseline, rounded down: 30. */
const BORDER_LIMIT = Math.floor((BORDER_BASELINE * 2) / 3);

const BORDER_LINE =
  /^\s*border(-(top|right|bottom|left))?(-(width|style|color))?\s*:/;

function countBorderLines(css: string): number {
  return css.split('\n').filter((line) => BORDER_LINE.test(line)).length;
}

const css = readFileSync(new URL('./app.css', import.meta.url), 'utf8');

describe('border budget in app.css (9.2, D18)', () => {
  it('has at most two thirds of the baseline border lines', () => {
    expect(countBorderLines(css)).toBeLessThanOrEqual(BORDER_LIMIT);
  });

  it('counts border-side, width, style and colour lines, and not outline (self-check)', () => {
    const sample = [
      '  border: 1px solid red;',
      '  border-top: 2px dashed red;',
      '  border-bottom-width: 3px;',
      '  border-left-style: double;',
      '  border-right-color: red;',
      '  outline: 2px solid red;',
      '  border-radius: 2px;',
      '  border-collapse: collapse;',
    ].join('\n');
    expect(countBorderLines(sample)).toBe(5);
  });

  it('fails above the limit (self-check)', () => {
    const overBudget = Array.from(
      { length: BORDER_LIMIT + 1 },
      () => '  border: 1px solid red;',
    ).join('\n');
    expect(countBorderLines(overBudget)).toBeGreaterThan(BORDER_LIMIT);
  });
});
