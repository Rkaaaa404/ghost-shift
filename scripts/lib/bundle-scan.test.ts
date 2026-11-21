import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { scanBundle } from './bundle-scan';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'bundle-scan-'));
  mkdirSync(join(dir, 'assets'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

// Built at runtime so this file never contains a key-shaped literal.
const AQ_KEY = 'AQ' + '.' + 'x'.repeat(24);
const AIZA_KEY = 'AIza' + 'y'.repeat(35);

function put(name: string, content: string): void {
  writeFileSync(join(dir, name), content);
}

describe('scanBundle', () => {
  it('passes a clean bundle', () => {
    put('index.html', '<html></html>');
    put('assets/app.js', 'console.log("hello AQ. short");');
    expect(scanBundle(dir)).toEqual([]);
  });

  it('flags the literal variable name and the SDK name', () => {
    put('assets/a.js', 'process.env.' + 'GEMINI_API_KEY');
    put('assets/b.js', 'import "@google/' + 'genai"');
    expect(scanBundle(dir)).toEqual([
      { file: 'assets/a.js', label: 'GEMINI_API_KEY' },
      { file: 'assets/b.js', label: '@google/genai' },
    ]);
  });

  it('flags the AQ. key prefix pattern in any file type', () => {
    put('assets/c.js.map', `{"x":"${AQ_KEY}"}`);
    expect(scanBundle(dir)).toEqual([
      { file: 'assets/c.js.map', label: 'AQ. key pattern' },
    ]);
  });

  it('flags the AIza key pattern', () => {
    put('assets/d.js', `const k="${AIZA_KEY}"`);
    expect(scanBundle(dir)).toEqual([
      { file: 'assets/d.js', label: 'AIza key pattern' },
    ]);
  });

  it('reports file names and labels only, never the matched text', () => {
    put('assets/e.js', AQ_KEY + AIZA_KEY);
    const text = JSON.stringify(scanBundle(dir));
    expect(text).not.toContain(AQ_KEY);
    expect(text).not.toContain(AIZA_KEY);
  });

  it('does not flag a too-short AQ. string', () => {
    put('assets/f.js', 'AQ.' + 'z'.repeat(19));
    expect(scanBundle(dir)).toEqual([]);
  });
});
