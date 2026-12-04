import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Requirements 10.1, 10.3 and 10.4: the Room_Screen never scrolls, and an open
 * side panel scrolls inside its own box. jsdom has no layout, so this reads the
 * rules that keep the panel inside the room. Task 12.3 measures the room's
 * scroll height and width in a real browser.
 *
 * Found on 2026-11-28 at 1280×720: with the Logbook sheet open, `.gs-room` scrolled
 * 68 px tall because the panel's overflow was not contained. With the Notebook
 * open at 1280 px, the entrance animation slid the panel 12 px right, so `.gs-room`
 * scrolled 12 px wide. Paint containment and an opacity-only entrance fix both.
 */

// Normalise CRLF so a Windows checkout (core.autocrlf=true) parses like the LF original.
const css = readFileSync(new URL('./app.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the first rule whose selector is exactly `selector`. */
function declarations(selector: string): string {
  const match = new RegExp(
    `(^|[\\s}])${selector.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`,
  ).exec(noComments);
  return match ? (match[2] ?? '') : '';
}

/** The body of the `gs-notebook-in` keyframes, from its name to its closing brace. */
function entranceKeyframes(): string {
  const start = noComments.indexOf('@keyframes gs-notebook-in');
  if (start < 0) return '';
  const end = noComments.indexOf('}\n}', start);
  return end < 0 ? '' : noComments.slice(start, end + 1);
}

describe('the side panel stays inside its box (10.1, 10.3, 10.4)', () => {
  it('contains paint in the side panel, so nothing it holds adds scroll height to the room', () => {
    expect(declarations('.gs-side')).toMatch(/contain:\s*paint/);
  });

  it('lets the side panel and its body shrink in the grid, and the body scrolls', () => {
    expect(declarations('.gs-side')).toMatch(/min-height:\s*0/);
    expect(declarations('.gs-side')).toMatch(/min-width:\s*0/);
    const body = declarations('.gs-side-body');
    expect(body).toMatch(/min-height:\s*0/);
    expect(body).toMatch(/overflow-y:\s*auto/);
  });

  it('keeps the Room_Screen itself from scrolling', () => {
    const room = declarations('.gs-room');
    expect(room).toMatch(/height:\s*100dvh/);
    expect(room).toMatch(/overflow:\s*hidden/);
  });

  it('enters without sliding sideways, so the panel never sits past the room edge', () => {
    const keyframes = entranceKeyframes();
    expect(keyframes).toMatch(/opacity:\s*0/);
    expect(keyframes).not.toMatch(/transform|translate/);
  });
});
