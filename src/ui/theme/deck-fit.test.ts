import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Requirement 5.6 and 10.2: the Replay_Deck is at most 120 px high at 1280×720
 * and 1024×768, and every control keeps a hit area of at least 24 px. jsdom has
 * no layout, so this reads the rules that set the height. Task 12.3 measures it
 * in a real browser.
 *
 * The first row holds the Big_Clock and its window label side by side (one line
 * high, not two), and the spacing is tight. Measured on 2026-11-28 the deck was
 * 134.6 px; these rules take off about 24 px.
 */

const css = readFileSync(new URL('./app.css', import.meta.url), 'utf8');
const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the first rule whose selector is exactly `selector`. */
function declarations(selector: string): string {
  const match = new RegExp(
    `(^|[\\s}])${selector.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`,
  ).exec(noComments);
  return match ? (match[2] ?? '') : '';
}

describe('Replay_Deck height rules (5.6, 10.2)', () => {
  it('uses the tighter deck padding', () => {
    expect(declarations('.gs-deck')).toMatch(/padding:\s*0\.4rem\s+0\.75rem/);
  });

  it('uses the tighter row gap between the first row and the Track', () => {
    expect(declarations('.gs-deck-row')).toMatch(/gap:\s*0\.2rem\s+0\.6rem/);
  });

  it('puts the window label beside the Big_Clock, so the clock is one row', () => {
    const clock = declarations('.gs-deck-clock');
    expect(clock).toMatch(/display:\s*flex/);
    expect(clock).toMatch(/align-items:\s*baseline/);
  });

  it('folds the tick strip closer to the Track', () => {
    expect(declarations('.gs-ticks')).toMatch(/height:\s*1\.5rem/);
  });

  it('keeps every tick at least 24 px square', () => {
    const tick = declarations('.gs-tick');
    expect(tick).toMatch(/min-width:\s*24px/);
    expect(tick).toMatch(/min-height:\s*24px/);
  });
});
