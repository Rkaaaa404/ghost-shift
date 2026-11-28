import { describe, expect, it } from 'vitest';
import { BAD_PINS_MESSAGE, wallClock } from '../../engine';
import type { Narration } from '../../engine';
import type { EvidenceId } from '../../sim';
import { MAX_PINS } from '../constants';
import type { CaseData } from '../data/load-case';
import {
  applyActions,
  caseDataFor,
  readyState,
  OBSERVE,
} from '../test-support/arbitraries';
import { defaultLedger, truncated } from '../test-support/ledgers';
import type { Action } from './actions';
import { reducer } from './reducer';
import { createInitialState } from './state';
import type { GuideState, GuideStep, QuestionLabel, UiState } from './state';
import { foremanNoteFor } from '../onboarding/guide';
import { copy } from '../copy';
import { roomAskDecision } from '../room/room-ask';
import { shownConversation, visiblePins } from './selectors';

const data = caseDataFor();
const index = data.index;

const at = (cursor: number, ...actions: Action[]): UiState =>
  applyActions(readyState(data, { cursor, maxVisited: cursor }), ...actions);

const pins = (...ids: string[]): Action[] =>
  ids.map((id) => ({ type: 'pin', id }));

const belt = (cursor: number): Narration => ({
  kind: 'silent',
  witness: 'belt',
  cursor,
});

describe('before the case is loaded', () => {
  it('ignores every action that needs the case', () => {
    const initial = createInitialState({ seanceOffline: false });
    const actions: Action[] = [
      { type: 'cursorSet', t: 10 },
      { type: 'cursorStepped', delta: 5 },
      { type: 'previousEvent' },
      { type: 'eventJump', t: 1 },
      { type: 'pin', id: 'EV-SPD-015610' },
      { type: 'unpin', id: 'EV-SPD-015610' },
      { type: 'pinsCleared' },
      {
        type: 'questionSent',
        seq: 1,
        witness: 'belt',
        cursor: 660,
        question: OBSERVE,
      },
      { type: 'accused' },
      { type: 'revealRequested' },
      { type: 'detailOpened', id: 'EV-SPD-015610' },
    ];
    for (const a of actions) expect(reducer(initial, a)).toBe(initial);
  });

  it('moves through the load states', () => {
    const s0 = createInitialState({ seanceOffline: true });
    expect(s0.seanceOffline).toBe(true);
    expect(s0.cursor).toBe(660);
    expect(s0.maxVisited).toBe(660);
    expect(s0.selectedWitness).toBe('drive');
    expect(s0.endpoint).toBe('unknown');
    expect(s0.seq).toBe(0);
    const failed = reducer(s0, { type: 'loadFailed' });
    expect(failed.load.status).toBe('error');
    expect(reducer(failed, { type: 'retryRequested' }).load.status).toBe(
      'loading',
    );
    expect(reducer(s0, { type: 'loadSucceeded', data }).load.status).toBe(
      'ready',
    );
    expect(reducer(s0, { type: 'coldOpenDismissed' }).coldOpenDismissed).toBe(
      true,
    );
  });
});

describe('cursor actions', () => {
  it('clamps and rounds, and returns the same object when nothing changes', () => {
    expect(at(660, { type: 'cursorSet', t: -5 }).cursor).toBe(0);
    expect(at(660, { type: 'cursorSet', t: 5000 }).cursor).toBe(900);
    expect(at(660, { type: 'cursorSet', t: 12.6 }).cursor).toBe(13);
    const s = at(660);
    expect(reducer(s, { type: 'cursorSet', t: 660 })).toBe(s);
    expect(reducer(s, { type: 'cursorSet', t: 660.2 })).toBe(s);
    expect(reducer(s, { type: 'cursorSet', t: Number.NaN })).toBe(s);
    expect(reducer(s, { type: 'cursorStepped', delta: 0 })).toBe(s);
  });

  it('steps by a delta and clamps at the ends', () => {
    expect(at(660, { type: 'cursorStepped', delta: -1 }).cursor).toBe(659);
    expect(at(2, { type: 'cursorStepped', delta: -10 }).cursor).toBe(0);
    expect(at(895, { type: 'cursorStepped', delta: 10 }).cursor).toBe(900);
  });

  it('tracks the highest cursor visited', () => {
    const s = at(
      660,
      { type: 'cursorSet', t: 800 },
      { type: 'cursorSet', t: 100 },
    );
    expect(s.cursor).toBe(100);
    expect(s.maxVisited).toBe(800);
  });

  it('jumps to the previous event and does nothing before the first', () => {
    expect(at(380, { type: 'previousEvent' }).cursor).toBe(340);
    const first = at(340);
    expect(reducer(first, { type: 'previousEvent' })).toBe(first);
    expect(index.previousEventT(340)).toBeNull();
  });

  it('never jumps forward to an event', () => {
    const s = at(380);
    expect(reducer(s, { type: 'eventJump', t: 605 })).toBe(s);
    expect(reducer(s, { type: 'eventJump', t: 340 }).cursor).toBe(340);
    expect(reducer(s, { type: 'eventJump', t: 380 })).toBe(s);
  });
});

describe('pinning', () => {
  it('pins a known entry that is visible, once', () => {
    const s = at(380, ...pins('EV-SPD-015611', 'EV-SPD-015611'));
    expect(s.pinSet).toEqual(['EV-SPD-015611']);
  });

  it('ignores unknown and future IDs', () => {
    const s = at(380);
    expect(reducer(s, { type: 'pin', id: 'EV-NOPE-1' })).toBe(s);
    expect(reducer(s, { type: 'pin', id: 'EV-CUR-015621' })).toBe(s);
    expect(reducer(s, { type: 'pin', id: '' })).toBe(s);
  });

  it('stops at 64 pins', () => {
    const ids = defaultLedger()
      .visibleAt(900)
      .slice(0, MAX_PINS + 6)
      .map((e) => e.id);
    const s = at(900, ...pins(...ids));
    expect(s.pinSet).toHaveLength(MAX_PINS);
    expect(s.pinSet).toEqual(ids.slice(0, MAX_PINS));
  });

  it('unpins a visible pin and ignores anything else', () => {
    const s = at(380, ...pins('EV-SPD-015611'));
    expect(reducer(s, { type: 'unpin', id: 'EV-SPD-015611' }).pinSet).toEqual(
      [],
    );
    expect(reducer(s, { type: 'unpin', id: 'EV-CUR-015621' })).toBe(s);
  });

  it('refuses to unpin a hidden pin', () => {
    const hidden = at(380, ...pins('EV-STS-015620-B1'), {
      type: 'cursorSet',
      t: 370,
    });
    expect(reducer(hidden, { type: 'unpin', id: 'EV-STS-015620-B1' })).toBe(
      hidden,
    );
  });

  it('keeps a hidden pin when the cursor moves earlier, and announces it without ID or summary', () => {
    const s = at(380, ...pins('EV-STS-015620-B1'), {
      type: 'cursorSet',
      t: 370,
    });
    expect(s.pinSet).toEqual(['EV-STS-015620-B1']);
    expect(visiblePins(s, index)).toEqual([]);
    expect(s.announce.polite?.text).toBe(
      '1 pin(s) hidden: later than 01:56:10',
    );
    const back = applyActions(s, { type: 'cursorSet', t: 380 });
    expect(visiblePins(back, index)).toEqual(['EV-STS-015620-B1']);
  });

  it('announces only when the hidden count changes to a non-zero number', () => {
    const s = at(380, ...pins('EV-STS-015620-B1'), {
      type: 'cursorSet',
      t: 370,
    });
    const seq = s.announce.polite?.seq;
    const same = applyActions(s, { type: 'cursorSet', t: 360 });
    expect(same.announce.polite?.seq).toBe(seq);
    const none = applyActions(s, { type: 'cursorSet', t: 380 });
    expect(none.announce.polite?.seq).toBe(seq);
  });

  it('clears every pin, hidden ones included', () => {
    const s = at(380, ...pins('EV-STS-015620-B1'), {
      type: 'cursorSet',
      t: 370,
    });
    expect(reducer(s, { type: 'pinsCleared' }).pinSet).toEqual([]);
  });
});

