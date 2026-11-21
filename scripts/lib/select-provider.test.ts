import { describe, expect, it } from 'vitest';
import { ProviderError } from '../../src/engine/narrator/providers/provider';
import { parseArgs } from './args';
import { MISSING_KEY_MESSAGE, selectProvider } from './select-provider';

// Every environment here is injected: the tests never read the real one.
const NO_KEY = {};
const DUMMY_KEY = { GEMINI_API_KEY: 'dummy-key-for-tests' };

describe('parseArgs', () => {
  const all = ['provider', 'max-calls', 'out', 'concurrency'] as const;

  it('parses every flag', () => {
    const r = parseArgs(
      ['--provider=fake', '--max-calls=10', '--out=x.json', '--concurrency=2'],
      all,
    );
    expect(r).toEqual({
      ok: true,
      value: { provider: 'fake', maxCalls: 10, out: 'x.json', concurrency: 2 },
    });
  });

  it('rejects unknown, disallowed, repeated and malformed flags', () => {
    expect(parseArgs(['--bogus=1'], all).ok).toBe(false);
    expect(parseArgs(['--out=x'], ['provider']).ok).toBe(false);
    expect(parseArgs(['--provider=fake', '--provider=live'], all).ok).toBe(
      false,
    );
    expect(parseArgs(['--provider=other'], all).ok).toBe(false);
    expect(parseArgs(['--max-calls=0'], all).ok).toBe(false);
    expect(parseArgs(['--max-calls=abc'], all).ok).toBe(false);
    expect(parseArgs(['--provider'], all).ok).toBe(false);
    expect(parseArgs(['stray'], all).ok).toBe(false);
  });

  it('accepts no flags', () => {
    expect(parseArgs([], all)).toEqual({ ok: true, value: {} });
  });
});

describe('selectProvider', () => {
  it('returns the Fake provider for fake, with or without a key', () => {
    expect(selectProvider('fake', NO_KEY).id).toBe('fake');
    expect(selectProvider('fake', DUMMY_KEY).id).toBe('fake');
  });

  it('live without a key is a config error with the fixed message', () => {
    try {
      selectProvider('live', NO_KEY);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ProviderError);
      expect((e as ProviderError).code).toBe('config');
      expect((e as ProviderError).message).toBe(MISSING_KEY_MESSAGE);
    }
  });

  it('live with a key returns the Gemini provider without any call', () => {
    expect(selectProvider('live', DUMMY_KEY).id).toBe('gemini');
  });

  it('auto is live only when a key is set', () => {
    expect(selectProvider('auto', NO_KEY).id).toBe('fake');
    expect(selectProvider('auto', { GEMINI_API_KEY: '' }).id).toBe('fake');
    expect(selectProvider('auto', DUMMY_KEY).id).toBe('gemini');
  });
});
