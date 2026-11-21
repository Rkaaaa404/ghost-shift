import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const UI_DIR = fileURLToPath(new URL('.', import.meta.url));
const THIS_FILE = fileURLToPath(import.meta.url);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(ts|tsx)$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
}

/** The strings are assembled here so this file does not match its own search. */
const FORBIDDEN = ['dangerously' + 'SetInnerHTML', 'inner' + 'HTML'];

describe('no HTML injection (9.11)', () => {
  it('finds source files to scan', () => {
    expect(sourceFiles(UI_DIR).length).toBeGreaterThan(10);
  });

  it('uses neither the React escape hatch nor the DOM property in any src/ui file', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(UI_DIR)) {
      if (file === THIS_FILE) continue;
      const text = readFileSync(file, 'utf8');
      for (const word of FORBIDDEN) {
        if (text.includes(word)) {
          offenders.push(
            `${relative(UI_DIR, file).split(sep).join('/')}: ${word}`,
          );
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