describe('questions and testimony', () => {
  it('drops a reply whose question is no longer pending', () => {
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
        type: 'questionSent',
        seq: 2,
        witness: 'belt',
        cursor: 660,
        question: OBSERVE,
      },
    );
    const stale = reducer(s, {
      type: 'narrationReceived',
      seq: 1,
      body: belt(660),
      live: 'skipped',
    });
    expect(stale.testimony).toEqual([]);
    expect(stale.pending?.seq).toBe(2);
    expect(stale.announce.polite).toBeNull();
  });

  it('records and announces the pending reply', () => {
    const s = at(
      660,
      {
        type: 'questionSent',
        seq: 1,
        witness: 'belt',
        cursor: 660,
        question: OBSERVE,
      },
      { type: 'narrationReceived', seq: 1, body: belt(660), live: 'skipped' },
    );
    expect(s.pending).toBeNull();
    expect(s.testimony).toHaveLength(1);
    expect(s.testimony[0]).toMatchObject({ witness: 'belt', cursor: 660 });
    expect(s.announce.polite?.text).toBe(
      'The Belt has nothing to say at 02:01:00.',
    );
  });

  it('announces a no-answer reply', () => {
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
        body: { kind: 'no-answer' },
        live: 'skipped',
      },
    );
    expect(s.announce.polite?.text).toBe('The witness does not answer.');
  });

  it('does not announce a reply that belongs to a later time than the cursor', () => {
    const s = at(
      660,
      {
        type: 'questionSent',
        seq: 1,
        witness: 'belt',
        cursor: 660,
        question: OBSERVE,
      },
      { type: 'cursorSet', t: 300 },
      { type: 'narrationReceived', seq: 1, body: belt(660), live: 'skipped' },
    );
    expect(s.testimony).toHaveLength(1);
    expect(s.announce.polite).toBeNull();
  });

  it('clears live-region messages made at a later time when the cursor moves before them (20.1)', () => {
    const asked = at(
      660,
      {
        type: 'questionSent',
        seq: 1,
        witness: 'belt',
        cursor: 660,
        question: OBSERVE,
      },
      { type: 'narrationReceived', seq: 1, body: belt(660), live: 'skipped' },
      { type: 'hypothesisSelected', hypothesis: 'H3-jam' },
      { type: 'accused' },
    );
    expect(asked.announce.polite).not.toBeNull();
    expect(asked.announce.verdict).not.toBeNull();
    const sameTime = applyActions(asked, { type: 'cursorSet', t: 661 });
    expect(sameTime.announce.polite).not.toBeNull();
    const earlier = applyActions(asked, { type: 'cursorSet', t: 370 });
    expect(earlier.announce.polite).toBeNull();
    expect(earlier.announce.verdict).toBeNull();
  });

  it('keeps the newest twenty records per witness, newest first', () => {
    let s = at(660);
    for (let seq = 1; seq <= 21; seq += 1) {
      s = applyActions(
        s,
        {
          type: 'questionSent',
          seq,
          witness: 'belt',
          cursor: 660,
          question: OBSERVE,
        },
        { type: 'narrationReceived', seq, body: belt(660), live: 'skipped' },
      );
    }
    expect(s.testimony.map((r) => r.seq)).toEqual(
      Array.from({ length: 20 }, (_, i) => 21 - i),
    );
  });

  it('turns the endpoint off after two consecutive failures, and an ok resets the count', () => {
    const failed = (s: UiState, seq: number): UiState =>
      applyActions(
        s,
        {
          type: 'questionSent',
          seq,
          witness: 'belt',
          cursor: 660,
          question: OBSERVE,
        },
        { type: 'narrationReceived', seq, body: belt(660), live: 'failed' },
      );
    const ok = (s: UiState, seq: number): UiState =>
      applyActions(
        s,
        {
          type: 'questionSent',
          seq,
          witness: 'belt',
          cursor: 660,
          question: OBSERVE,
        },
        { type: 'narrationReceived', seq, body: belt(660), live: 'ok' },
      );
    const online = at(660, { type: 'probeFinished', available: true });
    expect(online.endpoint).toBe('available');
    const one = failed(online, 1);
    expect(one.consecutiveFailures).toBe(1);
    expect(one.endpoint).toBe('available');
    expect(failed(one, 2).endpoint).toBe('unavailable');
    const reset = ok(one, 2);
    expect(reset.consecutiveFailures).toBe(0);
    expect(failed(reset, 3).endpoint).toBe('available');
  });

  it('counts failures even for a reply that is dropped', () => {
    const s = at(
      660,
      {
        type: 'questionSent',
        seq: 2,
        witness: 'belt',
        cursor: 660,
        question: OBSERVE,
      },
      { type: 'narrationReceived', seq: 1, body: belt(660), live: 'failed' },
    );
    expect(s.consecutiveFailures).toBe(1);
    expect(s.testimony).toEqual([]);
  });

  it('leaves the count alone for skipped and aborted outcomes', () => {
    const s = at(
      660,
      {
        type: 'questionSent',
        seq: 1,
        witness: 'belt',
        cursor: 660,
        question: OBSERVE,
      },
      { type: 'narrationReceived', seq: 1, body: belt(660), live: 'aborted' },
    );
    expect(s.consecutiveFailures).toBe(0);
  });

  it('tracks the probe and the séance switch', () => {
    const s = at(
      660,
      { type: 'probeStarted' },
      { type: 'probeFinished', available: false },
    );
    expect(s.probeStarted).toBe(true);
    expect(s.endpoint).toBe('unavailable');
    expect(reducer(s, { type: 'seanceToggled' }).seanceOffline).toBe(true);
  });
});

