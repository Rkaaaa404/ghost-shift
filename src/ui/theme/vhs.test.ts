import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The VHS overlay rules of app.css (night-atmosphere 6.1 to 6.5, D13). Read from the source,
 * so a change to the CSS fails here and not in a browser.
 */
const css = readFileSync(new URL('./app.css', import.meta.url), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
const sceneCss = readFileSync(
  new URL('../../scene/scene.css', import.meta.url),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

/** The text between the `{` after `needle` and its matching `}`. Throws when the needle is absent. */
function blockAfter(source: string, needle: string): string {
  const start = source.indexOf(needle);
  if (start < 0) throw new Error(`no ${needle}`);
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  throw new Error(`unclosed ${needle}`);
}

/** The body of the rule whose selector is exactly `selector {`. */
function ruleOf(source: string, selector: string): string {
  return blockAfter(source, `${selector} {`);
}

const PARTS = [
  '.gs-vhs',
  '.gs-vhs-scan',
  '.gs-vhs-vignette',
  '.gs-vhs-rec',
  '.gs-vhs-dot',
] as const;

describe('VHS overlay rules (night-atmosphere 6.1 to 6.5)', () => {
  it('gives every part pointer-events: none, so the overlay takes no click', () => {
    for (const part of PARTS) {
      expect(ruleOf(css, part), part).toMatch(/pointer-events:\s*none/);
    }
  });

  it('uses no literal colour in any overlay rule', () => {
    for (const part of PARTS) {
      expect(ruleOf(css, part), part).not.toMatch(
        /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/,
      );
    }
  });

  it('caps the scanlines at 22 percent and the vignette at 55 percent of the background', () => {
    const scan = ruleOf(css, '.gs-vhs-scan');
    const vignette = ruleOf(css, '.gs-vhs-vignette');
    const scanPct = Number(/var\(--gs-bg\)\s+(\d+)%/.exec(scan)?.[1]);
    const vigPct = Number(/var\(--gs-bg\)\s+(\d+)%/.exec(vignette)?.[1]);
    expect(scanPct).toBeLessThanOrEqual(22);
    expect(vigPct).toBeLessThanOrEqual(55);
  });

  it('runs the REC blink only inside the no-preference block', () => {
    const block = blockAfter(
      css,
      '@media (prefers-reduced-motion: no-preference)',
    );
    expect(block).toMatch(/animation:[^;]*gs-vhs-blink/);
    const count = (s: string): number => s.split('gs-vhs-blink').length - 1;
    // The only mention outside the block is the @keyframes name.
    expect(count(css) - count(block)).toBe(1);
  });

  it('hides the overlay under reduced motion and under the reduced-effects setting', () => {
    const reduceBlocks = [
      ...css.matchAll(/@media \(prefers-reduced-motion: reduce\)/g),
    ].map((m) =>
      blockAfter(css.slice(m.index ?? 0), '@media (prefers-reduced-motion: reduce)'),
    );
    expect(
      reduceBlocks.some((b) => /\.gs-vhs\s*\{[^}]*display:\s*none/.test(b)),
    ).toBe(true);
    expect(
      ruleOf(css, ":root[data-effects='reduced'] .gs-vhs"),
    ).toMatch(/display:\s*none/);
  });

  it('colours the REC dot with the alarm token', () => {
    expect(ruleOf(css, '.gs-vhs-dot')).toMatch(/var\(--gs-alarm\)/);
  });

  it('sits below the Witness_Markers in the stacking order', () => {
    const vhsZ = Number(/z-index:\s*(\d+)/.exec(ruleOf(css, '.gs-vhs'))?.[1]);
    const markerZ = Number(
      /z-index:\s*(\d+)/.exec(ruleOf(sceneCss, '.gs-scene-witnesses'))?.[1],
    );
    expect(vhsZ).toBeLessThan(markerZ);
  });

  it('adds no border line to app.css (BORDER_BASELINE 29, task 1.1)', () => {
    const raw = readFileSync(new URL('./app.css', import.meta.url), 'utf8');
    const borders = raw.match(
      /^\s*border(-(top|right|bottom|left))?(-(width|style|color))?\s*:/gm,
    );
    expect(borders?.length ?? 0).toBe(29);
  });
});
