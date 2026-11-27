import {
  BAD_PINS_MESSAGE,
  WITNESS_NAMES,
  check,
  reveal,
  wallClock,
} from '../../engine';
import { MAX_PINS, TESTIMONY_PER_WITNESS, WINDOW_END_T } from '../constants';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import {
  applyGuideAction,
  advanceGuide,
  startFromProgress,
} from '../onboarding/guide';
import { chooseHint, hintInputFor } from '../onboarding/hints';
import { observeExchangeSeq, roomAskDecision } from '../room/room-ask';
import type { Action } from './actions';
import { withPolite } from './announce';
import { hiddenPinCountAt, visiblePinsAt } from './selectors';
import type {
  Announcement,
  TestimonyBody,
  TestimonyRecord,
  UiState,
} from './state';

function clampCursor(t: number): number {
  if (!Number.isFinite(t)) return Number.NaN;
  return Math.min(WINDOW_END_T, Math.max(0, Math.round(t)));
}

/** Moves the cursor: clamps, tracks maxVisited, announces hidden-pin changes, closes a future detail. */
function moveCursor(
  state: UiState,
  data: CaseData,
  requested: number,
): UiState {
  const t = clampCursor(requested);
  if (Number.isNaN(t) || t === state.cursor) return state;

  const before = hiddenPinCountAt(state.pinSet, state.cursor, data.index);
  const after = hiddenPinCountAt(state.pinSet, t, data.index);
  let next: UiState = {
    ...state,
    cursor: t,
    maxVisited: Math.max(state.maxVisited, t),
    // An exchange shown again belongs to the Cursor it was asked at (D24, P15).
    notebook:
      state.notebook.revealSeq === null
        ? state.notebook
        : { ...state.notebook, revealSeq: null },
    witnessPanel:
      state.witnessPanel.revealSeq === null
        ? state.witnessPanel
        : { ...state.witnessPanel, revealSeq: null },
  };
  if (state.detail !== null && !data.index.isVisible(state.detail.id, t)) {
    next = { ...next, detail: null };
  }
  // A live-region message made at a later time would still carry that time's
  // evidence in the DOM, so it goes when the cursor moves before it (20.1).
  const { polite, verdict } = next.announce;
  if ((polite?.cursor ?? 0) > t || (verdict?.cursor ?? 0) > t) {
    next = {
      ...next,
      announce: {
        polite: polite !== null && polite.cursor > t ? null : polite,
        verdict: verdict !== null && verdict.cursor > t ? null : verdict,
      },
    };
  }
  if (after !== before && after > 0) {
    const time = wallClock(t);
    next = withPolite(next, copy.hiddenPins(after, time), {
      cursor: 0,
      playerTimes: [time],
    });
  }
  // A one-second step onto an alarm announces it (Should 24.7). Only forward:
  // stepping back would name the alarm that is now in the future.
  if (t === state.cursor + 1) {
    const crossed = data.index.alarmsUpTo(t).filter((a) => a.t === t);
    if (crossed.length > 0) {
      next = withPolite(
        next,
        crossed.map((a) => copy.alarmCrossed(a.summary)).join(' '),
        { cursor: t, kind: 'alarm' },
      );
    }
  }
  return next;
}

/** Pauses playback and announces it; the state is returned unchanged when not playing (D4). */
function pauseNow(state: UiState): UiState {
  if (state.playback.status !== 'playing') return state;
  const time = wallClock(state.cursor);
  return withPolite(
    { ...state, playback: { ...state.playback, status: 'paused' } },
    copy.deck.pausedAt(time),
    { cursor: 0, playerTimes: [time] },
  );
}

/**
 * Pauses on an alarm's second. The alarm announcement moveCursor just made and
 * the pause notice become one message, so the alarm is still announced and its
 * cue still plays (Should 24.7, 30.1).
 */
function pauseAtAlarm(moved: UiState): UiState {
  const alarm = moved.announce.polite;
  const paused = pauseNow(moved);
  const pause = paused.announce.polite;
  if (alarm === null || alarm.kind !== 'alarm' || pause === null) return paused;
  const joined: Announcement = {
    seq: pause.seq,
    text: `${alarm.text}. ${pause.text}`,
    cursor: alarm.cursor,
    kind: 'alarm',
    ...(pause.playerTimes === undefined
      ? {}
      : { playerTimes: pause.playerTimes }),
  };
  return { ...paused, announce: { ...paused.announce, polite: joined } };
}

