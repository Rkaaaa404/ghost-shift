import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BLOCKED_TERMS, containsBlockedTerm } from './blocked-terms';

const termArb = fc.constantFrom(...BLOCKED_TERMS);
const filler = fc.constantFrom(
  'I read 1200 rpm at 01:56:10.',
  'The line was quiet.',
  'Speed fell.',
  '',
);

/** Rewrites a term with random case, and random separators between its words. */
function mutate(
  term: string,
  flips: readonly boolean[],
  seps: readonly string[],
): string {
  const words = term.split(' ');
  let i = 0;
  const joined = words
    .map((w, k) => (k === 0 ? w : (seps[k % seps.length] ?? ' ') + w))
    .join('');
  return [...joined]
    .map((ch) =>
      flips[i++ % Math.max(1, flips.length)] ? ch.toUpperCase() : ch,
    )
    .join('');
}

describe('P20: blocked terms survive formatting changes', () => {
  it('case, hyphen, underscore and extra whitespace never hide a term', () => {
    fc.assert(
      fc.property(
        termArb,
        fc.array(fc.boolean(), { minLength: 1, maxLength: 12 }),
        fc.array(fc.constantFrom(' ', '-', '_', '  ', ' - ', '\t', '\n'), {
          minLength: 1,
          maxLength: 4,
        }),
        filler,
        filler,
        (term, flips, seps, before, after) => {
          const text = `${before} ${mutate(term, flips, seps)}. ${after}`;
          expect(
            containsBlockedTerm(text),
            JSON.stringify({ term, text }),
          ).toBe(true);
        },
      ),
    );
  });
});
