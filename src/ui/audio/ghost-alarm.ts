import type { Verdict } from '../../engine';
import type { AlarmLevel } from '../scene-model';

/**
 * The ghost level (night-atmosphere D10). Pure: no React, no clock. A wrong
 * accusation adds one step up to 3; a supported verdict clears the level.
 */

const MAX_LEVEL = 3;

export function nextAlarmLevel(level: AlarmLevel, verdict: Verdict): AlarmLevel {
  if (verdict === 'supported') return 0;
  return Math.min(MAX_LEVEL, level + 1) as AlarmLevel;
}

/** The level on a fresh mount: the accusation count, capped at 3, or 0 after a supported verdict. */
export function initialAlarmLevel(
  accusationCount: number,
  verdict: Verdict | null,
): AlarmLevel {
  if (verdict === null || verdict === 'supported') return 0;
  return Math.min(MAX_LEVEL, Math.max(0, accusationCount)) as AlarmLevel;
}
