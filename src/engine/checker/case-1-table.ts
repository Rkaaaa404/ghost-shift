import type { EvidenceEntry } from '../../sim';
import {
  H3_ORDER_T,
  curHigh,
  earliest,
  latest,
  tmpHigh,
  torqueLatch,
} from './case-1-rules';
import type { CaseRules } from './case-rules';
import { ruleH1 } from './h1';
import { ruleH2 } from './h2';
import { isH3A, isH3C, ruleH3 } from './h3';

const pick = (...entries: (EvidenceEntry | undefined)[]): EvidenceEntry[] =>
  entries.filter((e): e is EvidenceEntry => e !== undefined);

const firstAlarm = (
  visible: readonly EvidenceEntry[],
  text: string,
): EvidenceEntry | undefined =>
  earliest(visible.filter((e) => e.kind === 'alarm' && e.text === text));

/** Case 1: the jam is the answer; the motor and the bearing are the decoys. */
export const CASE_1_RULES: CaseRules = {
  answer: { id: 'H3-jam', rule: ruleH3 },
  refutations: {
    'H1-motor-thermal': ruleH1,
    'H2-bearing': ruleH2,
  },
  coroner: [
    {
      n: 1,
      id: 'precursor',
      label: 'Precursor: a rattle near the guide rail',
      select: (visible) =>
        pick(
          latest(
            visible.filter(
              (e) => e.kind === 'note' && e.t >= 0 && e.t <= H3_ORDER_T,
            ),
          ),
        ),
    },
    {
      n: 2,
      id: 'normal-before-drop',
      label: 'The belt still runs at normal speed',
      select: (visible) => pick(latest(visible.filter(isH3C))),
      pinnedKey: 'H3-c',
    },
    {
      n: 3,
      id: 'belt-slows',
      label: 'The belt slows: the jam begins',
      select: (visible) => pick(earliest(visible.filter(isH3A))),
      pinnedKey: 'H3-a',
    },
    {
      n: 4,
      id: 'drive-strains',
      label:
        'The drive strains; the torque warning latches and is never acknowledged',
      select: (visible) =>
        pick(
          earliest(visible.filter(torqueLatch)),
          firstAlarm(visible, 'TORQUE WARNING'),
          earliest(visible.filter((e) => curHigh(e) && e.t >= H3_ORDER_T)),
        ),
      pinnedKey: 'H3-b',
    },
    {
      n: 5,
      id: 'winding-heats',
      label: 'The winding heats under stall current',
      select: (visible) => pick(earliest(visible.filter(tmpHigh))),
    },
    {
      n: 6,
      id: 'trip',
      label: 'Thermal trip and E-stop stop the line',
      select: (visible) => {
        const tripT = earliest(
          visible.filter((e) => e.kind === 'status-change' && e.bit === 2),
        )?.t;
        const tripChanges =
          tripT === undefined
            ? []
            : visible.filter(
                (e) =>
                  e.kind === 'status-change' &&
                  e.t === tripT &&
                  (e.bit === 2 || e.bit === 3 || e.bit === 0),
              );
        return [
          ...tripChanges,
          ...pick(
            firstAlarm(visible, 'MOTOR OVERTEMP TRIP'),
            firstAlarm(visible, 'E-STOP'),
          ),
        ];
      },
    },
  ],
};
