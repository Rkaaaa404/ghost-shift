import { describe, expect, it } from 'vitest';
import {
  POLL_MS,
  SCAN_MS,
  WINDOW_START_WALL_S,
  hhmm,
  hhmmss,
  msToT,
} from './clock';

describe('clock', () => {
  it('exports the fixed constants', () => {
    expect(SCAN_MS).toBe(100);
    expect(POLL_MS).toBe(1000);
    expect(WINDOW_START_WALL_S).toBe(6600);
  });

  it('msToT floors to whole seconds', () => {
    expect(msToT(380800)).toBe(380);
    expect(msToT(-1)).toBe(-1);
    expect(msToT(-1000)).toBe(-1);
  });

  it('formats wall-clock labels', () => {
    expect(hhmmss(370)).toBe('015610');
    expect(hhmmss(380)).toBe('015620');
    expect(hhmmss(605)).toBe('020005');
    expect(hhmmss(-129000)).toBe('140000');
    expect(hhmm(-28800)).toBe('1750');
    expect(hhmm(-60)).toBe('0149');
  });
});
