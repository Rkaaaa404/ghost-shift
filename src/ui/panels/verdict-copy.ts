import { CASE_1_BANDS } from '../../data/cases/case-1/scenario';
import { wallClock } from '../../engine';
import type { CheckerResult, H3Condition } from '../../engine';
import type { LedgerIndex } from '../data/ledger-index';

/**
 * Fixed verdict texts (design: Verdict wording table). Each restates only the
 * checker rule that fired; none names another hypothesis (14.5).
 */
export const VERDICT_TEXT = {
  h1Contradicted: 'This evidence changed before the winding temperature rose.',
  h1ContradictedInBand:
    'This evidence changed while the winding temperature was still inside its normal band.',
  h2Trend: 'The 8-hour vibration trend stayed inside its normal band.',
  h2Speed: 'The belt speed fell by more than 400 rpm within 10 seconds.',
  h3Supported:
    'Your pins show a normal belt speed, then a belt-speed drop and a drive-current rise or torque warning.',
  h3Insufficient: 'The pinned evidence is not enough yet.',
  otherSupported: 'The checker supports this accusation.',
  h3Contradicted: 'The checker contradicts this accusation.',
  insufficient: (time: string): string =>
    `Not enough visible evidence at ${time} to rule on this accusation.`,
} as const;

/** H3 hints in the order a, b, c: the kind of evidence needed, with no time, number or ID (14.6). */
export const HINT_TEXT: Readonly<Record<H3Condition, string>> = {
  'H3-a': 'Missing: a belt-speed reading below its normal band.',
  'H3-b':
    'Missing: a drive-current reading above its normal band, or the torque-warning bit.',
  'H3-c':
    'Missing: a belt-speed reading still inside its normal band, from before it slowed.',
};

/** True when a winding-temperature sample above its band exists at or before the cursor (U10). */
export function highTmpVisible(index: LedgerIndex, cursor: number): boolean {
  const hi = CASE_1_BANDS.TMP[1];
  const samples = index.samples.TMP;
  const last = Math.min(cursor, samples.length - 1);
  for (let t = 0; t <= last; t += 1) {
    const s = samples[t];
    if (s !== undefined && s.raw > hi) return true;
  }
  return false;
}

/**
 * The fixed lines for a result. Only the verdict's own rule decides the text;
 * the H1 variant depends on what was visible at the Accusation_Cursor only.
 */
export function verdictLines(
  result: CheckerResult,
  index: LedgerIndex,
): readonly string[] {
  const { hypothesis, verdict, cursor } = result;
  if (verdict === 'insufficient') {
    return hypothesis === 'H3-jam'
      ? [VERDICT_TEXT.h3Insufficient]
      : [VERDICT_TEXT.insufficient(wallClock(cursor))];
  }
  if (verdict === 'supported') {
    return [
      hypothesis === 'H3-jam'
        ? VERDICT_TEXT.h3Supported
        : VERDICT_TEXT.otherSupported,
    ];
  }
  switch (hypothesis) {
    case 'H1-motor-thermal':
      return [
        highTmpVisible(index, cursor)
          ? VERDICT_TEXT.h1Contradicted
          : VERDICT_TEXT.h1ContradictedInBand,
      ];
    case 'H2-bearing': {
      const lines: string[] = [];
      if (result.contradictingIds.some((id) => id.startsWith('EV-TRD-'))) {
        lines.push(VERDICT_TEXT.h2Trend);
      }
      if (result.contradictingIds.some((id) => id.startsWith('EV-SPD-'))) {
        lines.push(VERDICT_TEXT.h2Speed);
      }
      return lines;
    }
    case 'H3-jam':
      return [VERDICT_TEXT.h3Contradicted];
  }
}
