import { describe, expect, it } from 'vitest';
import { promptFor } from './walk-copy';

/** The copy rules of `copy-length.test.ts`, applied to the scene's Static_Text (requirement 8.5). */
const SAFETY_WORDS = /\b(safe|danger|hazard|lockout|caution)\b/i;

function sentences(text: string): string[] {
  return text.split(/[.!?]/).map((s) => s.trim()).filter((s) => s.length > 0);
}

describe('walk copy', () => {
  it('names the witness in the prompt', () => {
    expect(promptFor('The Belt')).toBe('[E] Question The Belt');
    expect(promptFor('Day Shift')).toBe('[E] Question Day Shift');
  });

  it('obeys the copy rules for every name the Model can give', () => {
    const names = ['The Drive', 'The Stator', 'The Belt', 'The Logbook', 'The Bearing', 'The Day Shift', 'The Night Watch'];
    for (const name of names) {
      const text = promptFor(name);
      for (const s of sentences(text)) {
        expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(20);
      }
      expect(text, name).not.toMatch(/EV-/);
      expect(text, name).not.toMatch(/\b\d{1,2}:\d{2}\b/);
      expect(text, name).not.toMatch(SAFETY_WORDS);
    }
  });
});
