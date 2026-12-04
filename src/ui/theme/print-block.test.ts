import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { TOKENS } from './tokens';

/**
 * Requirement 10 and 11 of coroner-export: the `@media print` block shows only
 * the coroner's report. It is read as text, as the other theme tests do. The
 * block names no literal white or black: the page uses `--gs-marker` (#ffffff)
 * and the ink uses `--gs-bg` (#07090a), because the literal keywords are
 * rejected by tokens.test.ts.
 */

const css = readFileSync(new URL('./app.css', import.meta.url), 'utf8');

/** The text of the `@media print` block, from its keyword to its closing brace. */
function printBlock(text: string): string {
  const start = text.indexOf('@media print');
  if (start < 0) return '';
  const open = text.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    if (text[i] === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return '';
}

const BORDER_LINE =
  /^\s*border(-(top|right|bottom|left))?(-(width|style|color))?\s*:/;

describe('print stylesheet (coroner-export 10, 11)', () => {
  const block = printBlock(css);

  it('has one @media print block that names the report and its buttons', () => {
    expect(block).not.toBe('');
    expect(css.split('@media print').length - 1).toBe(1);
    expect(block).toContain('.gs-coroner-print');
    expect(block).toContain('.gs-coroner-actions');
  });

  it('hides every element, then shows the report and its children', () => {
    expect(block).toMatch(/body\s*\*\s*\{[^}]*visibility:\s*hidden/);
    expect(block).toMatch(
      /\.gs-coroner-print,\s*\.gs-coroner-print\s*\*\s*\{[^}]*visibility:\s*visible/,
    );
  });

  it('hides the export buttons in print', () => {
    expect(block).toMatch(/\.gs-coroner-actions\s*\{[^}]*display:\s*none/);
  });

  it('draws the report on the page token and the ink token, not literal colours', () => {
    expect(block).toMatch(/background:\s*var\(--gs-marker\)/);
    expect(block).toMatch(/color:\s*var\(--gs-bg\)/);
    expect(block).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(block).not.toMatch(/\b(white|black)\b/i);
  });

  it('uses a token pair with a contrast of at least 7 to 1 (AAA)', () => {
    expect(contrastRatio(TOKENS.bg, TOKENS.marker)).toBeGreaterThanOrEqual(7);
  });

  it('adds no border line, so the border budget does not move', () => {
    const lines = block.split('\n').filter((line) => BORDER_LINE.test(line));
    expect(lines).toEqual([]);
    const all = css.split('\n').filter((line) => BORDER_LINE.test(line));
    expect(all.length).toBeLessThanOrEqual(30);
  });
});
