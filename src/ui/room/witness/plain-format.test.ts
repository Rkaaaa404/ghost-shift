import { describe, expect, it } from 'vitest';
import { caseDataFor } from '../../test-support/arbitraries';
import { plainRange, plainReading, plainValue } from './plain-format';

const data = caseDataFor();

function raw(code: 'SPD' | 'CUR' | 'TMP' | 'VIB', t: number): number {
  const s = data.index.sampleAt(code, t);
  if (s === undefined) throw new Error(`no ${code} sample at ${t}`);
  return s.raw;
}

describe('plainValue (D19)', () => {
  it('groups thousands with a comma', () => {
    expect(plainValue('SPD', 1197)).toBe('1,197');
    expect(plainValue('SPD', 1500)).toBe('1,500');
    expect(plainValue('SPD', 0)).toBe('0');
  });

  it('leaves values under 1,000 alone', () => {
    expect(plainValue('SPD', 999)).toBe('999');
    expect(plainValue('SPD', 100)).toBe('100');
  });

  it('keeps the decimals of scaled signals', () => {
    expect(plainValue('CUR', 123)).toBe('12.3');
    expect(plainValue('VIB', 205)).toBe('2.05');
    expect(plainValue('TMP', 650)).toBe('65.0');
  });
});

describe('plainRange (9.3)', () => {
  it('reads the normal band of each signal', () => {
    expect(plainRange('SPD')).toBe('Normal: 1,150–1,250 rpm');
    expect(plainRange('CUR')).toBe('Normal: 10.0–14.0 A');
    expect(plainRange('TMP')).toBe('Normal: 63.0–67.0 °C');
    expect(plainRange('VIB')).toBe('Normal: 1.80–2.40 mm/s RMS');
  });
});

describe('plainReading (9.2, 9.11)', () => {
  it('says normal for a value inside the band', () => {
    expect(plainReading('SPD', 1197)).toBe('Belt: 1,197 rpm, normal');
    expect(plainReading('SPD', 1150)).toBe('Belt: 1,150 rpm, normal');
    expect(plainReading('SPD', 1250)).toBe('Belt: 1,250 rpm, normal');
  });

  it('says above or below normal outside it', () => {
    expect(plainReading('SPD', 1251)).toBe('Belt: 1,251 rpm, above normal');
    expect(plainReading('SPD', 1149)).toBe('Belt: 1,149 rpm, below normal');
  });

  it('matches the case at 370 (normal) and 371 (below normal)', () => {
    expect(plainReading('SPD', raw('SPD', 370))).toMatch(
      /^Belt: .+ rpm, normal$/,
    );
    expect(plainReading('SPD', raw('SPD', 371))).toMatch(
      /^Belt: .+ rpm, below normal$/,
    );
  });
});
