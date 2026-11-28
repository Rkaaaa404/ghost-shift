import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Requirement 10.1 and the advisor's fit rule: the Menu fits without scrolling
 * at 1280×720 and at 1024×768. jsdom has no layout, so this reads the rules
 * that make it fit. The measured check is task 12.3 in a real browser.
 *
 * At 1024 px and wider, Help and Settings sit side by side in two columns of a
 * wider popover, which shortens the list by about the height of one group.
 */

const css = readFileSync(new URL('./app.css', import.meta.url), 'utf8');
const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The body of the `@media (min-width: 1024px)` block, or '' when there is none. */
function wideBlock(text: string): string {
  const start = text.indexOf('@media (min-width: 1024px)');
  if (start < 0) return '';
  const open = text.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(open + 1, i);
    }
  }
  return '';
}

/** The declarations of the first rule whose selector is exactly `selector`. */
function declarations(text: string, selector: string): string {
  const match = new RegExp(
    `(^|[\\s}])${selector.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`,
  ).exec(text);
  return match ? match[2] : '';
}

describe('Menu fit at 1024 px and wider (10.1, advisor fit rule)', () => {
  const wide = wideBlock(noComments);

  it('has a 1024 px media block', () => {
    expect(wide).not.toBe('');
  });

  it('lays Help and Settings out in two columns', () => {
    expect(declarations(wide, '.gs-menu-columns')).toMatch(
      /grid-template-columns:\s*1fr\s+1\.5fr/,
    );
  });

  it('widens the Menu popover to fit two columns and drops the 22 rem cap', () => {
    const menu = declarations(wide, '.gs-menu');
    expect(menu).toMatch(/width:\s*min\(40rem,\s*calc\(100vw - 2rem\)\)/);
    expect(menu).toMatch(/max-width:\s*none/);
  });
});
