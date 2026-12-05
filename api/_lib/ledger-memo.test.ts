import { describe, expect, it } from 'vitest';
import { runCase, serializeLedger } from '../../src/sim';
import { CASE_1_ENGINE } from '../../src/engine/case-1';
import { getLedger } from './ledger-memo';

describe('getLedger', () => {
  it('memoizes the ledger per case', () => {
    expect(getLedger('case-1')).toBe(getLedger('case-1'));
  });

  it('builds the registered default-seed ledger', () => {
    const expected = runCase('case-1', CASE_1_ENGINE.defaultSeed).ledger;
    expect(serializeLedger(getLedger('case-1'))).toBe(
      serializeLedger(expected),
    );
  });
});
