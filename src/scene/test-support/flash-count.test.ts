import { describe, expect, it } from 'vitest';
import { countFlashes } from './flash-count';

const HZ = 60;
const seconds = (s: number): number[] =>
  Array.from({ length: Math.round(s * HZ) }, (_, i) => i / HZ);

describe('countFlashes', () => {
  it('counts a 0.85 to 1.0 sweep as no flash (darker state at or above 0.80)', () => {
    const series = seconds(10).map(
      (t) => 0.925 + 0.075 * Math.sin(2 * Math.PI * 0.5 * t),
    );
    expect(countFlashes(series, HZ)).toBe(0);
  });

  it('counts one 1 to 0 ramp as no flash', () => {
    const series = [
      ...Array(30).fill(1),
      ...Array.from({ length: 18 }, (_, i) => 1 - i / 17),
      ...Array(30).fill(0),
    ];
    expect(countFlashes(series, HZ)).toBe(0);
  });

  it('counts a 0/1 square wave at 4 Hz as at least 3 flashes', () => {
    const series = seconds(3).map((t) => (Math.floor(t * 8) % 2 === 0 ? 1 : 0));
    expect(countFlashes(series, HZ)).toBeGreaterThanOrEqual(3);
  });

  it('counts a 1.0 to 0.82 dip as no flash', () => {
    const series = [
      ...Array(60).fill(1),
      ...Array(7).fill(0.82),
      ...Array(60).fill(1),
    ];
    expect(countFlashes(series, HZ)).toBe(0);
  });

  it('counts one dip and recovery below 0.80 as one flash', () => {
    const series = [
      ...Array(30).fill(1),
      ...Array(6).fill(0.1),
      ...Array(30).fill(1),
    ];
    expect(countFlashes(series, HZ)).toBe(1);
  });

  it('ignores wiggles under 0.10 and handles an empty series', () => {
    const wiggle = seconds(2).map((t) => 0.5 + 0.04 * Math.sin(40 * t));
    expect(countFlashes(wiggle, HZ)).toBe(0);
    expect(countFlashes([], HZ)).toBe(0);
  });
});
