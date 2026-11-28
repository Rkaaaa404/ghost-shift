import type { Verdict } from '../../engine';
import { GUIDE_STEP_COUNT } from '../constants';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import type { LedgerIndex } from '../data/ledger-index';
import type { Action } from '../state/actions';
import { withPolite } from '../state/announce';
import type {
  GuideProgress,
  GuideState,
  GuideStep,
  UiState,
} from '../state/state';

/** The seven steps, in order. */
export const GUIDE_STEPS: readonly GuideStep[] = [1, 2, 3, 4, 5, 6, 7];

/** A note to show: a step, or the closing note chosen by the verdict word (15.2). */
export type NoteKey = GuideStep | Verdict;

export interface ForemanNote {
  title: string;
  text: string;
  /**
   * The cursor of the evidence the note refers to: the t of the earliest
   * visible alarm for the step 3 alarm variant, else 0. Used as the
   * announcement cursor, so moving before it clears the message (15.3, 20.1).
   */
  cursorRef: number;
}

function isStep(key: NoteKey): key is GuideStep {
  return typeof key === 'number';
}

/**
 * The note for a step or a closing verdict. Step 3 gives the alarm variant only
 * while an alarm entry is visible at the Cursor (15.3). Reads the index only
 * through `alarmsUpTo(cursor)`, so it cannot depend on later evidence.
 */
export function foremanNoteFor(
  key: NoteKey,
  state: Pick<UiState, 'cursor'>,
  index: LedgerIndex | null,
): ForemanNote {
  if (!isStep(key)) {
    return { ...copy.foreman.closing[key], cursorRef: 0 };
  }
  const step = copy.foreman.steps[key - 1] as { title: string; text: string };
  if (key !== 3) return { ...step, cursorRef: 0 };
  const first = index?.alarmsUpTo(state.cursor)[0];
  if (first === undefined) {
    return { title: step.title, text: copy.foreman.step3NoAlarm, cursorRef: 0 };
  }
  return {
    title: step.title,
    text: step.text,
    cursorRef: Math.max(0, first.t),
  };
}

/** The note shown for the current guide state, or null when none is. */
export function currentNote(
  guide: GuideState,
  state: Pick<UiState, 'cursor'>,
  index: LedgerIndex | null,
): ForemanNote | null {
  if (guide.status === 'running') {
    return foremanNoteFor(guide.step, state, index);
  }
  if (guide.status === 'closing') {
    return foremanNoteFor(guide.verdict, state, index);
  }
  return null;
}

/** Names of the controls a step can point at (the step table, Highlight). */
export type GuideTarget =
  | 'got-it'
  | 'speed'
  | 'play'
  | 'track'
  | 'room-witness'
  | 'first-pin'
  | 'notebook-button'
  | 'accuse-tab';

/**
 * The controls to outline for the active step (the step table). Closed-panel
 * redirects: a Pin control the Witness_Sheet does not show, and the Accuse tab
 * while the Notebook is closed, move to the control that opens them (16.4).
 * The `first-pin` redirect for a sheet with no Pin is applied by the room
 * from what the sheet reports.
 */
export function highlightTargets(
  guide: GuideState,
  panels: { notebookOpen: boolean; sheetOpen: boolean },
): ReadonlySet<GuideTarget> {
  if (guide.status !== 'running') return new Set();
  switch (guide.step) {
    case 1:
      return new Set<GuideTarget>(['got-it']);
    case 2:
      return new Set<GuideTarget>(['track', 'speed', 'play']);
    case 3:
      return new Set<GuideTarget>(['track']);
    case 4:
      return new Set<GuideTarget>(['room-witness']);
    case 5:
      return new Set<GuideTarget>([
        panels.sheetOpen ? 'first-pin' : 'room-witness',
      ]);
    case 6:
      return new Set<GuideTarget>(['notebook-button']);
    case 7:
      return new Set<GuideTarget>([
        panels.notebookOpen ? 'accuse-tab' : 'notebook-button',
      ]);
  }
}

/** Guide_Progress as the string stored under `ghost-shift.onboarding` (16.8). */
export function progressToStorage(progress: GuideProgress): string | null {
  switch (progress.kind) {
    case 'not-started':
      return null;
    case 'step':
      return `step-${progress.step}`;
    case 'done':
      return 'done';
    case 'skipped':
      return 'skipped';
  }
}

/** Anything that is not a known string reads as not started (16.8). */
export function progressFromStorage(value: unknown): GuideProgress {
  if (value === 'done') return { kind: 'done' };
  if (value === 'skipped') return { kind: 'skipped' };
  if (typeof value === 'string') {
    const m = /^step-([1-7])$/.exec(value);
    if (m !== null) {
      return { kind: 'step', step: Number(m[1]) as GuideStep };
    }
  }
  return { kind: 'not-started' };
}

/** Guide_Progress that matches a guide state; an off guide keeps what was there. */
function progressFor(
  guide: GuideState,
  previous: GuideProgress,
): GuideProgress {
  switch (guide.status) {
    case 'running':
      return { kind: 'step', step: guide.step };
    case 'closing':
      return { kind: 'done' };
    case 'off':
      return previous;
  }
}

