import type { CaseNote } from '../../../sim/scenario/types';

export const CASE_1_NOTES: readonly CaseNote[] = [
  {
    n: 1,
    t: -129000,
    witness: 'day-shift',
    text: 'Motor running warm, replaced fan cover — monitor.',
  },
  {
    n: 2,
    t: 340,
    witness: 'night-watch',
    text: 'rattle near line 3 guide rail.',
  },
  {
    n: 3,
    t: 660,
    witness: 'night-watch',
    text: 'Line 3 down. Overtemp trip. Motor again?',
  },
];
