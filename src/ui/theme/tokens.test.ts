import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONTRAST_PAIRS, contrastRatio, pairRatio } from './contrast';
import { TOKEN_NAMES, TOKENS, cssVar, tokensToCss } from './tokens';
import type { TokenName } from './tokens';

const css = readFileSync(new URL('./app.css', import.meta.url), 'utf8');
const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Layout lengths app.css uses beside the colour tokens; each needs a default declared in app.css. */
const LAYOUT_VARIABLES: readonly string[] = [
  '--gs-deck-height',
  // Type_Scale sizes (requirement 9.1): lengths declared in app.css's :root block.
  '--gs-fs-xs',
  '--gs-fs-sm',
  '--gs-fs-md',
  '--gs-fs-lg',
  '--gs-fs-xl',
  '--gs-fs-display',
];
/** Type_Scale values in rem, read from the :root block, so `var(--gs-fs-*)` sizes can be compared. */
const TYPE_SCALE_REM = new Map(
  Array.from(
    noComments.matchAll(/--gs-fs-([a-z]+)\s*:\s*([\d.]+)rem/g),
    (m) => [m[1] as string, Number(m[2])] as const,
  ),
);
/** The one animation allowed to be shorter than a second: it plays once as the Notebook opens. */
const ENTRANCE_ANIMATION = 'gs-notebook-in';

interface Rule {
  selector: string;
  body: string;
}