describe('accusation, reveal and hints', () => {
  const accuse = (
    cursor: number,
    h: 'H1-motor-thermal' | 'H2-bearing' | 'H3-jam',
    ...pre: Action[]
  ): UiState =>
    at(
      cursor,
      ...pre,
      { type: 'hypothesisSelected', hypothesis: h },
      { type: 'accused' },
    );

  it('ignores an accusation with no hypothesis selected', () => {
    const s = at(660);
    expect(reducer(s, { type: 'accused' })).toBe(s);
  });

  it('14.12: at 660 with no pins, H1 is contradicted by three entries', () => {
    const s = accuse(660, 'H1-motor-thermal');
    expect(s.current?.result.verdict).toBe('contradicted');
    expect(s.current?.result.contradictingIds).toEqual([
      'EV-SPD-015611',
      'EV-STS-015620-B1',
      'EV-CUR-015621',
    ]);
    expect(s.announce.verdict?.text).toBe(
      'Verdict: CONTRADICTED. Motor overheated.',
    );
    expect(s.checkerError).toBeNull();
  });

  it('14.13: at 380, H3 with two pins is insufficient with only condition c', () => {
    const s = accuse(
      380,
      'H3-jam',
      ...pins('EV-SPD-015611', 'EV-STS-015620-B1'),
    );
    const result = s.current?.result;
    expect(result?.verdict).toBe('insufficient');
    expect(result?.missingEvidence.map((m) => m.condition)).toEqual(['H3-c']);
    expect(result?.missingEvidence[0]?.candidateIds).toEqual(['EV-SPD-015610']);
  });

  it('attaches only the visible pins', () => {
    const s = accuse(380, 'H3-jam', ...pins('EV-STS-015620-B1'), {
      type: 'cursorSet',
      t: 370,
    });
    expect(s.current?.result.pins).toEqual([]);
    expect(s.current?.result.cursor).toBe(370);
  });

  it('keeps the previous result and the pins when the checker rejects the input', () => {
    const first = accuse(660, 'H1-motor-thermal');
    const bad: UiState = { ...first, cursor: 1000 };
    const next = reducer(bad, { type: 'accused' });
    expect(next.current).toBe(first.current);
    expect(next.pinSet).toBe(first.pinSet);
    expect(next.checkerError).toBe('Cursor must be an integer from 0 to 900.');
  });

  it('shows the fixed message for unknown or future pins', () => {
    const broken: CaseData = { ...data, ledger: truncated(data.ledger, 100) };
    const s = readyState(broken, {
      cursor: 380,
      pinSet: ['EV-SPD-015611' as EvidenceId],
      selectedHypothesis: 'H3-jam',
    });
    const next = reducer(s, { type: 'accused' });
    expect(next.current).toBeNull();
    expect(next.checkerError).toBe(BAD_PINS_MESSAGE);
  });

  it('a new accusation clears the revealed report, the hints and the error', () => {
    const first = accuse(660, 'H1-motor-thermal');
    const revealed = applyActions(first, { type: 'revealRequested' });
    expect(revealed.revealed?.report.path).toBe('reveal');
    const hinted = applyActions(revealed, {
      type: 'hintShown',
      condition: 'H3-c',
    });
    expect(hinted.hintsShown).toEqual(['H3-c']);
    expect(
      applyActions(hinted, { type: 'hintShown', condition: 'H3-c' }).hintsShown,
    ).toEqual(['H3-c']);
    const again = applyActions(hinted, { type: 'accused' });
    expect(again.revealed).toBeNull();
    expect(again.hintsShown).toEqual([]);
    expect(again.current?.seq).toBeGreaterThan(first.current?.seq ?? 0);
  });

  it('ignores Reveal without a result, and below the Accusation_Cursor', () => {
    const none = at(660);
    expect(reducer(none, { type: 'revealRequested' })).toBe(none);
    const accused = accuse(660, 'H1-motor-thermal');
    const earlier = applyActions(accused, { type: 'cursorSet', t: 400 });
    expect(reducer(earlier, { type: 'revealRequested' })).toBe(earlier);
  });

  it('15.8: at 380 with three pins, H3 is supported with a report', () => {
    const s = accuse(
      380,
      'H3-jam',
      ...pins('EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'),
    );
    expect(s.current?.result.verdict).toBe('supported');
    expect(s.current?.result.report?.steps.length).toBeGreaterThan(0);
  });
});

describe('evidence detail', () => {
  it('opens only for visible entries and closes when the cursor moves before it', () => {
    const s = at(380);
    expect(reducer(s, { type: 'detailOpened', id: 'EV-CUR-015621' })).toBe(s);
    expect(reducer(s, { type: 'detailOpened', id: 'EV-NOPE' })).toBe(s);
    const open = applyActions(s, {
      type: 'detailOpened',
      id: 'EV-STS-015620-B1',
    });
    expect(open.detail?.id).toBe('EV-STS-015620-B1');
    expect(
      applyActions(open, { type: 'cursorSet', t: 390 }).detail,
    ).not.toBeNull();
    expect(applyActions(open, { type: 'cursorSet', t: 370 }).detail).toBeNull();
    expect(applyActions(open, { type: 'detailClosed' }).detail).toBeNull();
  });
});

describe('selection', () => {
  it('selects a witness and a hypothesis', () => {
    const s = at(
      660,
      { type: 'witnessSelected', witness: 'belt' },
      { type: 'hypothesisSelected', hypothesis: 'H2-bearing' },
    );
    expect(s.selectedWitness).toBe('belt');
    expect(s.selectedHypothesis).toBe('H2-bearing');
  });
});

describe('alarm crossing announcement (Should 24.7)', () => {
  const alarm = data.ledger.byId('EV-ALM-1');

  it('announces the alarm summary when a one-second step lands on it', () => {
    expect(alarm?.t).toBe(380);
    for (const s of [
      at(379, { type: 'cursorStepped', delta: 1 }),
      at(379, { type: 'cursorSet', t: 380 }),
    ]) {
      expect(s.cursor).toBe(380);
      expect(s.announce.polite?.text).toBe(alarm?.summary);
      expect(s.announce.polite?.kind).toBe('alarm');
      // Stamped with the alarm's own time, so moving before it clears it (20.1).
      expect(s.announce.polite?.cursor).toBe(380);
    }
  });

  it('does not announce it for a ten-second step, a jump, or a step that does not land on an alarm', () => {
    expect(
      at(370, { type: 'cursorStepped', delta: 10 }).announce.polite,
    ).toBeNull();
    expect(at(300, { type: 'cursorSet', t: 380 }).announce.polite).toBeNull();
    expect(
      at(378, { type: 'cursorStepped', delta: 1 }).announce.polite,
    ).toBeNull();
    expect(
      at(380, { type: 'cursorStepped', delta: 1 }).announce.polite,
    ).toBeNull();
  });

  it('does not announce an alarm when stepping back onto or off it', () => {
    expect(
      at(381, { type: 'cursorStepped', delta: -1 }).announce.polite,
    ).toBeNull();
    const there = at(379, { type: 'cursorStepped', delta: 1 });
    const back = reducer(there, { type: 'cursorStepped', delta: -1 });
    expect(back.announce.polite).toBeNull();
  });

  it('names only alarms at or before the new cursor', () => {
    for (let c = 0; c < 900; c += 1) {
      const s = at(c, { type: 'cursorStepped', delta: 1 });
      const text = s.announce.polite?.text ?? '';
      if (s.announce.polite?.kind === 'alarm') {
        const shown = index
          .alarmsUpTo(s.cursor)
          .filter((a) => a.t === s.cursor);
        expect(shown.length).toBeGreaterThan(0);
        expect(text).toBe(shown.map((a) => a.summary).join(' '));
        expect(s.announce.polite.cursor).toBeLessThanOrEqual(s.cursor);
      }
    }
  });
});