/**
 * A Manual_Cursor_Action: pauses first (D4), then moves. When the move adds a
 * hidden-pin notice, the two texts become one announcement with both times (D5).
 */
function manualMove(state: UiState, data: CaseData, t: number): UiState {
  const paused = pauseNow(state);
  const moved = moveCursor(paused, data, t);
  if (paused === state) return moved;
  const pauseNote = paused.announce.polite;
  const note = moved.announce.polite;
  if (
    pauseNote === null ||
    note === null ||
    note === pauseNote ||
    note.kind !== undefined ||
    note.seq <= pauseNote.seq
  ) {
    return moved;
  }
  const joined: Announcement = {
    seq: note.seq,
    text: `${pauseNote.text}. ${note.text}`,
    cursor: Math.max(pauseNote.cursor, note.cursor),
    playerTimes: [
      ...(pauseNote.playerTimes ?? []),
      ...(note.playerTimes ?? []),
    ],
  };
  return { ...moved, announce: { ...moved.announce, polite: joined } };
}

function announceTestimony(state: UiState, record: TestimonyRecord): UiState {
  // A reply that belongs to a later time is stored but not announced (20.4).
  if (record.cursor > state.cursor) return state;
  const name = WITNESS_NAMES[record.witness];
  const time = wallClock(record.cursor);
  const body: TestimonyBody = record.body;
  let text: string;
  if (body.kind === 'testimony') {
    text = copy.testimonyAnnouncement({
      name,
      time,
      claims: body.claims.map((c) => c.text),
      unsupported: body.unsupported,
    });
  } else if (body.kind === 'silent') {
    text = copy.silent(name, time);
  } else {
    text = copy.noAnswer;
  }
  return withPolite(state, text, { cursor: record.cursor });
}

/** Keeps the newest TESTIMONY_PER_WITNESS records of each witness, newest first. */
function addTestimony(
  records: readonly TestimonyRecord[],
  record: TestimonyRecord,
): readonly TestimonyRecord[] {
  const seen = new Map<string, number>();
  const out: TestimonyRecord[] = [];
  for (const r of [record, ...records]) {
    const n = (seen.get(r.witness) ?? 0) + 1;
    seen.set(r.witness, n);
    if (n <= TESTIMONY_PER_WITNESS) out.push(r);
  }
  return out;
}

/**
 * The single state transition function of the investigation layer. Pure: no
 * React, DOM, clock or randomness. Actions that need the loaded case are
 * ignored until `load.status === 'ready'`.
 */
