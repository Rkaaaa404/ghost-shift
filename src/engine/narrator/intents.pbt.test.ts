import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { QUESTION_INTENTS, classifyIntent } from './intents';

describe('P19: classifyIntent is total and deterministic', () => {
  it('maps every string to exactly one intent, the same on every call', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.string({ maxLength: 80 }),
          fc.string({ unit: 'binary', maxLength: 80 }),
          fc.string({ unit: 'grapheme', maxLength: 40 }),
          fc.constantFrom('\u0000', '\u0007\n\t', '\u{1F47B}', '\uD800', 'I'),
        ),
        (text) => {
          const a = classifyIntent(text);
          expect(QUESTION_INTENTS.filter((i) => i === a)).toHaveLength(1);
          expect(classifyIntent(text)).toBe(a);
        },
      ),
    );
  });
});
