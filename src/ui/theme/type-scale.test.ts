import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Requirement 9.1: the theme has one Type_Scale, six custom properties in the
 * `:root` block of app.css. Every other `font-size` declaration uses one of them.
 */

const TOKEN_USE = /^var\(--gs-fs-(xs|sm|md|lg|xl|display)\)$/;
const ROOT_BLOCK = /:root\s*\{[^}]*\}/g;
const FONT_SIZE = /(?<![\w-])font-size\s*:\s*([^;}]+)/g;

/** Values of every `font-size` declaration outside the `:root` definitions that is not a Type_Scale token. */
function badFontSizes(css: string): string[] {
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(ROOT_BLOCK, '');
  const bad: string[] = [];
  for (const m of body.matchAll(FONT_SIZE)) {
    const value = (m[1] as string).trim();
    if (!TOKEN_USE.test(value)) bad.push(value);
  }
  return bad;
}

const css = readFileSync(new URL('./app.css', import.meta.url), 'utf8');

describe('Type_Scale in app.css', () => {
  it('uses only the six Type_Scale tokens for every font-size', () => {
    expect(badFontSizes(css)).toEqual([]);
  });

  it('declares the six Type_Scale tokens in the :root block', () => {
    const root = css.match(ROOT_BLOCK)?.join('') ?? '';
    for (const name of ['xs', 'sm', 'md', 'lg', 'xl', 'display']) {
      expect(root).toMatch(new RegExp(`--gs-fs-${name}:\\s*[\\d.]+rem`));
    }
  });

  it('fails on a literal size and passes on a token (self-check)', () => {
    const sample =
      '.a { font-size: 0.8rem; }\n.b { font-size: var(--gs-fs-md); }';
    expect(badFontSizes(sample)).toEqual(['0.8rem']);
    expect(badFontSizes('.c { font-size: 12px; }')).toEqual(['12px']);
    expect(badFontSizes('.d { font-size: var(--gs-fs-xl); }')).toEqual([]);
  });
});
