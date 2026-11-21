import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Defaults from the design's configuration table (`api/_lib/config.ts`, `.env.example`). */
const EXPECTED: Readonly<Record<string, string>> = {
  GEMINI_API_KEY: '',
  GEMINI_MODEL: 'gemini-3.6-flash',
  NARRATE_LIVE: 'off',
  NARRATE_DAILY_CAP: '8',
  NARRATE_CLIENT_MAX: '4',
  NARRATE_CLIENT_WINDOW_S: '3600',
  NARRATE_ATTEMPT_TIMEOUT_MS: '4000',
};

function parseEnv(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    expect(eq, `malformed line: ${trimmed}`).toBeGreaterThan(0);
    out.set(trimmed.slice(0, eq), trimmed.slice(eq + 1));
  }
  return out;
}

describe('.env.example', () => {
  const text = readFileSync(
    new URL('../.env.example', import.meta.url),
    'utf8',
  );
  const env = parseEnv(text);

  it('lists every configuration variable with its default', () => {
    expect(Object.fromEntries(env)).toEqual(EXPECTED);
  });

  it('keeps GEMINI_API_KEY empty and contains no key-shaped value', () => {
    expect(env.get('GEMINI_API_KEY')).toBe('');
    expect(text).not.toMatch(/AIza[0-9A-Za-z_-]{35}/);
    expect(text).not.toMatch(/AQ\.[0-9A-Za-z_-]{20,}/);
  });

  it('is not ignored by .gitignore', () => {
    const ignore = readFileSync(
      new URL('../.gitignore', import.meta.url),
      'utf8',
    );
    expect(ignore.split(/\r?\n/)).toContain('!.env.example');
  });
});
