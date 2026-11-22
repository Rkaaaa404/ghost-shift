import { describe, expect, it } from 'vitest';
import {
  applyActions,
  caseDataFor,
  readyState,
  OBSERVE,
} from '../test-support/arbitraries';
import type { Action } from './actions';
import {
  currentReport,
  effectiveOffline,
  effectiveResult,
  canPlay,
  hiddenPinCount,
  knownEnd,
  shownReport,
  shownTestimony,
  verdictContext,
  visibleAlarmTicks,
  visiblePins,
} from './selectors';
import type { UiState } from './state';

const data = caseDataFor();
const index = data.index;

const at = (cursor: number, ...actions: Action[]): UiState =>
  applyActions(readyState(data, { cursor, maxVisited: cursor }), ...actions);

const pins = (...ids: string[]): Action[] =>
  ids.map((id) => ({ type: 'pin', id }));

const accuse = (
  s: UiState,
  h: 'H1-motor-thermal' | 'H2-bearing' | 'H3-jam',
): UiState =>
  applyActions(
    s,
    { type: 'hypothesisSelected', hypothesis: h },
    { type: 'accused' },
  );

describe('visible and hidden pins', () => {
  it('sorts Visible_Pins by time, then ID', () => {
    const s = at(
      380,
      ...pins('EV-STS-015620-B1', 'EV-ALM-1', 'EV-SPD-015611', 'EV-NOTE-1'),
    );
    expect(visiblePins(s, index)).toEqual([
      'EV-NOTE-1',
      'EV-SPD-015611',
      'EV-ALM-1',
      'EV-STS-015620-B1',
    ]);
    expect(hiddenPinCount(s, index)).toBe(0);
  });

  it('moves pins from visible to hidden in the same update as the cursor', () => {
    const s = at(380, ...pins('EV-SPD-015611', 'EV-STS-015620-B1'), {
      type: 'cursorSet',
      t: 375,
    });
    expect(visiblePins(s, index)).toEqual(['EV-SPD-015611']);
    expect(hiddenPinCount(s, index)).toBe(1);
  });
});

describe('verdict selectors', () => {
  it('is hidden while the cursor is before the Accusation_Cursor', () => {
    const accused = accuse(at(660), 'H1-motor-thermal');
    expect(effectiveResult(accused)?.result.cursor).toBe(660);
    expect(verdictContext(accused)).toEqual({
      hypothesis: 'H1-motor-thermal',
      verdict: 'contradicted',
      accusationCursor: 660,
    });
    const earlier = applyActions(accused, { type: 'cursorSet', t: 400 });
    expect(effectiveResult(earlier)).toBeNull();
    expect(verdictContext(earlier)).toBeNull();
    expect(effectiveResult(at(660))).toBeNull();
  });
});

describe('shownReport', () => {
  it('is null after a contradicted verdict until Reveal', () => {
    const accused = accuse(at(660), 'H1-motor-thermal');
    expect(shownReport(accused)).toBeNull();
    expect(currentReport(accused)).toBeNull();
    const revealed = applyActions(accused, { type: 'revealRequested' });
    expect(shownReport(revealed)?.path).toBe('reveal');
  });

  it('is the supported report, hidden while the cursor is earlier', () => {
    const supported = accuse(
      at(380, ...pins('EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1')),
      'H3-jam',
    );
    expect(shownReport(supported)?.path).toBe('supported');
    const earlier = applyActions(supported, { type: 'cursorSet', t: 300 });
    expect(shownReport(earlier)).toBeNull();
    expect(currentReport(earlier)?.cursor).toBe(380);
  });

  it('drops a revealed report when a new accusation replaces the result', () => {
    const revealed = applyActions(accuse(at(660), 'H1-motor-thermal'), {
      type: 'revealRequested',
    });
    const again = accuse(revealed, 'H2-bearing');
    expect(again.revealed).toBeNull();
    expect(shownReport(again)).toBeNull();
  });
});

describe('shownTestimony', () => {
  it('replaces a record from a later time with a placeholder that carries nothing from it', () => {
    const s = at(
      660,
      {
        type: 'questionSent',
        seq: 1,
        witness: 'belt',
        cursor: 660,
        question: OBSERVE,
      },
      {
        type: 'narrationReceived',
        seq: 1,
        body: { kind: 'silent', witness: 'belt', cursor: 660 },
        live: 'skipped',
      },
    );
    const shown = shownTestimony(s, 'belt');
    expect(shown).toHaveLength(1);
    expect(shown[0]?.hidden).toBe(false);
    expect(shownTestimony(s, 'drive')).toEqual([]);

    const earlier = applyActions(s, { type: 'cursorSet', t: 300 });
    expect(shownTestimony(earlier, 'belt')).toEqual([{ hidden: true, seq: 1 }]);
    const back = applyActions(earlier, { type: 'cursorSet', t: 660 });
    expect(shownTestimony(back, 'belt')[0]?.hidden).toBe(false);
  });
});

describe('effectiveOffline', () => {
  it('is true unless the endpoint is known to be available and the switch is off', () => {
    expect(effectiveOffline(at(660))).toBe(true);
    const online = at(660, { type: 'probeFinished', available: true });
    expect(effectiveOffline(online)).toBe(false);
    expect(
      effectiveOffline(applyActions(online, { type: 'seanceToggled' })),
    ).toBe(true);
    expect(
      effectiveOffline(at(660, { type: 'probeFinished', available: false })),
    ).toBe(true);
  });
});

describe('playback selectors (R3 to R5, 7.7)', () => {
  it('knownEnd is maxVisited and canPlay is false only at 900', () => {
    const s = readyState(data, { cursor: 300, maxVisited: 720 });
    expect(knownEnd(s)).toBe(720);
    expect(canPlay(at(899))).toBe(true);
    expect(canPlay(at(900))).toBe(false);
  });

  it('groups the visible alarms by time, in order', () => {
    expect(visibleAlarmTicks(index, 379)).toEqual([]);
    const at380 = visibleAlarmTicks(index, 380);
    expect(at380.map((g) => [g.t, g.entries.map((e) => e.id)])).toEqual([
      [380, ['EV-ALM-1']],
    ]);
    const at605 = visibleAlarmTicks(index, 605);
    expect(at605.map((g) => [g.t, g.entries.map((e) => e.id)])).toEqual([
      [380, ['EV-ALM-1']],
      [605, ['EV-ALM-2', 'EV-ALM-3']],
    ]);
  });
});