describe('pinsCleared (Should 24.5)', () => {
  it('empties the whole pin set, hidden pins included, and leaves the cursor alone', () => {
    const s = at(380, ...pins('EV-SPD-015610', 'EV-SPD-015620'), {
      type: 'cursorSet',
      t: 370,
    });
    expect(visiblePins(s, index)).toEqual(['EV-SPD-015610']);
    expect(s.pinSet).toHaveLength(2);
    const cleared = reducer(s, { type: 'pinsCleared' });
    expect(cleared.pinSet).toEqual([]);
    expect(cleared.cursor).toBe(370);
    expect(cleared.maxVisited).toBe(s.maxVisited);
    // Pins can be made again afterwards.
    expect(
      reducer(cleared, { type: 'pin', id: 'EV-SPD-015610' }).pinSet,
    ).toEqual(['EV-SPD-015610']);
  });
});

describe('playback (6.1 to 6.8, R3 to R5)', () => {
  const playing = (cursor: number, maxVisited = cursor): UiState =>
    applyActions(readyState(data, { cursor, maxVisited }), {
      type: 'playToggled',
    });

  it('toggles play at 899 and does nothing at 900', () => {
    const s = playing(899);
    expect(s.playback.status).toBe('playing');
    const end = at(900);
    expect(reducer(end, { type: 'playToggled' })).toBe(end);
    expect(end.playback.status).toBe('paused');
  });

  it('pauses on a second toggle and announces the time once', () => {
    const s = applyActions(playing(700), { type: 'playToggled' });
    expect(s.playback.status).toBe('paused');
    expect(s.announce.polite?.text).toBe(`Paused at ${wallClock(700)}`);
    expect(s.announce.polite?.playerTimes).toEqual([wallClock(700)]);
    expect(s.announce.polite?.cursor).toBe(0);
  });

  it('ignores a tick unless playing', () => {
    const s = at(700);
    expect(reducer(s, { type: 'playbackTick' })).toBe(s);
  });

  it('moves one second per tick through the cursor rules', () => {
    const s = applyActions(playing(604), { type: 'playbackTick' });
    expect(s.cursor).toBe(605);
    expect(s.playback.status).toBe('playing');
    // The alarm cue of a one-second step applies to ticks too (6.7).
    expect(s.announce.polite?.kind).toBe('alarm');
    expect(s.maxVisited).toBe(605);
  });

  it('pauses at 900 with one announcement', () => {
    const before = playing(899);
    const s = reducer(before, { type: 'playbackTick' });
    expect(s.cursor).toBe(900);
    expect(s.playback.status).toBe('paused');
    expect(s.announce.polite?.text).toBe('Paused at 02:05:00');
    expect(s.seq - before.seq).toBe(1);
    expect(reducer(s, { type: 'playbackTick' })).toBe(s);
  });

  describe('Stop at alarms (Should 30.1)', () => {
    const alarmTimes = index.alarmsUpTo(900).map((a) => a.t);
    const stopOn = (cursor: number): UiState =>
      applyActions(
        readyState(data, { cursor, maxVisited: cursor }),
        { type: 'stopAtAlarmsToggled' },
        { type: 'playToggled' },
      );

    it('is off at the start and toggles without touching the cursor or the status', () => {
      const s = at(700);
      expect(s.playback.stopAtAlarms).toBe(false);
      const on = reducer(s, { type: 'stopAtAlarmsToggled' });
      expect(on.playback).toEqual({ ...s.playback, stopAtAlarms: true });
      expect(on.cursor).toBe(700);
      expect(reducer(on, { type: 'stopAtAlarmsToggled' }).playback).toEqual(
        s.playback,
      );
    });

    it('pauses on the tick that lands exactly on an alarm second, and on no other', () => {
      expect(alarmTimes).toContain(380);
      const before = stopOn(378);
      const one = reducer(before, { type: 'playbackTick' });
      expect(one.cursor).toBe(379);
      expect(one.playback.status).toBe('playing');
      const two = reducer(one, { type: 'playbackTick' });
      expect(two.cursor).toBe(380);
      expect(two.playback.status).toBe('paused');
      expect(two.playback.stopAtAlarms).toBe(true);
      // A paused deck ignores further ticks.
      expect(reducer(two, { type: 'playbackTick' })).toBe(two);
    });

    it('stops at every alarm second of the case, and only there', () => {
      let s = stopOn(0);
      const stops: number[] = [];
      while (s.cursor < 900) {
        s = reducer(s, { type: 'playbackTick' });
        if (s.playback.status === 'paused' && s.cursor < 900) {
          stops.push(s.cursor);
          s = reducer(s, { type: 'playToggled' });
        }
      }
      expect(stops).toEqual([...new Set(alarmTimes)].sort((a, b) => a - b));
    });

    it('does not stop with the switch off', () => {
      const s = applyActions(playing(379), { type: 'playbackTick' });
      expect(s.cursor).toBe(380);
      expect(s.playback.status).toBe('playing');
    });

    it('plays on past the alarm it stopped at', () => {
      const stopped = reducer(stopOn(379), { type: 'playbackTick' });
      expect(stopped.cursor).toBe(380);
      const resumed = applyActions(stopped, { type: 'playToggled' });
      const next = reducer(resumed, { type: 'playbackTick' });
      expect(next.cursor).toBe(381);
      expect(next.playback.status).toBe('playing');
    });

    it('announces the alarm and the pause as one alarm message, so the cue still plays', () => {
      const before = stopOn(379);
      const s = reducer(before, { type: 'playbackTick' });
      const note = s.announce.polite;
      expect(note?.kind).toBe('alarm');
      expect(note?.cursor).toBe(380);
      expect(note?.text).toContain(`Paused at ${wallClock(380)}`);
      expect(note?.text).toContain(
        copy.alarmCrossed(
          index.alarmsUpTo(380).filter((a) => a.t === 380)[0]?.summary ?? '',
        ),
      );
      expect(note?.playerTimes).toEqual([wallClock(380)]);
      expect(s.seq - before.seq).toBe(2);
    });

    it('still stops at 900 as usual, with the switch on', () => {
      const s = reducer(stopOn(899), { type: 'playbackTick' });
      expect(s.cursor).toBe(900);
      expect(s.playback.status).toBe('paused');
      expect(s.announce.polite?.text).toBe('Paused at 02:05:00');
    });
  });

  it('every Manual_Cursor_Action pauses first (D4)', () => {
    const manual: Action[] = [
      { type: 'cursorSet', t: 100 },
      { type: 'cursorStepped', delta: -1 },
      { type: 'previousEvent' },
      { type: 'eventJump', t: 500 },
      { type: 'knownEndJump' },
    ];
    for (const action of manual) {
      const s = reducer(playing(700, 800), action);
      expect(s.playback.status, action.type).toBe('paused');
      expect(s.announce.polite?.text, action.type).toContain('Paused at');
    }
  });

  it('pauses before a hidden-pin notice and joins them into one announcement (D5)', () => {
    const pinned = applyActions(playing(700), ...pins('EV-SPD-015610'));
    const before = pinned.seq;
    const s = reducer(pinned, { type: 'cursorSet', t: 300 });
    const note = s.announce.polite;
    expect(s.playback.status).toBe('paused');
    expect(note?.text).toBe(
      `Paused at ${wallClock(700)}. 1 pin(s) hidden: later than ${wallClock(300)}`,
    );
    expect(note?.playerTimes).toEqual([wallClock(700), wallClock(300)]);
    expect(note?.seq).toBeGreaterThan(before);
  });

  it('knownEndJump goes to maxVisited', () => {
    const s = at(300);
    const far = { ...s, maxVisited: 820 };
    const jumped = reducer(far, { type: 'knownEndJump' });
    expect(jumped.cursor).toBe(820);
    expect(jumped.maxVisited).toBe(820);
  });

  it('a speed change keeps the status', () => {
    const p = reducer(playing(700), { type: 'speedSet', speed: 16 });
    expect(p.playback).toEqual({
      status: 'playing',
      speed: 16,
      stopAtAlarms: false,
    });
    const q = reducer(at(700), { type: 'speedSet', speed: 4 });
    expect(q.playback).toEqual({
      status: 'paused',
      speed: 4,
      stopAtAlarms: false,
    });
  });

  it('playbackPaused pauses only a playing replay', () => {
    const idle = at(700);
    expect(reducer(idle, { type: 'playbackPaused' })).toBe(idle);
    expect(
      reducer(playing(700), { type: 'playbackPaused' }).playback.status,
    ).toBe('paused');
  });
});

