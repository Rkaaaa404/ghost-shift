import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const UI_DIR = fileURLToPath(new URL('.', import.meta.url));
const ROOT = fileURLToPath(new URL('../../', import.meta.url));

const toPosix = (p: string): string => p.split(sep).join('/');

/** Shipped UI code: non-test files under src/ui (test helpers excluded) plus src/main.tsx. */
function shippedFiles(): { path: string; text: string }[] {
  const files = readdirSync(UI_DIR, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(ts|tsx)$/.test(e.name))
    .map((e) => join(e.parentPath, e.name))
    .filter((f) => {
      const rel = toPosix(relative(UI_DIR, f));
      return !/\.test\.tsx?$/.test(rel) && !rel.startsWith('test-support/');
    });
  files.push(join(ROOT, 'src', 'main.tsx'));
  return files.map((f) => ({
    path: toPosix(relative(ROOT, f)),
    text: readFileSync(f, 'utf8'),
  }));
}

/** Build the search strings in pieces so this file never matches itself. */
const BANNED: readonly [string, RegExp][] = [
  ['Math.random', new RegExp('Math' + '\\.random')],
  ['Date.now', new RegExp('Date' + '\\.now')],
  ['new Date(', new RegExp('new Date' + '\\(')],
  ['performance.now', new RegExp('performance' + '\\.now')],
  ['an http(s) URL', new RegExp('https?' + ':\\/\\/')],
  ['import.meta.env', new RegExp('import\\.meta' + '\\.env')],
  ['a VITE_ variable', new RegExp('VITE' + '_')],
];

/** The only shipped file allowed to call the network (task 9.3 adds it). */
const FETCH_ALLOWED = new Set(['src/ui/narration/router.ts']);

describe('source rules for shipped UI code (19.6, 1.3, 11.13)', () => {
  const files = shippedFiles();

  it('scans the shipped files', () => {
    expect(files.length).toBeGreaterThan(10);
    expect(files.map((f) => f.path)).toContain('src/main.tsx');
    expect(files.map((f) => f.path)).toContain('src/ui/App.tsx');
  });

  it.each(BANNED)('contains no %s', (_label, pattern) => {
    const offenders = files
      .filter((f) => pattern.test(f.text))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  it('calls fetch only in narration/router.ts', () => {
    const call = new RegExp('(^|[^.\\w])fetch' + '\\(');
    const offenders = files
      .filter((f) => call.test(f.text) && !FETCH_ALLOWED.has(f.path))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  it('also rejects a method call to fetch outside the router', () => {
    const call = new RegExp('\\.fetch' + '\\(');
    const offenders = files
      .filter((f) => call.test(f.text) && !FETCH_ALLOWED.has(f.path))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });
});

describe('index.html (1.3, 1.4)', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

  it('loads no external resource', () => {
    const urls = [...html.matchAll(/\b(?:src|href)\s*=\s*"([^"]*)"/g)].map(
      (m) => m[1] as string,
    );
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url, url).toMatch(/^\/(?!\/)/);
    }
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toMatch(/@import|url\(/);
  });

  it('declares the language, the title, the viewport and the noscript message', () => {
    expect(html).toMatch(/<html lang="en">/);
    expect(html).toMatch(/<title>Ghost Shift<\/title>/);
    expect(html).toMatch(/<meta name="viewport"/);
    expect(html.replace(/\s+/g, ' ')).toContain(
      'Ghost Shift needs JavaScript to run this simulated investigation.',
    );
  });
});