/** Flat list of the innermost rules, which is all this stylesheet needs (media blocks are unwrapped). */
function rules(): Rule[] {
  const out: Rule[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (const m of noComments.matchAll(re)) {
    out.push({
      selector: (m[1] as string).trim().replace(/\s+/g, ' '),
      body: m[2] as string,
    });
  }
  return out;
}

function declarations(body: string): { property: string; value: string }[] {
  return body
    .split(';')
    .map((d) => d.trim())
    .filter((d) => d.includes(':'))
    .map((d) => {
      const i = d.indexOf(':');
      return {
        property: d.slice(0, i).trim().toLowerCase(),
        value: d.slice(i + 1).trim(),
      };
    });
}

describe('contrast pairs (17.3)', () => {
  it('declares only well-formed #rrggbb tokens', () => {
    for (const name of TOKEN_NAMES) {
      expect(TOKENS[name], name).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it.each(CONTRAST_PAIRS.map((p) => [`${p.fg} on ${p.bg}`, p] as const))(
    '%s meets its threshold',
    (_label, pair) => {
      expect(pairRatio(pair)).toBeGreaterThanOrEqual(pair.threshold);
    },
  );

  it('computes the WCAG ratio', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
  });

  it('matches the ratios measured in the design', () => {
    const measured: readonly [TokenName, TokenName, number][] = [
      ['text', 'bg', 15.66],
      ['text', 'panel', 14.75],
      ['text', 'raised', 13.65],
      ['text', 'bandFill', 11.22],
      ['muted', 'bg', 8.83],
      ['amber', 'panel', 11.51],
      ['alarm', 'bandFill', 5.67],
      ['ok', 'raised', 11.33],
      ['focus', 'bg', 12.24],
      ['link', 'panel', 12.22],
      ['disabled', 'raised', 5.18],
      ['stamp', 'bg', 9.76],
      ['notesInk', 'noteBg', 13.75],
      ['lineTMP', 'panel', 8.49],
      ['lineSPD', 'bandFill', 8.48],
      ['lineVIB', 'panel', 9.54],
      ['bandEdge', 'bandFill', 4.86],
      ['cursor', 'panel', 17.33],
      ['marker', 'bandFill', 14.29],
      ['border', 'bandFill', 3.54],
      ['paperInk', 'paper', 13.79],
      ['paperMuted', 'paper', 8.56],
      ['paperEdge', 'paper', 6.35],
      ['foremanInk', 'foremanBg', 14.71],
      ['foremanEdge', 'foremanBg', 9.42],
      ['guide', 'bg', 14.52],
      ['guide', 'shedBg', 12.98],
      ['shedMachine', 'shedBg', 5.84],
      ['shedMachine', 'shedWall', 5.12],
      ['shedPaper', 'shedWall', 9.96],
      ['shedPlc', 'shedWall', 7.39],
      ['shedEdge', 'shedBg', 6.95],
    ];
    for (const [fg, bg, ratio] of measured) {
      expect(
        contrastRatio(TOKENS[fg], TOKENS[bg]),
        `${fg} on ${bg}`,
      ).toBeCloseTo(ratio, 1);
    }
  });

  it('lists every token that is used as a foreground', () => {
    const covered = new Set<TokenName>(CONTRAST_PAIRS.map((p) => p.fg));
    for (const name of [
      'text',
      'muted',
      'amber',
      'alarm',
      'ok',
      'focus',
      'link',
      'disabled',
      'stamp',
      'notesInk',
      'lineTMP',
      'lineSPD',
      'lineVIB',
      'bandEdge',
      'cursor',
      'marker',
      'border',
      'paperInk',
      'paperMuted',
      'paperEdge',
      'foremanInk',
      'foremanEdge',
      'guide',
      'shedMachine',
      'shedPaper',
      'shedPlc',
      'shedEdge',
    ] as const) {
      expect(covered.has(name), name).toBe(true);
    }
  });
});

describe('app.css', () => {
  it('uses no literal colour', () => {
    const named =
      /\b(black|white|red|green|blue|yellow|orange|purple|pink|gray|grey|cyan|magenta|lime|navy|teal|maroon|olive|silver|aqua|fuchsia|brown|gold)\b/i;
    for (const rule of rules()) {
      for (const { property, value } of declarations(rule.body)) {
        const where = `${rule.selector} { ${property}: ${value} }`;
        expect(value, where).not.toMatch(/#[0-9a-f]{3,8}\b/i);
        expect(value, where).not.toMatch(
          /\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\(/i,
        );
        expect(value.replace(/var\([^)]*\)/g, ''), where).not.toMatch(named);
      }
    }
  });

  it('declares every --gs-* variable it uses', () => {
    const declared = new Set<string>(TOKEN_NAMES.map(cssVar));
    const used = new Set(
      noComments.match(/--gs-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g) ?? [],
    );
    expect(used.size).toBeGreaterThan(0);
    for (const name of used) {
      if (LAYOUT_VARIABLES.includes(name)) {
        // A layout variable is a length, not a colour token: app.css gives it a default,
        // and the room sets it from a size it measures.
        expect(noComments, name).toMatch(new RegExp(`${name}\\s*:`));
        continue;
      }
      expect(declared.has(name as never), name).toBe(true);
    }
  });
  it('injects every token as a custom property', () => {
    const root = tokensToCss();
    for (const name of TOKEN_NAMES) {
      expect(root).toContain(`${cssVar(name)}:${TOKENS[name]}`);
    }
  });

  it('has no animation shorter than one second, except the one-shot Notebook entrance of at most 200 ms', () => {
    const periods: number[] = [];
    let entrances = 0;
    for (const rule of rules()) {
      for (const { property, value } of declarations(rule.body)) {
        if (property !== 'animation' && property !== 'animation-duration')
          continue;
        const lengths = [...value.matchAll(/(\d+(?:\.\d+)?)(ms|s)\b/g)].map(
          (m) => (m[2] === 'ms' ? Number(m[1]) / 1000 : Number(m[1])),
        );
        if (value.includes(ENTRANCE_ANIMATION)) {
          // Opacity and a small slide, played once as the Notebook appears (D7, 23.1).
          entrances += 1;
          expect(value, 'the entrance does not loop').not.toMatch(/infinite/);
          for (const n of lengths) expect(n).toBeLessThanOrEqual(0.2);
          continue;
        }
        periods.push(...lengths);
      }
    }
    expect(entrances).toBe(1);
    expect(periods.length).toBeGreaterThan(0);
    for (const p of periods) expect(p).toBeGreaterThanOrEqual(1);
  });
  it('has a prefers-reduced-motion block that turns off animation, transition and smooth scroll', () => {
    const at = noComments.indexOf('@media (prefers-reduced-motion: reduce)');
    expect(at).toBeGreaterThanOrEqual(0);
    const block = noComments.slice(at);
    expect(block).toMatch(/animation:\s*none/);
    expect(block).toMatch(/transition:\s*none/);
    expect(block).toMatch(/scroll-behavior:\s*auto/);
  });

  it('keeps every decorative overlay from intercepting the pointer', () => {
    let overlays = 0;
    for (const rule of rules()) {
      const decls = declarations(rule.body);
      const isOverlay =
        /::?(before|after)\b/.test(rule.selector) &&
        decls.some((d) => d.property === 'content');
      if (!isOverlay) continue;
      overlays += 1;
      expect(
        decls.some(
          (d) => d.property === 'pointer-events' && d.value === 'none',
        ),
        rule.selector,
      ).toBe(true);
    }
    expect(overlays).toBeGreaterThan(0);
  });

  it('gives interactive elements a 24 px minimum target', () => {
    const wanted = [
      'button',
      "[role='slider']",
      "[role='radio']",
      "[role='switch']",
      'input',
      'textarea',
    ];
    const sized = rules().filter((r) => {
      const d = declarations(r.body);
      return (
        d.some((x) => x.property === 'min-width' && x.value === '24px') &&
        d.some((x) => x.property === 'min-height' && x.value === '24px')
      );
    });
    const selectors = sized
      .flatMap((r) => r.selector.split(','))
      .map((s) => s.trim());
    for (const w of wanted) expect(selectors, w).toContain(w);
  });

  it('sets a focus ring of 2 px solid with a 2 px offset in the focus token', () => {
    const ring = rules().find((r) => r.selector === ':focus-visible');
    expect(ring).toBeDefined();
    const d = declarations(ring?.body ?? '');
    expect(d).toContainEqual({
      property: 'outline',
      value: '2px solid var(--gs-focus)',
    });
    expect(d).toContainEqual({ property: 'outline-offset', value: '2px' });
  });

  it('adds glow only to headings of 24 px and larger', () => {
    for (const rule of rules()) {
      const d = declarations(rule.body);
      if (!d.some((x) => x.property === 'text-shadow')) continue;
      const size = d.find((x) => x.property === 'font-size')?.value ?? '';
      const token = /^var\(--gs-fs-([a-z]+)\)$/.exec(size);
      const literal = /^(\d+(?:\.\d+)?)rem$/.exec(size);
      const rem = token
        ? TYPE_SCALE_REM.get(token[1] as string)
        : literal
          ? Number(literal[1])
          : undefined;
      expect(
        rem,
        `${rule.selector} needs a Type_Scale or rem font-size`,
      ).toBeDefined();
      expect(Number(rem) * 16, rule.selector).toBeGreaterThanOrEqual(24);
    }
  });
});

describe('Notebook paper look (Should 31.2, 8.10)', () => {
  const page = rules().find((r) => r.selector === '.gs-notebook-page');
  const decls = declarations(page?.body ?? '');
  const value = (property: string): string =>
    decls.find((d) => d.property === property)?.value ?? '';

  it('draws ruled lines and a binding edge from theme tokens, with no image or font file', () => {
    expect(page).toBeDefined();
    expect(value('background-image')).toMatch(/^repeating-linear-gradient\(/);
    expect(value('background-image')).toContain('var(--gs-bandFill)');
    expect(value('background-attachment')).toBe('local');
    expect(value('border-left')).toBe('4px double var(--gs-border)');
    expect(noComments).not.toMatch(/url\(|@font-face/);
  });

  it('keeps every text colour readable on the ruled line colour', () => {
    const onLine = CONTRAST_PAIRS.filter((p) => p.bg === 'bandFill');
    for (const name of ['text', 'muted', 'link', 'ok', 'alarm', 'amber']) {
      expect(
        onLine.some((p) => p.fg === name && p.threshold === 4.5),
        name,
      ).toBe(true);
    }
    for (const pair of onLine) {
      expect(pairRatio(pair), `${pair.fg} on bandFill`).toBeGreaterThanOrEqual(
        pair.threshold,
      );
    }
  });
});