describe('notebook (8.4, 8.5, 10.1)', () => {
  it('first opens on Clues and later opens on the last page', () => {
    const open = at(660, { type: 'notebookOpened' });
    expect(open.notebook).toMatchObject({ open: true, page: 'clues' });
    const moved = applyActions(
      open,
      { type: 'pageSelected', page: 'accuse' },
      { type: 'notebookClosed' },
    );
    expect(moved.notebook.open).toBe(false);
    expect(moved.notebook.page).toBe('accuse');
    expect(reducer(moved, { type: 'notebookOpened' }).notebook.page).toBe(
      'accuse',
    );
    expect(
      reducer(moved, { type: 'notebookOpened', page: 'clues' }).notebook.page,
    ).toBe('clues');
  });

  it('keeps Under_The_Hood across close and reopen', () => {
    const s = at(
      660,
      { type: 'witnessHoodToggled' },
      { type: 'notebookOpened' },
      { type: 'notebookClosed' },
      { type: 'notebookOpened' },
    );
    expect(s.witnessPanel.underTheHood).toBe(true);
    expect(
      reducer(s, { type: 'witnessHoodToggled' }).witnessPanel.underTheHood,
    ).toBe(false);
  });
});

describe('witness panel state (D2, D3, D12)', () => {
  const withSheet = (
    cursor: number,
    witnessPanel: UiState['witnessPanel'],
  ): UiState => ({ ...at(cursor), witnessPanel });

  it('takes the stored Under the hood flag into both copies', () => {
    const s = createInitialState({ seanceOffline: false, underTheHood: true });
    expect(s.witnessPanel).toEqual({
      open: false,
      underTheHood: true,
      revealSeq: null,
    });
    expect(
      createInitialState({ seanceOffline: false }).witnessPanel.underTheHood,
    ).toBe(false);
  });

  it('witnessPanelClosed closes the sheet and drops its revealSeq', () => {
    const s = withSheet(660, { open: true, underTheHood: true, revealSeq: 4 });
    expect(reducer(s, { type: 'witnessPanelClosed' }).witnessPanel).toEqual({
      open: false,
      underTheHood: true,
      revealSeq: null,
    });
    expect(reducer(s, { type: 'witnessPanelClosed' }).seq).toBe(s.seq);
  });

  it('witnessHoodToggled flips only the sheet flag', () => {
    const s = at(660);
    const on = reducer(s, { type: 'witnessHoodToggled' });
    expect(on.witnessPanel.underTheHood).toBe(true);
    expect(
      reducer(on, { type: 'witnessHoodToggled' }).witnessPanel.underTheHood,
    ).toBe(false);
  });

  it('notebookOpened closes a sheet and clears its revealSeq', () => {
    const sheet = withSheet(660, {
      open: true,
      underTheHood: false,
      revealSeq: 2,
    });
    const s = reducer(sheet, { type: 'notebookOpened' });
    expect(s.notebook.open).toBe(true);
    expect(s.witnessPanel).toEqual({
      open: false,
      underTheHood: false,
      revealSeq: null,
    });
  });

  it('a cursor step clears the sheet revealSeq, as it clears the notebook one', () => {
    const shown = withSheet(660, {
      open: true,
      underTheHood: false,
      revealSeq: 3,
    });
    expect(
      reducer(shown, { type: 'cursorSet', t: 300 }).witnessPanel.revealSeq,
    ).toBeNull();
    expect(
      reducer(shown, { type: 'cursorStepped', delta: 1 }).witnessPanel
        .revealSeq,
    ).toBeNull();
    expect(
      reducer(shown, { type: 'previousEvent' }).witnessPanel.revealSeq,
    ).toBeNull();
  });

  it('a new question clears the sheet revealSeq', () => {
    const shown = withSheet(660, {
      open: true,
      underTheHood: false,
      revealSeq: 3,
    });
    const asked = reducer(shown, {
      type: 'questionSent',
      seq: 9,
      witness: 'belt',
      cursor: 660,
      question: OBSERVE,
    });
    expect(asked.witnessPanel.revealSeq).toBeNull();
  });

  it('announces the stop-at-alarms state once per toggle', () => {
    const s = at(700);
    const on = reducer(s, { type: 'stopAtAlarmsToggled' });
    expect(on.announce.polite).toMatchObject({
      text: copy.deck.stopAtAlarmsAnnounce(true),
      cursor: 0,
    });
    expect(on.seq - s.seq).toBe(1);
    const off = reducer(on, { type: 'stopAtAlarmsToggled' });
    expect(off.announce.polite?.text).toBe(
      copy.deck.stopAtAlarmsAnnounce(false),
    );
    expect(off.seq - on.seq).toBe(1);
  });
});

