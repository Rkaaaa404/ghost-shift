import { describe, expect, it, vi } from 'vitest';
import {
  badC0deLedger,
  defaultLedger,
  ledgerForSeed,
} from '../test-support/ledgers';
import { tmpHigh, torqueLatch } from './case-1-rules';

/** Each uncached `runCase` simulates 288 000 ticks. */
vi.setConfig({ testTimeout: 300_000 });

const GENERATED_SEEDS = Array.from({ length: 25 }, (_, i) => 1000 + i * 7919);

describe('case-1 predicates', () => {
  it('the only torqueLatch entry is EV-STS-015620-B1 on the default and generated seeds', () => {
    const ledgers = [
      defaultLedger(),
      badC0deLedger(),
      ...GENERATED_SEEDS.map(ledgerForSeed),
    ];
    for (const ledger of ledgers) {
      const ids = ledger.entries.filter(torqueLatch).map((e) => e.id);
      expect(ids).toEqual(['EV-STS-015620-B1']);
    }
  });

  it('tmpHigh is false for every trend entry', () => {
    const ledgers = [defaultLedger(), ...GENERATED_SEEDS.map(ledgerForSeed)];
    for (const ledger of ledgers) {
      const trends = ledger.entries.filter((e) => e.kind === 'trend');
      expect(trends.length).toBeGreaterThan(0);
      expect(trends.some(tmpHigh)).toBe(false);
    }
  });

  it('tmpHigh finds EV-TMP-015643 as the earliest high TMP sample', () => {
    const first = defaultLedger().entries.find(tmpHigh);
    expect(first?.id).toBe('EV-TMP-015643');
  });
});