function applyAction(state: UiState, action: Action): UiState {
  switch (action.type) {
    case 'coldOpenDismissed':
      // Starts or resumes the guide (16.1); a second dismissal is a no-op.
      return state.coldOpenDismissed
        ? state
        : startFromProgress({ ...state, coldOpenDismissed: true });
    case 'guideAcknowledged':
    case 'guideSkipped':
    case 'guideReplayed':
      return applyGuideAction(state, action);
    case 'loadSucceeded':
      return { ...state, load: { status: 'ready', data: action.data } };
    case 'loadFailed':
      return { ...state, load: { status: 'error' } };
    case 'retryRequested':
      return { ...state, load: { status: 'loading' } };
    case 'witnessSelected':
      return state.selectedWitness === action.witness
        ? state
        : { ...state, selectedWitness: action.witness };
    case 'hypothesisSelected':
      return state.selectedHypothesis === action.hypothesis
        ? state
        : { ...state, selectedHypothesis: action.hypothesis };
    case 'probeStarted':
      return state.probeStarted ? state : { ...state, probeStarted: true };
    case 'probeFinished':
      return {
        ...state,
        endpoint: action.available ? 'available' : 'unavailable',
        consecutiveFailures: action.available ? 0 : state.consecutiveFailures,
      };
    case 'seanceToggled':
      return { ...state, seanceOffline: !state.seanceOffline };

    case 'playToggled':
      if (state.playback.status === 'playing') return pauseNow(state);
      // Play is disabled at the end of the tape (R5).
      return state.cursor >= WINDOW_END_T
        ? state
        : { ...state, playback: { ...state.playback, status: 'playing' } };
    case 'playbackPaused':
      return pauseNow(state);
    case 'stopAtAlarmsToggled': {
      const on = !state.playback.stopAtAlarms;
      return withPolite(
        {
          ...state,
          playback: { ...state.playback, stopAtAlarms: on },
        },
        copy.deck.stopAtAlarmsAnnounce(on),
        { cursor: 0 },
      );
    }
    case 'speedSet':
      return state.playback.speed === action.speed
        ? state
        : { ...state, playback: { ...state.playback, speed: action.speed } };

    case 'notebookOpened': {
      const page = action.page ?? state.notebook.page;
      const sheetClosed =
        !state.witnessPanel.open && state.witnessPanel.revealSeq === null;
      return state.notebook.open && state.notebook.page === page && sheetClosed
        ? state
        : {
            ...state,
            notebook: { ...state.notebook, open: true, page },
            witnessPanel: {
              ...state.witnessPanel,
              open: false,
              revealSeq: null,
            },
          };
    }
    case 'witnessPanelClosed':
      return state.witnessPanel.open || state.witnessPanel.revealSeq !== null
        ? {
            ...state,
            witnessPanel: {
              ...state.witnessPanel,
              open: false,
              revealSeq: null,
            },
          }
        : state;
    case 'witnessHoodToggled':
      return {
        ...state,
        witnessPanel: {
          ...state.witnessPanel,
          underTheHood: !state.witnessPanel.underTheHood,
        },
      };
    case 'notebookClosed':
      return state.notebook.open
        ? { ...state, notebook: { ...state.notebook, open: false } }
        : state;
    case 'pageSelected':
      return state.notebook.page === action.page &&
        state.notebook.revealSeq === null &&
        state.witnessPanel.revealSeq === null
        ? state
        : {
            ...state,
            notebook: {
              ...state.notebook,
              page: action.page,
              revealSeq: null,
            },
            witnessPanel: { ...state.witnessPanel, revealSeq: null },
          };
    case 'underTheHoodToggled':
      return {
        ...state,
        notebook: {
          ...state.notebook,
          underTheHood: !state.notebook.underTheHood,
        },
      };

    case 'roomWitnessActivated': {
      // The caller computed `reuse` from the same state; a stale value
      // sets no revealSeq and announces nothing, so it never points at a
      // record that is not there (D24).
      const agrees = roomAskDecision(state, action.witness) === action.reuse;
      const seq =
        agrees && action.reuse === 'reuse-exchange'
          ? observeExchangeSeq(state, action.witness)
          : null;
      let next: UiState = {
        ...state,
        selectedWitness: action.witness,
        notebook: {
          ...state.notebook,
          open: true,
          page: 'witnesses',
          revealSeq: seq,
        },
      };
      if (seq !== null) {
        next = withPolite(
          next,
          copy.conversation.shownAgain(WITNESS_NAMES[action.witness]),
          { cursor: state.cursor, kind: 'shownAgain' },
        );
      }
      return next;
    }
    default:
      break;
  }

  if (state.load.status !== 'ready') return state;
  const data = state.load.data;
  const { ledger, index } = data;

  switch (action.type) {
    case 'cursorSet':
      return manualMove(state, data, action.t);
    case 'cursorStepped':
      return manualMove(state, data, state.cursor + action.delta);
    case 'previousEvent': {
      const t = index.previousEventT(state.cursor);
      // Still a Manual_Cursor_Action with nowhere to go: it pauses (6.4).
      return t === null ? pauseNow(state) : manualMove(state, data, t);
    }
    case 'eventJump':
      // Never forward (4.8, 4.10); a forward jump only pauses (6.4).
      return action.t <= state.cursor
        ? manualMove(state, data, action.t)
        : pauseNow(state);
    case 'knownEndJump':
      return manualMove(state, data, state.maxVisited);
    case 'playbackTick': {
      if (state.playback.status !== 'playing') return state;
      const moved = moveCursor(state, data, state.cursor + 1);
      if (moved.cursor >= WINDOW_END_T) return pauseNow(moved);
      // Stop at alarms (Should 30.1): pause on the second an alarm entry has.
      return state.playback.stopAtAlarms &&
        index.alarmsUpTo(moved.cursor).some((a) => a.t === moved.cursor)
        ? pauseAtAlarm(moved)
        : moved;
    }

    case 'pin': {
      const entry = ledger.byId(action.id);
      if (
        entry === undefined ||
        entry.t > state.cursor ||
        state.pinSet.includes(entry.id) ||
        state.pinSet.length >= MAX_PINS
      ) {
        return state;
      }
      return { ...state, pinSet: [...state.pinSet, entry.id] };
    }
    case 'unpin': {
      const entry = ledger.byId(action.id);
      if (
        entry === undefined ||
        !state.pinSet.includes(entry.id) ||
        entry.t > state.cursor
      ) {
        return state;
      }
      return {
        ...state,
        pinSet: state.pinSet.filter((id) => id !== entry.id),
      };
    }
    case 'pinsCleared':
      return state.pinSet.length === 0 ? state : { ...state, pinSet: [] };

    case 'questionSent':
      return {
        ...state,
        pending: {
          seq: action.seq,
          witness: action.witness,
          cursor: action.cursor,
          question: action.question,
        },
        notebook: { ...state.notebook, revealSeq: null },
        witnessPanel: { ...state.witnessPanel, revealSeq: null },
      };
    case 'narrationReceived': {
      let { consecutiveFailures, endpoint } = state;
      if (action.live === 'ok') {
        consecutiveFailures = 0;
      } else if (action.live === 'failed') {
        consecutiveFailures += 1;
        if (consecutiveFailures >= 2) endpoint = 'unavailable';
      }
      const counted: UiState =
        consecutiveFailures === state.consecutiveFailures &&
        endpoint === state.endpoint
          ? state
          : { ...state, consecutiveFailures, endpoint };
      const pending = state.pending;
      // A reply for a question that is no longer the pending one is dropped (9.5).
      if (pending === null || pending.seq !== action.seq) return counted;
      const record: TestimonyRecord = {
        seq: action.seq,
        witness: pending.witness,
        cursor: pending.cursor,
        question: pending.question,
        body: action.body,
      };
      return announceTestimony(
        {
          ...counted,
          pending: null,
          testimony: addTestimony(state.testimony, record),
        },
        record,
      );
    }

    case 'accused': {
      if (state.selectedHypothesis === null) return state;
      const result = check(ledger, {
        hypothesis: state.selectedHypothesis,
        pins: visiblePinsAt(state.pinSet, state.cursor, index),
        cursor: state.cursor,
      });
      if (!result.ok) {
        return {
          ...state,
          checkerError:
            result.error.code === 'BAD_PINS'
              ? BAD_PINS_MESSAGE
              : result.error.message,
        };
      }
      const seq = state.seq + 1;
      const r = result.value;
      return {
        ...state,
        seq,
        current: { seq, result: r, hintRecord: state.hints.record },
        accusationCount: state.accusationCount + 1,
        checkerError: null,
        revealed: null,
        hintsShown: [],
        announce: {
          ...state.announce,
          verdict: {
            seq,
            cursor: state.cursor,
            text: copy.verdictAnnouncement(
              copy.verdict.word[r.verdict],
              copy.hyp[r.hypothesis],
            ),
          },
        },
      };
    }
    case 'revealRequested': {
      const current = state.current;
      if (current === null || state.cursor < current.result.cursor) {
        return state;
      }
      const report = reveal(ledger, current.result, state.cursor);
      if (!report.ok) return state;
      return {
        ...state,
        revealed: { forSeq: current.seq, report: report.value },
      };
    }
    case 'hintShown':
      return state.hintsShown.includes(action.condition)
        ? state
        : { ...state, hintsShown: [...state.hintsShown, action.condition] };

    case 'hintTierOpened':
    case 'hintAnswerConfirmed': {
      const tier = action.type === 'hintTierOpened' ? action.tier : 3;
      const view = chooseHint(hintInputFor(state, data));
      const s = view.situation;
      // Only the next tier, in order, and only if it exists here (18.1).
      if (
        tier !== (state.hints.opened[s] ?? 0) + 1 ||
        !view.tiers.some((t) => t.tier === tier)
      ) {
        return state;
      }
      return {
        ...state,
        hints: {
          opened: { ...state.hints.opened, [s]: tier },
          record: [...state.hints.record, tier],
        },
      };
    }

    case 'detailOpened': {
      const entry = ledger.byId(action.id);
      if (entry === undefined || entry.t > state.cursor) return state;
      return { ...state, detail: { id: entry.id } };
    }
    case 'detailClosed':
      return state.detail === null ? state : { ...state, detail: null };

    default:
      return state;
  }
}

/**
 * The reducer: the transition rules, then the guide post-step, which completes
 * the active step only when its own action happened (design, State model).
 */
export function reducer(state: UiState, action: Action): UiState {
  const next = applyAction(state, action);
  const data = next.load.status === 'ready' ? next.load.data : null;
  return advanceGuide(state, next, action, data);
}