describe('question labels and the conversation log (11.2, 11.6, 11.7, 11.10)', () => {
  const ask = (
    seq: number,
    question: QuestionLabel,
    witness: 'belt' | 'drive' = 'belt',
    cursor = 660,
  ): Action[] => [
    { type: 'questionSent', seq, witness, cursor, question },
    {
      type: 'narrationReceived',
      seq,
      body: { kind: 'silent', witness, cursor },
      live: 'skipped',
    },
  ];

  it('stores the label of each question on the record', () => {
    const s = at(
      660,
      ...ask(1, { kind: 'intent', intent: 'cause' }),
      ...ask(2, { kind: 'text', text: 'zebra quartz' }),
    );
    expect(s.testimony.map((r) => r.question)).toEqual([
      { kind: 'text', text: 'zebra quartz' },
      { kind: 'intent', intent: 'cause' },
    ]);
  });

  it('keeps free text in memory only: no announcement contains it', () => {
    const s = at(660, {
      type: 'questionSent',
      seq: 1,
      witness: 'belt',
      cursor: 660,
      question: { kind: 'text', text: 'zebra quartz' },
    });
    expect(s.pending?.question).toEqual({ kind: 'text', text: 'zebra quartz' });
    const answered = applyActions(s, {
      type: 'narrationReceived',
      seq: 1,
      body: belt(660),
      live: 'skipped',
    });
    for (const a of [answered.announce.polite, answered.announce.verdict]) {
      expect(a?.text ?? '').not.toContain('zebra');
    }
  });

  it('keeps the newest 20 of 21 questions to one witness, in order', () => {
    let s = at(660);
    for (let seq = 1; seq <= 21; seq += 1) {
      s = applyActions(s, ...ask(seq, { kind: 'intent', intent: 'observe' }));
    }
    const shown = shownConversation(s, 'belt');
    expect(shown).toHaveLength(20);
    expect(shown.map((x) => (x.hidden ? -1 : x.record.seq))).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 2),
    );
  });

  it('shows one marker for later conversation and drops further hidden records', () => {
    const s = at(
      660,
      ...ask(1, { kind: 'intent', intent: 'observe' }, 'belt', 300),
      ...ask(2, { kind: 'intent', intent: 'observe' }, 'belt', 600),
      ...ask(3, { kind: 'intent', intent: 'observe' }, 'belt', 650),
      ...ask(4, { kind: 'intent', intent: 'observe' }, 'belt', 400),
      { type: 'cursorSet', t: 500 },
    );
    const shown = shownConversation(s, 'belt');
    expect(shown.map((x) => (x.hidden ? 'hidden' : x.record.seq))).toEqual([
      1,
      'hidden',
      4,
    ]);
  });

  it('counts only successful accusations', () => {
    const none = at(660, { type: 'accused' });
    expect(none.accusationCount).toBe(0);
    const one = applyActions(
      none,
      { type: 'hypothesisSelected', hypothesis: 'H3-jam' },
      { type: 'accused' },
    );
    expect(one.accusationCount).toBe(1);
    expect(one.current?.hintRecord).toEqual([]);
    expect(reducer(one, { type: 'accused' }).accusationCount).toBe(2);
    const rejected = reducer({ ...one, cursor: 1000 }, { type: 'accused' });
    expect(rejected.accusationCount).toBe(1);
  });
});

describe('room asks (D24, 2.2)', () => {
  const sent = (seq: number): Action => ({
    type: 'questionSent',
    seq,
    witness: 'belt',
    cursor: 660,
    question: OBSERVE,
  });
  const reply = (seq: number): Action => ({
    type: 'narrationReceived',
    seq,
    body: belt(660),
    live: 'skipped',
  });

  it('sends when nothing is kept or pending', () => {
    const s = at(660);
    expect(roomAskDecision(s, 'belt')).toBe('send');
    const next = reducer(s, {
      type: 'roomWitnessActivated',
      witness: 'belt',
      reuse: 'send',
    });
    expect(next.selectedWitness).toBe('belt');
    expect(next.notebook.open).toBe(false);
    expect(next.witnessPanel).toMatchObject({ open: true, revealSeq: null });
  });

  it('reuses the exchange after a reply and announces it once', () => {
    const s = at(660, sent(1), reply(1));
    expect(roomAskDecision(s, 'belt')).toBe('reuse-exchange');
    const next = reducer(s, {
      type: 'roomWitnessActivated',
      witness: 'belt',
      reuse: 'reuse-exchange',
    });
    expect(next.witnessPanel.revealSeq).toBe(1);
    expect(next.announce.polite?.text).toBe(
      'The Belt already answered at this time. Its answer is shown.',
    );
    expect(next.announce.polite?.cursor).toBe(660);
    expect(next.testimony).toBe(s.testimony);
    expect(next.pending).toBe(s.pending);
  });

  it('reuses a pending question and announces nothing', () => {
    const s = at(660, sent(1));
    expect(roomAskDecision(s, 'belt')).toBe('reuse-pending');
    const next = reducer(s, {
      type: 'roomWitnessActivated',
      witness: 'belt',
      reuse: 'reuse-pending',
    });
    expect(next.witnessPanel.revealSeq).toBeNull();
    expect(next.announce.polite).toBe(s.announce.polite);
    expect(next.pending).toBe(s.pending);
  });

  it('sends again after one step, and clears the shown exchange when the cursor moves', () => {
    const answered = at(660, sent(1), reply(1));
    const shown = reducer(answered, {
      type: 'roomWitnessActivated',
      witness: 'belt',
      reuse: 'reuse-exchange',
    });
    const stepped = reducer(shown, { type: 'cursorStepped', delta: 1 });
    expect(stepped.witnessPanel.revealSeq).toBeNull();
    expect(roomAskDecision(stepped, 'belt')).toBe('send');
  });

  it('reads only a record asked at the Cursor, with the observe label', () => {
    const other = at(
      660,
      {
        type: 'questionSent',
        seq: 1,
        witness: 'belt',
        cursor: 660,
        question: { kind: 'intent', intent: 'cause' },
      },
      reply(1),
    );
    expect(roomAskDecision(other, 'belt')).toBe('send');
    const earlier = at(660, sent(1), reply(1), { type: 'cursorSet', t: 500 });
    expect(roomAskDecision(earlier, 'belt')).toBe('send');
  });

  it('sets no revealSeq and announces nothing when the caller decision is stale', () => {
    const s = at(660);
    const next = reducer(s, {
      type: 'roomWitnessActivated',
      witness: 'belt',
      reuse: 'reuse-exchange',
    });
    expect(next.witnessPanel.revealSeq).toBeNull();
    expect(next.announce.polite).toBeNull();
    expect(next.selectedWitness).toBe('belt');
    expect(next.witnessPanel.open).toBe(true);
    expect(next.notebook.open).toBe(false);
  });
});