/**
 * Starts (or resumes) a step: sets the guide state, the step 4 baseline, the
 * progress, and makes the one polite announcement of 16.5. `index` is null
 * before the case has loaded; the baseline is then set when it does.
 */
export function beginStep(
  state: UiState,
  step: GuideStep,
  index: LedgerIndex | null,
): UiState {
  const baselineT =
    step === 3 ? (index?.alarmsUpTo(state.cursor)[0]?.t ?? null) : null;
  const guide: GuideState = { status: 'running', step, baselineT };
  const note = foremanNoteFor(step, state, index);
  return withPolite(
    {
      ...state,
      guide,
      guideProgress: progressFor(guide, state.guideProgress),
    },
    copy.foreman.announce(step, note.title, note.text),
    { cursor: note.cursorRef },
  );
}

function indexOf(state: UiState): LedgerIndex | null {
  return state.load.status === 'ready' ? state.load.data.index : null;
}

/** `coldOpenDismissed`: starts at step 1, resumes at a stored step, or stays off (16.1). */
export function startFromProgress(state: UiState): UiState {
  const progress = state.guideProgress;
  if (progress.kind === 'not-started')
    return beginStep(state, 1, indexOf(state));
  if (progress.kind === 'step') {
    return beginStep(state, progress.step, indexOf(state));
  }
  return state;
}

/** The guide actions that do not depend on the loaded case. */
export function applyGuideAction(state: UiState, action: Action): UiState {
  switch (action.type) {
    case 'guideAcknowledged':
      // In `running` the step 1 predicate completes it after this rule (advanceGuide).
      return state.guide.status === 'closing'
        ? {
            ...state,
            guide: { status: 'off' },
            guideProgress: { kind: 'done' },
          }
        : state;
    case 'guideSkipped':
      return state.guide.status === 'off'
        ? state
        : {
            ...state,
            guide: { status: 'off' },
            guideProgress: { kind: 'skipped' },
          };
    case 'guideReplayed':
      return beginStep(state, 1, indexOf(state));
    default:
      return state;
  }
}

const MANUAL_CURSOR_ACTIONS: ReadonlySet<Action['type']> = new Set([
  'cursorSet',
  'cursorStepped',
  'previousEvent',
  'eventJump',
  'knownEndJump',
]);

/** Does the action complete the active step? A pure predicate on (prev, next, action). */
export function stepCompleted(
  guide: Extract<GuideState, { status: 'running' }>,
  prev: UiState,
  next: UiState,
  action: Action,
): boolean {
  switch (guide.step) {
    case 1:
      return action.type === 'guideAcknowledged';
    case 2:
      return (
        prev.playback.status === 'paused' && next.playback.status === 'playing'
      );
    case 3:
      return (
        MANUAL_CURSOR_ACTIONS.has(action.type) &&
        next.cursor !== prev.cursor &&
        (guide.baselineT === null || next.cursor < guide.baselineT)
      );
    case 4:
      return (
        (action.type === 'narrationReceived' &&
          next.testimony !== prev.testimony) ||
        (action.type === 'roomWitnessActivated' &&
          action.reuse === 'reuse-exchange' &&
          next.witnessPanel.revealSeq !== null)
      );
    case 5:
      return next.pinSet.some((id) => !prev.pinSet.includes(id));
    case 6:
      return !prev.notebook.open && next.notebook.open;
    case 7:
      return next.current !== null && next.current.seq !== prev.current?.seq;
  }
}

/**
 * The reducer post-step (design, State model). Returns `next` unchanged unless
 * the guide is running and the active step's predicate holds. No predicate
 * reads a clock, so no step completes by a timer (16.3).
 */
export function advanceGuide(
  prev: UiState,
  next: UiState,
  action: Action,
  data: CaseData | null,
): UiState {
  const index = data?.index ?? null;
  const guide = next.guide;
  // The case finished loading while step 3 was waiting for its baseline.
  if (
    action.type === 'loadSucceeded' &&
    guide.status === 'running' &&
    guide.step === 3 &&
    index !== null
  ) {
    return {
      ...next,
      guide: {
        ...guide,
        baselineT: index.alarmsUpTo(next.cursor)[0]?.t ?? null,
      },
    };
  }
  // A rule that already changed the guide (skip, replay, start) is not a completion.
  if (guide.status !== 'running' || prev.guide !== guide) return next;
  if (!stepCompleted(guide, prev, next, action)) return next;
  if (guide.step < GUIDE_STEP_COUNT) {
    return beginStep(next, (guide.step + 1) as GuideStep, index);
  }
  const verdict = next.current?.result.verdict;
  if (verdict === undefined) return next;
  const closing: GuideState = { status: 'closing', verdict };
  const note = foremanNoteFor(verdict, next, index);
  return withPolite(
    {
      ...next,
      guide: closing,
      guideProgress: progressFor(closing, next.guideProgress),
    },
    copy.foreman.announce(GUIDE_STEP_COUNT, note.title, note.text),
    { cursor: 0 },
  );
}
