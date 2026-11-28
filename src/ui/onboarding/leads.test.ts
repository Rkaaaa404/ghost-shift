import { describe, expect, it } from 'vitest';
import type { Action } from '../state/actions';
import { createInitialState } from '../state/state';
import type { UiState } from '../state/state';
import {
  applyActions,
  caseDataFor,
  readyState,
} from '../test-support/arbitraries';
import { latchLeads, leadSatisfied, openLead } from './leads';

const data = caseDataFor();
const index = data.index;

/** The case as the player first sees it: loaded at the start cursor (660). */
const loaded = (): UiState =>
  applyActions(
    createInitialState({ seanceOffline: false }),
    { type: 'coldOpenDismissed' },
    { type: 'loadSucceeded', data },
  );

/** The loaded case, moved to `cursor` with `actions` applied after. */
const at = (cursor: number, ...actions: Action[]): UiState =>
  applyActions(loaded(), { type: 'cursorSet', t: cursor }, ...actions);

const pins = (...ids: string[]): Action[] =>
  ids.map((id) => ({ type: 'pin', id }));

const motorHeat: Action[] = [
  { type: 'hypothesisSelected', hypothesis: 'H1-motor-thermal' },
  { type: 'accused' },
];
const jam: Action[] = [
  { type: 'hypothesisSelected', hypothesis: 'H3-jam' },
  { type: 'accused' },
];

describe('leadSatisfied (8.2)', () => {
  it('Lead 1 holds after a motor-heat result at its Cursor', () => {
    expect(leadSatisfied(1, at(660, ...motorHeat), index)).toBe(true);
  });

  it('Lead 1 does not hold after a jam result', () => {
    expect(leadSatisfied(1, at(660, ...jam), index)).toBe(false);
  });

  it('Lead 1 does not hold while the result is later than the Cursor', () => {
    expect(
      leadSatisfied(1, at(660, ...motorHeat, { type: 'cursorSet', t: 300 }), index),
    ).toBe(false);
  });

  it('Lead 2 holds at Cursor 300 when the first alarm (380) was seen', () => {
    expect(leadSatisfied(2, at(300), index)).toBe(true);
  });

  it('Lead 2 does not hold at the alarm itself or at the end', () => {
    expect(leadSatisfied(2, at(380), index)).toBe(false);
    expect(leadSatisfied(2, at(660), index)).toBe(false);
  });

  it('Lead 2 does not hold at 300 before any alarm was seen', () => {
    const early = readyState(data, { cursor: 300, maxVisited: 300 });
    expect(early.seenAlarmT).toBeNull();
    expect(leadSatisfied(2, early, index)).toBe(false);
  });

  it('Lead 3 holds for the three example pins at 380', () => {
    const state = at(380, ...pins('EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'));
    expect(leadSatisfied(3, state, index)).toBe(true);
  });

  it('Lead 3 does not hold for two of the three pins', () => {
    const state = at(380, ...pins('EV-SPD-015610', 'EV-SPD-015611'));
    expect(leadSatisfied(3, state, index)).toBe(false);
  });

  it('Lead 4 holds after a non-motor result', () => {
    expect(leadSatisfied(4, at(660, ...jam), index)).toBe(true);
  });

  it('Lead 4 does not hold after the motor-heat result', () => {
    expect(leadSatisfied(4, at(660, ...motorHeat), index)).toBe(false);
  });
});

describe('openLead (8.3)', () => {
  it('is the lowest Lead not done', () => {
    expect(openLead([])).toBe(1);
    expect(openLead([1])).toBe(2);
    expect(openLead([1, 3])).toBe(2);
    expect(openLead([2])).toBe(1);
  });

  it('is null when all four are done', () => {
    expect(openLead([1, 2, 3, 4])).toBeNull();
  });
});

describe('latchLeads (8.3, 8.4)', () => {
  it('latches a satisfied Lead into leadsDone, in order', () => {
    const state = at(660, ...jam);
    expect(latchLeads(state, index).leadsDone).toEqual([4]);
  });

  it('returns the same object when nothing new latches', () => {
    const state = at(660, ...jam);
    const latched = latchLeads(state, index);
    expect(latchLeads(latched, index)).toBe(latched);
  });

  it('does nothing without an index', () => {
    const state = at(660, ...jam);
    expect(latchLeads(state, null)).toBe(state);
  });

  it('leaves seenAlarmT null while no alarm is at or before the Cursor', () => {
    const state = applyActions(
      readyState(data, { cursor: 300, maxVisited: 300 }),
      { type: 'cursorSet', t: 300 },
    );
    expect(latchLeads(state, index).seenAlarmT).toBeNull();
  });
});