describe('guide (15.1, 15.2, 15.5, 16.1, 16.3, 16.5 to 16.7)', () => {
  const running = (
    step: GuideStep,
    cursor: number,
    extra: Partial<UiState> = {},
  ): UiState =>
    readyState(data, {
      cursor,
      maxVisited: cursor,
      guide: { status: 'running', step, baselineT: null },
      ...extra,
    });
  const stepOf = (s: UiState): number | string =>
    s.guide.status === 'running' ? s.guide.step : s.guide.status;
  /** Step 3 as it really starts: from step 2, with Play pressed at this Cursor. */
  const step3At = (cursor: number): UiState =>
    reducer(running(2, cursor), { type: 'playToggled' });
  const SOLVING = [
    'EV-SPD-015610',
    'EV-SPD-015611',
    'EV-STS-015620-B1',
  ] as const;

  it('step 1 completes on "Got it" only', () => {
    const s = running(1, 660);
    expect(stepOf(reducer(s, { type: 'playToggled' }))).toBe(1);
    expect(stepOf(reducer(s, { type: 'notebookOpened' }))).toBe(1);
    expect(stepOf(reducer(s, { type: 'guideAcknowledged' }))).toBe(2);
  });

  it('step 2 completes when playback starts, not on a tick or a speed change', () => {
    const s = running(2, 300);
    expect(stepOf(reducer(s, { type: 'speedSet', speed: 16 }))).toBe(2);
    expect(stepOf(reducer(s, { type: 'playbackTick' }))).toBe(2);
    expect(stepOf(reducer(s, { type: 'playToggled' }))).toBe(3);
  });

  it('step 3 completes on a manual move before the first alarm, not on Play or a tick', () => {
    const s = step3At(660);
    expect(s.guide).toEqual({ status: 'running', step: 3, baselineT: 380 });
    // Moving to 500 or 604 does not complete it; 379 does (15.5).
    expect(stepOf(reducer(s, { type: 'cursorSet', t: 500 }))).toBe(3);
    expect(stepOf(reducer(s, { type: 'cursorSet', t: 604 }))).toBe(3);
    expect(stepOf(reducer(s, { type: 'cursorSet', t: 380 }))).toBe(3);
    expect(stepOf(reducer(s, { type: 'cursorSet', t: 379 }))).toBe(4);
    expect(stepOf(reducer(s, { type: 'previousEvent' }))).toBe(3);
    // Opening the Notebook is not a step 3 action.
    expect(stepOf(reducer(s, { type: 'notebookOpened' }))).toBe(3);
  });

  it('step 3 at 300 has no baseline and completes on any manual move, not on playback', () => {
    const s = step3At(300);
    expect(s.guide).toEqual({ status: 'running', step: 3, baselineT: null });
    const playing: UiState = {
      ...s,
      playback: { status: 'playing', speed: 16, stopAtAlarms: false },
    };
    const ticked = reducer(playing, { type: 'playbackTick' });
    expect(ticked.cursor).toBe(301);
    expect(stepOf(ticked)).toBe(3);
    expect(stepOf(reducer(s, { type: 'cursorSet', t: 300 }))).toBe(3);
    expect(stepOf(reducer(s, { type: 'cursorStepped', delta: 1 }))).toBe(4);
    expect(stepOf(reducer(s, { type: 'cursorSet', t: 100 }))).toBe(4);
  });

  it('step 3 shows the alarm variant only while an alarm is visible, and refers to its t', () => {
    const withAlarm = foremanNoteFor(3, { cursor: 660 }, index);
    expect(withAlarm.text).toBe(copy.foreman.steps[2]?.text);
    expect(withAlarm.cursorRef).toBe(380);
    const without = foremanNoteFor(3, { cursor: 300 }, index);
    expect(without.text).toBe(copy.foreman.step3NoAlarm);
    expect(without.cursorRef).toBe(0);
    expect(foremanNoteFor(3, { cursor: 379 }, index).cursorRef).toBe(0);
    expect(foremanNoteFor(3, { cursor: 380 }, index).cursorRef).toBe(380);
  });

  it('step 4 completes on a reply, and on an existing exchange shown again', () => {
    const asked = reducer(running(4, 660), {
      type: 'questionSent',
      seq: 1,
      witness: 'belt',
      cursor: 660,
      question: OBSERVE,
    });
    expect(stepOf(asked)).toBe(4);
    expect(
      stepOf(
        reducer(asked, {
          type: 'narrationReceived',
          seq: 1,
          body: belt(660),
          live: 'skipped',
        }),
      ),
    ).toBe(5);
    // A reply nobody asked for is dropped and completes nothing.
    expect(
      stepOf(
        reducer(running(4, 660), {
          type: 'narrationReceived',
          seq: 9,
          body: belt(660),
          live: 'skipped',
        }),
      ),
    ).toBe(4);

    const answered = at(
      660,
      {
        type: 'questionSent',
        seq: 1,
        witness: 'belt',
        cursor: 660,
        question: OBSERVE,
      },
      { type: 'narrationReceived', seq: 1, body: belt(660), live: 'skipped' },
    );
    const again: UiState = {
      ...answered,
      guide: { status: 'running', step: 4, baselineT: null },
    };
    expect(
      stepOf(
        reducer(again, {
          type: 'roomWitnessActivated',
          witness: 'belt',
          reuse: roomAskDecision(again, 'belt'),
        }),
      ),
    ).toBe(5);
    // A first activation sends a Question and completes nothing by itself.
    expect(
      stepOf(
        reducer(running(4, 660), {
          type: 'roomWitnessActivated',
          witness: 'belt',
          reuse: 'send',
        }),
      ),
    ).toBe(4);
  });

  it('step 5 completes on a new pin only', () => {
    const s = running(5, 660);
    expect(stepOf(reducer(s, { type: 'pin', id: 'EV-NOPE-1' }))).toBe(5);
    expect(stepOf(reducer(s, { type: 'cursorSet', t: 500 }))).toBe(5);
    expect(stepOf(reducer(s, { type: 'pin', id: 'EV-SPD-015610' }))).toBe(6);
    // A pin that is already there is not new.
    const pinned = running(5, 660, { pinSet: ['EV-SPD-015610' as EvidenceId] });
    expect(stepOf(reducer(pinned, { type: 'pin', id: 'EV-SPD-015610' }))).toBe(
      5,
    );
  });

  it('step 6 completes when the Notebook opens, and not on a page change', () => {
    const s = running(6, 660);
    expect(stepOf(reducer(s, { type: 'pageSelected', page: 'accuse' }))).toBe(
      6,
    );
    expect(stepOf(reducer(s, { type: 'notebookOpened' }))).toBe(7);
  });

  it('step 7 completes on a verdict and shows the closing note for its word', () => {
    const word = (
      hypothesis: 'H1-motor-thermal' | 'H3-jam',
      pinSet: readonly string[],
    ): GuideState => {
      const s = running(7, 660, { pinSet: pinSet as readonly EvidenceId[] });
      return applyActions(
        s,
        { type: 'hypothesisSelected', hypothesis },
        { type: 'accused' },
      ).guide;
    };
    expect(word('H1-motor-thermal', [])).toEqual({
      status: 'closing',
      verdict: 'contradicted',
    });
    expect(word('H3-jam', [])).toEqual({
      status: 'closing',
      verdict: 'insufficient',
    });
    expect(word('H3-jam', SOLVING)).toEqual({
      status: 'closing',
      verdict: 'supported',
    });
    // No hypothesis chosen: no verdict, no completion.
    expect(stepOf(reducer(running(7, 660), { type: 'accused' }))).toBe(7);
  });

  it('the closing notes are one per verdict and "Close guide" ends the guide as done', () => {
    for (const verdict of [
      'supported',
      'contradicted',
      'insufficient',
    ] as const) {
      expect(foremanNoteFor(verdict, { cursor: 0 }, index)).toEqual({
        ...copy.foreman.closing[verdict],
        cursorRef: 0,
      });
    }
    const closing = readyState(data, {
      guide: { status: 'closing', verdict: 'supported' },
    });
    const ended = reducer(closing, { type: 'guideAcknowledged' });
    expect(ended.guide).toEqual({ status: 'off' });
    expect(ended.guideProgress).toEqual({ kind: 'done' });
  });

  it('announces each step once when it begins, naming its title and text (16.5)', () => {
    const s = reducer(running(1, 660), { type: 'guideAcknowledged' });
    const note = foremanNoteFor(2, s, index);
    expect(s.announce.polite?.text).toBe(
      copy.foreman.announce(2, note.title, note.text),
    );
    // A step that does not complete adds no announcement.
    const same = reducer(s, { type: 'speedSet', speed: 4 });
    expect(same.announce.polite).toBe(s.announce.polite);
    // Step 3's announcement carries the cursor of the first alarm only for step 3.
    expect(step3At(660).announce.polite?.cursor).toBe(380);
    const back = reducer(step3At(660), { type: 'cursorSet', t: 379 });
    expect(back.announce.polite?.cursor).toBe(0);
  });

  it('moving before the step 3 alarm clears its announcement (20.1)', () => {
    // Paused, so the move announces nothing but the alarm note.
    const s: UiState = {
      ...step3At(660),
      playback: { status: 'paused', speed: 16, stopAtAlarms: false },
    };
    // A step that does not complete: 500 is still after the alarm at 380.
    const moved = reducer(s, { type: 'cursorSet', t: 500 });
    expect(moved.announce.polite?.cursor).toBe(380);
    expect(moved.announce.polite?.text).toContain(copy.foreman.steps[2]?.title);
  });

  it('Skip ends the guide as skipped and keeps the case state (16.6, R7)', () => {
    const busy = running(5, 500, {
      pinSet: ['EV-SPD-015610' as EvidenceId],
      testimony: [
        {
          seq: 1,
          witness: 'belt',
          cursor: 500,
          question: OBSERVE,
          body: belt(500),
        },
      ],
    });
    const s = reducer(busy, { type: 'guideSkipped' });
    expect(s.guide).toEqual({ status: 'off' });
    expect(s.guideProgress).toEqual({ kind: 'skipped' });
    expect({
      ...s,
      guide: busy.guide,
      guideProgress: busy.guideProgress,
    }).toEqual(busy);
  });

  it('Replay restarts at step 1 and keeps pins, testimony, verdicts and Cursor (R7)', () => {
    const accused = applyActions(
      at(660, ...pins('EV-SPD-015610')),
      { type: 'hypothesisSelected', hypothesis: 'H3-jam' },
      { type: 'accused' },
    );
    const s = reducer(
      { ...accused, guideProgress: { kind: 'done' } },
      { type: 'guideReplayed' },
    );
    expect(s.guide).toEqual({ status: 'running', step: 1, baselineT: null });
    expect(s.guideProgress).toEqual({ kind: 'step', step: 1 });
    expect(s.pinSet).toBe(accused.pinSet);
    expect(s.testimony).toBe(accused.testimony);
    expect(s.current).toBe(accused.current);
    expect(s.cursor).toBe(accused.cursor);
    expect(s.accusationCount).toBe(1);
  });

  it('Skip with no guide running changes nothing', () => {
    const s = readyState(data);
    expect(reducer(s, { type: 'guideSkipped' })).toBe(s);
  });

  it('progress follows the step, and the closing note stores done', () => {
    const s = reducer(running(1, 660), { type: 'guideAcknowledged' });
    expect(s.guideProgress).toEqual({ kind: 'step', step: 2 });
    const closing = applyActions(
      running(7, 660),
      { type: 'hypothesisSelected', hypothesis: 'H3-jam' },
      { type: 'accused' },
    );
    expect(closing.guideProgress).toEqual({ kind: 'done' });
  });

  it('starts at step 1, resumes a stored step, and stays off when done or skipped (16.1)', () => {
    const fresh = (guideProgress: UiState['guideProgress']): UiState =>
      createInitialState({ seanceOffline: false, guideProgress });
    const start = (p: UiState['guideProgress']): UiState =>
      reducer(fresh(p), { type: 'coldOpenDismissed' });
    expect(start({ kind: 'not-started' }).guide).toEqual({
      status: 'running',
      step: 1,
      baselineT: null,
    });
    expect(start({ kind: 'step', step: 3 }).guide).toEqual({
      status: 'running',
      step: 3,
      baselineT: null,
    });
    expect(start({ kind: 'done' }).guide).toEqual({ status: 'off' });
    expect(start({ kind: 'skipped' }).guide).toEqual({ status: 'off' });
    // A second dismissal is a no-op.
    const once = start({ kind: 'not-started' });
    expect(reducer(once, { type: 'coldOpenDismissed' })).toBe(once);
  });

  it('resuming step 3 before the case has loaded gets its baseline when it loads', () => {
    const resumed = reducer(
      createInitialState({
        seanceOffline: false,
        guideProgress: { kind: 'step', step: 3 },
      }),
      { type: 'coldOpenDismissed' },
    );
    expect(resumed.guide).toEqual({
      status: 'running',
      step: 3,
      baselineT: null,
    });
    const loaded = reducer(resumed, { type: 'loadSucceeded', data });
    expect(loaded.guide).toEqual({
      status: 'running',
      step: 3,
      baselineT: 380,
    });
  });

  it('never completes a step on its own: the same state and a no-op change nothing', () => {
    for (const step of [1, 2, 3, 4, 5, 6, 7] as const) {
      const s = running(step, 660);
      expect(reducer(s, { type: 'detailClosed' })).toBe(s);
    }
  });
});
