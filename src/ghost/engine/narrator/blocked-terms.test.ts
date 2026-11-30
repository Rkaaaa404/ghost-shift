import { describe, expect, it, vi } from 'vitest';
import { WITNESS_NAMES } from '../witnesses';
import { defaultLedger } from '../test-support/ledgers';
import {
  BLOCKED_TERMS,
  containsBlockedTerm,
  findBlockedTerm,
  normalizeForTerms,
} from './blocked-terms';

vi.setConfig({ testTimeout: 300_000 });

describe('blocked terms', () => {
  it('match no summary or text of the default-seed ledger', () => {
    const texts = defaultLedger().entries.flatMap((e) =>
      e.kind === 'note' || e.kind === 'alarm'
        ? [e.summary, e.text]
        : [e.summary],
    );
    expect(texts.length).toBeGreaterThan(5000);
    for (const text of texts) {
      expect(findBlockedTerm(text), text).toBeUndefined();
    }
  });

  it('match no witness name', () => {
    for (const name of Object.values(WITNESS_NAMES)) {
      expect(findBlockedTerm(name), name).toBeUndefined();
    }
  });

  it.each([
    'Jammed',
    'burnt-out',
    'as  a result',
    'Responsible for',
    'The belt JAMS.',
    'it kept seizing',
    'Because of that',
    'H3',
    'a bearing seizure happened',
    'the motor failed from heat',
    'it\u2019s the culprit',
    'burn_out',
  ])('matches %s', (text) => {
    expect(containsBlockedTerm(text)).toBe(true);
  });

  it.each([
    'Speed 1200 rpm',
    'I only feel heat.',
    'The Bearing read 2.10 mm/s RMS',
    'the motor was running warm',
    'it was a jamboree',
    'cautious',
    'The thermal trip bit (2) was set',
  ])('does not match %s', (text) => {
    expect(containsBlockedTerm(text)).toBe(false);
  });

  it('normalizes consistently', () => {
    expect(normalizeForTerms('  Burnt-OUT!! ')).toBe(' burnt out ');
    expect(BLOCKED_TERMS.length).toBeGreaterThan(80);
  });
});
