import { describe, expect, it } from 'vitest';
import { initialAlarmLevel, nextAlarmLevel } from './ghost-alarm';

describe('nextAlarmLevel (night-atmosphere 7.1)', () => {
  it('climbs one step per wrong verdict and stops at 3', () => {
    expect(nextAlarmLevel(0, 'contradicted')).toBe(1);
    expect(nextAlarmLevel(1, 'contradicted')).toBe(2);
    expect(nextAlarmLevel(2, 'contradicted')).toBe(3);
    expect(nextAlarmLevel(3, 'contradicted')).toBe(3);
  });

  it('counts an insufficient verdict like a contradicted one', () => {
    expect(nextAlarmLevel(0, 'insufficient')).toBe(1);
    expect(nextAlarmLevel(3, 'insufficient')).toBe(3);
  });

  it('resets to 0 on a supported verdict from any level', () => {
    for (const level of [0, 1, 2, 3] as const) {
      expect(nextAlarmLevel(level, 'supported')).toBe(0);
    }
  });
});

describe('initialAlarmLevel (night-atmosphere 7.8)', () => {
  it('starts at 0 with no verdict', () => {
    expect(initialAlarmLevel(0, null)).toBe(0);
  });

  it('starts at the accusation count, capped at 3', () => {
    expect(initialAlarmLevel(5, 'contradicted')).toBe(3);
    expect(initialAlarmLevel(2, 'insufficient')).toBe(2);
  });

  it('starts at 0 after a supported verdict', () => {
    expect(initialAlarmLevel(2, 'supported')).toBe(0);
  });
});
