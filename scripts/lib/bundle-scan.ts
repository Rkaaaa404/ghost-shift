import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface Rule {
  /** Short label printed with the file name; never the matched text. */
  label: string;
  test: (content: string) => boolean;
}

/** The literal strings and both Google API key shapes (requirement 8.14). */
export const BUNDLE_RULES: readonly Rule[] = [
  { label: 'GEMINI_API_KEY', test: (c) => c.includes('GEMINI_API_KEY') },
  { label: '@google/genai', test: (c) => c.includes('@google/genai') },
  { label: 'AIza key pattern', test: (c) => /AIza[0-9A-Za-z_-]{35}/.test(c) },
  { label: 'AQ. key pattern', test: (c) => /AQ\.[0-9A-Za-z_-]{20,}/.test(c) },
];

export interface Finding {
  file: string;
  label: string;
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out.sort();
}

/** Scans every file under `dir`. Returns file names and rule labels only. */
export function scanBundle(dir: string): Finding[] {
  const findings: Finding[] = [];
  for (const file of listFiles(dir)) {
    const content = readFileSync(file, 'latin1');
    for (const rule of BUNDLE_RULES) {
      if (rule.test(content)) {
        findings.push({
          file: relative(dir, file).split('\\').join('/'),
          label: rule.label,
        });
      }
    }
  }
  return findings;
}
