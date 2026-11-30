import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { serializeLedger } from '../../sim';
import cacheJson from '../../data/cases/case-1/testimony-cache.json';
import { CASE_1_ENGINE } from '../case-1';
import { defaultLedger } from '../test-support/ledgers';
import { parseTestimonyCache } from './cache';
import { CURRENT_PROMPT_VERSION } from './prompts';
import { validateResponse } from './validator';

vi.setConfig({ testTimeout: 300_000 });

const parsed = parseTestimonyCache(cacheJson);

describe('committed testimony-cache.json', () => {
  it('parses', () => {
    expect(parsed.ok).toBe(true);
  });

  it('matches the current default ledger and prompt version', () => {
    if (!parsed.ok) throw new Error('cache does not parse');
    const digest = createHash('sha256')
      .update(serializeLedger(defaultLedger()))
      .digest('hex');
    expect(parsed.value.ledgerDigest).toBe(digest);
    expect(parsed.value.seed).toBe(CASE_1_ENGINE.defaultSeed);
    expect(parsed.value.promptVersion).toBe(CURRENT_PROMPT_VERSION);
  });

  it('holds only grounded, own-witness, visible entries', () => {
    if (!parsed.ok) throw new Error('cache does not parse');
    const ledger = defaultLedger();
    for (const entry of parsed.value.entries) {
      const v = validateResponse(entry.response, {
        ledger,
        cursor: entry.bucketStart,
        witness: entry.witness,
        pins: new Set(),
        supportedState: false,
      });
      expect(v.ok, JSON.stringify(entry)).toBe(true);
      for (const claim of entry.response.claims) {
        for (const id of claim.evidence_ids) {
          const e = ledger.byId(id);
          expect(e?.witness, id).toBe(entry.witness);
          expect(e !== undefined && e.t <= entry.bucketStart, id).toBe(true);
        }
      }
    }
  });
});
