import { describe, expect, it } from 'vitest';
import { cacheKey, lookup, parseTestimonyCache } from './cache';

const response = {
  claims: [
    { text: 'At 01:50:00 I read 390 A.', evidence_ids: ['EV-CUR-015000'] },
  ],
  unsupported: false,
};

function file(entries: unknown[], over: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    caseId: 'case-1',
    seed: 539365425,
    ledgerDigest: 'a'.repeat(64),
    promptVersion: 'narrator-v1',
    model: 'fake',
    entries,
    ...over,
  };
}

const e = (witness: string, bucketStart: number, intent: string) => ({
  witness,
  bucketStart,
  intent,
  response,
});

describe('parseTestimonyCache', () => {
  it('accepts a sorted file and supports exact lookup', () => {
    const parsed = parseTestimonyCache(
      file([
        e('drive', 0, 'observe'),
        e('drive', 0, 'cause'),
        e('drive', 340, 'observe'),
        e('stator', 0, 'observe'),
      ]),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(lookup(parsed.value, 'drive', 0, 'cause')).toEqual(response);
    expect(lookup(parsed.value, 'drive', 0, 'peak')).toBeUndefined();
    expect(lookup(parsed.value, 'drive', 1, 'observe')).toBeUndefined();
    expect(cacheKey('drive', 0, 'observe')).toBe('drive|0|observe');
  });

  it('accepts a JSON string and an empty cache', () => {
    expect(parseTestimonyCache(JSON.stringify(file([]))).ok).toBe(true);
  });

  it('rejects unsorted, duplicate and malformed files', () => {
    const bad: unknown[] = [
      file([e('stator', 0, 'observe'), e('drive', 0, 'observe')]),
      file([e('drive', 340, 'observe'), e('drive', 0, 'observe')]),
      file([e('drive', 0, 'cause'), e('drive', 0, 'observe')]),
      file([e('drive', 0, 'observe'), e('drive', 0, 'observe')]),
      file([e('ghost', 0, 'observe')]),
      file([e('drive', 0, 'nonsense')]),
      file([
        {
          ...e('drive', 0, 'observe'),
          response: { claims: [], unsupported: false },
        },
      ]),
      file([], { schemaVersion: 2 }),
      file([], { caseId: 'case-2' }),
      file([], { ledgerDigest: 'xyz' }),
      file([], { extra: 1 }),
      'not json',
      null,
    ];
    for (const b of bad) {
      expect(parseTestimonyCache(b).ok, JSON.stringify(b)?.slice(0, 80)).toBe(
        false,
      );
    }
  });

  it('checks the case id against the registry', () => {
    const ok = parseTestimonyCache(file([], { caseId: 'case-1' }));
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.value.caseId).toBe('case-1');
    for (const caseId of ['case-2', 'Case-1']) {
      const r = parseTestimonyCache(file([], { caseId }));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.message).toBe('Unknown case.');
    }
  });
});
