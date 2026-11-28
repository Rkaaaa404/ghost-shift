import { TOKENS } from './tokens';
import type { TokenName } from './tokens';

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of a `#rrggbb` colour. */
export function relativeLuminance(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (m === null) throw new Error(`Not a #rrggbb colour: ${hex}`);
  const [r, g, b] = [m[1], m[2], m[3]].map((h) =>
    channel(Number.parseInt(h as string, 16)),
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two `#rrggbb` colours, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export interface ContrastPair {
  fg: TokenName;
  bg: TokenName;
  /** 4.5 for text, 3 for large text and non-text (WCAG 2.2, 1.4.3 and 1.4.11). */
  threshold: 4.5 | 3;
}

const pairs = (
  fg: TokenName,
  backgrounds: readonly TokenName[],
  threshold: 4.5 | 3,
): ContrastPair[] => backgrounds.map((bg) => ({ fg, bg, threshold }));

/** Every foreground/background pair the theme uses. A new pair is added here first. */
export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  ...pairs('text', ['bg', 'panel', 'raised', 'bandFill'], 4.5),
  ...pairs('muted', ['bg', 'panel', 'raised', 'bandFill'], 4.5),
  ...pairs('amber', ['bg', 'panel', 'raised', 'bandFill'], 4.5),
  ...pairs('alarm', ['bg', 'panel', 'raised', 'bandFill'], 4.5),
  ...pairs('ok', ['bg', 'panel', 'raised'], 4.5),
  ...pairs('focus', ['bg', 'panel', 'raised'], 3),
  ...pairs('link', ['bg', 'panel', 'raised'], 4.5),
  ...pairs('disabled', ['bg', 'panel', 'raised'], 4.5),
  ...pairs('stamp', ['bg', 'panel', 'raised'], 4.5),
  ...pairs('notesInk', ['noteBg'], 4.5),
  ...pairs('lineTMP', ['panel', 'bandFill'], 3),
  ...pairs('lineSPD', ['panel', 'bandFill'], 3),
  ...pairs('lineVIB', ['panel', 'bandFill'], 3),
  ...pairs('bandEdge', ['panel', 'raised', 'bandFill'], 3),
  ...pairs('cursor', ['panel', 'bandFill'], 3),
  ...pairs('marker', ['panel', 'bandFill'], 3),
  ...pairs('border', ['bg', 'panel', 'raised', 'bandFill'], 3),
  ...pairs('paperInk', ['paper'], 4.5),
  ...pairs('paperMuted', ['paper'], 4.5),
  ...pairs('link', ['paper'], 4.5),
  ...pairs('alarm', ['paper'], 4.5),
  ...pairs('amber', ['paper'], 4.5),
  ...pairs('ok', ['paper'], 4.5),
  ...pairs('stamp', ['paper'], 4.5),
  ...pairs('disabled', ['paper'], 4.5),
  ...pairs('notesInk', ['paper'], 4.5),
  ...pairs('focus', ['paper', 'foremanBg'], 3),
  ...pairs('border', ['paper'], 3),
  ...pairs('paperEdge', ['paper'], 3),
  ...pairs('foremanInk', ['foremanBg'], 4.5),
  ...pairs('foremanEdge', ['foremanBg'], 4.5),
  ...pairs('text', ['foremanBg'], 4.5),
  // The filled primary action: `.gs-primary` text on its background (requirement 9.4).
  { fg: 'bg', bg: 'text', threshold: 4.5 },
  ...pairs(
    'guide',
    ['bg', 'panel', 'raised', 'paper', 'foremanBg', 'shedBg'],
    3,
  ),
  // Ruled lines of the Notebook page (Should 31.2) run behind page text and links.
  ...pairs('link', ['bandFill'], 4.5),
  ...pairs('ok', ['bandFill'], 4.5),
  ...pairs('stamp', ['bandFill'], 4.5),
  ...pairs('focus', ['bandFill'], 3),
  ...pairs('shedMachine', ['shedBg', 'shedWall'], 3),
  ...pairs('shedPaper', ['shedWall'], 3),
  ...pairs('shedPlc', ['shedWall'], 3),
  ...pairs('shedEdge', ['shedBg'], 3),
  ...pairs('amber', ['shedBg', 'shedWall'], 3),
  ...pairs('focus', ['shedBg'], 3),
];

/** Contrast ratio of a declared pair. */
export function pairRatio(pair: ContrastPair): number {
  return contrastRatio(TOKENS[pair.fg], TOKENS[pair.bg]);
}
