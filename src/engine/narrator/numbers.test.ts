import { describe, expect, it } from 'vitest';
import { defaultLedger } from '../test-support/ledgers';
import { allowedNumbers, extractNumberTokens } from './numbers';

function entry(id: string) {
  const e = defaultLedger().byId(id);
  if (e === undefined) throw new Error(`missing ${id}`);
  return e;
}

describe('allowedNumbers', () => {
  it('allows the display value and coarser roundings, not finer ones', () => {
    const allowed = allowedNumbers([entry('EV-CUR-015621')]);
    expect(allowed.has('38.8')).toBe(true);
    expect(allowed.has('39')).toBe(true);
    expect(allowed.has('38.80')).toBe(false);
  });

  it('rounds half up for vibration (raw 1806)', () => {
    const vib = defaultLedger().entries.find(
      (e) => e.kind === 'sample' && e.code === 'VIB' && e.raw === 1806,
    );
    // The default seed may not contain raw 1806; fall back to a synthetic entry.
    const synthetic = {
      ...(vib ?? entry('EV-VIB-015610')),
      raw: 1806,
    } as Parameters<typeof allowedNumbers>[0][number];
    const allowed = allowedNumbers([synthetic]);
    expect(allowed.has('18.06')).toBe(true);
    expect(allowed.has('18.1')).toBe(true);
    expect(allowed.has('18')).toBe(true);
    expect(allowed.has('18.0')).toBe(false);
  });

  it('allows raw rpm, time forms, register, and pair differences', () => {
    const a = entry('EV-SPD-015610');
    const b = entry('EV-SPD-015611');
    const allowed = allowedNumbers([a, b]);
    expect(allowed.has('1197')).toBe(true);
    expect(allowed.has('01:56:10')).toBe(true);
    expect(allowed.has('01:56')).toBe(true);
    expect(allowed.has('40003')).toBe(true);
    expect(allowed.has('1')).toBe(true);
  });

  it('allows status word forms, bit, alarm n, and numbers in note text', () => {
    const allowed = allowedNumbers([
      entry('EV-STS-015620-B1'),
      entry('EV-ALM-1'),
      entry('EV-NOTE-2'),
    ]);
    expect(allowed.has('0x3')).toBe(true);
    expect(allowed.has('3')).toBe(true);
    expect(allowed.has('1')).toBe(true);
    expect(allowed.has('2')).toBe(true);
  });
});

describe('extractNumberTokens', () => {
  it('extracts times, hex, thousands, decimals', () => {
    expect(extractNumberTokens('At 01:56:10 I read 39.0 A')).toEqual([
      '01:56:10',
      '39.0',
    ]);
    expect(extractNumberTokens('at 1:56')).toEqual(['01:56']);
    expect(extractNumberTokens('word 0x0003')).toEqual(['0x3']);
    // Regression: leading zeros before a hex letter digit must be stripped too.
    expect(extractNumberTokens('Status 0x000E')).toEqual(['0xe']);
    expect(extractNumberTokens('Status 0x0000')).toEqual(['0x0']);
    expect(extractNumberTokens('1,200 rpm')).toEqual(['1200']);
  });

  it('ignores evidence IDs and extracts glued units', () => {
    expect(extractNumberTokens('see EV-SPD-015610 now')).toEqual([]);
    expect(extractNumberTokens('39A and 1200rpm')).toEqual(['39', '1200']);
  });

  it('reads spelled-out cardinals only before a unit word', () => {
    expect(extractNumberTokens('forty-two seconds')).toEqual(['42']);
    expect(extractNumberTokens('twelve hundred rpm')).toEqual(['1200']);
    expect(extractNumberTokens('one thousand two hundred rpm')).toEqual([
      '1200',
    ]);
    expect(extractNumberTokens('three')).toEqual([]);
    expect(extractNumberTokens('three things')).toEqual([]);
  });
});
