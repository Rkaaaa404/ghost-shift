import type { Verdict } from '../../engine';
import { GUIDE_STEP_COUNT } from '../constants';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import type { LedgerIndex } from '../data/ledger-index';
import type { Action } from '../state/actions';
import { withPolite } from '../state/announce';
import { effectiveResult } from '../state/selectors';
import type {
  GuideProgress,
  GuideState,
  GuideStep,
  UiState,
} from '../state/state';
import {
  LEADS,
  latchLeads,
  noteSeenAlarm,
  openLead,
} from './leads';

/** A note to show: a Lead, or the closing note chosen by the verdict word (8.5). */
export type NoteKey = GuideStep | Verdict;

export interface ForemanNote {
  title: string;
  text: string;
  /**
   * The cursor of the evidence the note refers to: the t of the earliest alarm
   * visible at the Cursor for the Lead 2 alarm variant, else 0. Used as the
   * announcement cursor, so moving before it clears the message (8.11).
   */
  cursorRef: number;
}

function isLead(key: NoteKey): key is GuideStep {
  return typeof key === 'number';
}

/**
 * The note for a Lead or a closing verdict. Lead 2 has two variants, chosen by
 * an alarm visible at the Cursor (8.11). It reads the index only through
 * `alarmsUpTo(cursor)`, so it cannot depend on later evidence.
 */
export function foremanNoteFor(
  key: NoteKey,
  state: Pick<UiState, 'cursor'>,
  index: LedgerIndex | null,
): ForemanNote {
  if (!isLead(key)) {
    return { ...copy.foreman.closing[key], cursorRef: 0 };
  }
  const lead = copy.foreman.leads[key - 1] as { title: string; text: string };
  if (key !== 2) return { ...lead, cursorRef: 0 };
  const first = index?.alarmsUpTo(state.cursor)[0];
  if (first === undefined) {
    return { title: lead.title, text: copy.foreman.lead2NoAlarm, cursorRef: 0 };
  }
  return { title: lead.title, text: lead.text, cursorRef: Math.max(0, first.t) };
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

/** Names of the controls a Lead can point at (the Highlight table). */
export type GuideTarget =
  | 'rewind'
  | 'track'
  | 'room-witness'
  | 'first-pin'
  | 'notebook-button'
  | 'accuse-tab';

/**
 * The controls to outline for the open Lead. Closed-panel redirects: the Accuse
 * tab while the Notebook is closed moves to the Notebook button, and a Pin the
 * sheet does not show moves to the room's Witness control (8.8). The first-pin
 * redirect for a sheet with no Pin is applied by the room from what the sheet reports.
 */
export function highlightTargets(
  guide: GuideState,
  panels: { notebookOpen: boolean; sheetOpen: boolean },
): ReadonlySet<GuideTarget> {
  if (guide.status !== 'running') return new Set();
  switch (guide.step) {
    case 1:
    case 4:
      return new Set<GuideTarget>([
        panels.notebookOpen ? 'accuse-tab' : 'notebook-button',
      ]);
    case 2:
      return new Set<GuideTarget>(['track', 'rewind']);
    case 3:
      return new Set<GuideTarget>([
        panels.sheetOpen ? 'first-pin' : 'room-witness',
      ]);
  }
}

/** Guide_Progress as the string stored under `ghost-shift.onboarding` (8.10). */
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

/**
 * Anything that is not a known string reads as not started (8.10). A stored
 * `step-n` for n from 5 to 7 reads as `step-4`, from an older seven-step guide.
 */
export function progressFromStorage(value: unknown): GuideProgress {
  if (value === 'done') return { kind: 'done' };
  if (value === 'skipped') return { kind: 'skipped' };
  if (typeof value === 'string') {
    const m = /^step-(\d+)$/.exec(value);
    if (m !== null) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 7) {
        return { kind: 'step', step: Math.min(n, GUIDE_STEP_COUNT) as GuideStep };
      }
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
 * Starts a running Lead and makes the one polite announcement (8.9). The
 * announcement is the only message a Lead change makes.
 */
export function beginLead(
  state: UiState,
  lead: GuideStep,
  index: LedgerIndex | null,
): UiState {
  const guide: GuideState = { status: 'running', step: lead };
  const note = foremanNoteFor(lead, state, index);
  return withPolite(
    {
      ...state,
      guide,
      guideProgress: progressFor(guide, state.guideProgress),
    },
    copy.foreman.announce(lead, note.title, note.text),
    { cursor: note.cursorRef },
  );
}

function indexOf(state: UiState): LedgerIndex | null {
  return state.load.status === 'ready' ? state.load.data.index : null;
}

/** Adds Leads 1 to n-1 to `leadsDone`: a stored `step-n` resumes with them done (8.10). */
function markBelow(state: UiState, step: GuideStep): UiState {
  const done = new Set<GuideStep>(state.leadsDone);
  for (const lead of LEADS) if (lead < step) done.add(lead);
  return { ...state, leadsDone: [...done].sort((a, b) => a - b) };
}

/** Starts the guide at the open Lead, or leaves it off when every Lead is done. */
function beginOpenLead(state: UiState, index: LedgerIndex | null): UiState {
  const open = openLead(state.leadsDone);
  return open === null ? state : beginLead(state, open, index);
}

/** `coldOpenDismissed`: starts at the open Lead, resumes a stored step, or stays off (8.10). */
export function startFromProgress(state: UiState): UiState {
  const progress = state.guideProgress;
  if (progress.kind === 'done' || progress.kind === 'skipped') return state;
  const index = indexOf(state);
  const marked =
    progress.kind === 'step' ? markBelow(state, progress.step) : state;
  return beginOpenLead(latchLeads(marked, index), index);
}

/** `guideReplayed`: clears Leads_Done, keeps the case, skips satisfied Leads (8.9). */
function replayGuide(state: UiState): UiState {
  const index = indexOf(state);
  const latched = latchLeads({ ...state, leadsDone: [] }, index);
  if (openLead(latched.leadsDone) !== null) {
    return beginOpenLead(latched, index);
  }
  return {
    ...latched,
    guide: { status: 'off' },
    guideProgress: { kind: 'done' },
  };
}

/** The guide actions that do not depend on the loaded case. */
export function applyGuideAction(state: UiState, action: Action): UiState {
  switch (action.type) {
    case 'guideAcknowledged':
      // The closing note's "Close guide" button.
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
      return replayGuide(state);
    default:
      return state;
  }
}

/** A Playback tick raises the Cursor. It may not latch a Lead (8.4). */
function latchFor(action: Action, next: UiState, index: LedgerIndex | null): UiState {
  return action.type === 'playbackTick'
    ? noteSeenAlarm(next, index)
    : latchLeads(next, index);
}

function closeWith(
  state: UiState,
  verdict: Verdict,
  index: LedgerIndex | null,
): UiState {
  const closing: GuideState = { status: 'closing', verdict };
  const note = foremanNoteFor(verdict, state, index);
  return withPolite(
    {
      ...state,
      guide: closing,
      guideProgress: progressFor(closing, state.guideProgress),
    },
    copy.foreman.announce(GUIDE_STEP_COUNT, note.title, note.text),
    { cursor: 0 },
  );
}

/**
 * The reducer post-step (design, State model). It latches the Leads that the
 * new state satisfies, whether or not the guide runs. Then, while the guide
 * runs, it moves to the open Lead, or shows the closing note when Lead 4 has
 * just been satisfied. No predicate reads a clock, so no Lead completes by a timer (8.4).
 */
export function advanceGuide(
  prev: UiState,
  next: UiState,
  action: Action,
  data: CaseData | null,
): UiState {
  const index = data?.index ?? null;
  // An action that changed nothing cannot satisfy a new Lead (the last state latched them).
  if (index === null || next === prev) return next;
  const latched = latchFor(action, next, index);
  const guide = latched.guide;
  // A rule that already changed the guide (skip, replay, start) is not a Lead change.
  if (guide.status !== 'running' || prev.guide !== guide) return latched;
  const lead4Now =
    latched.leadsDone.includes(4) && !prev.leadsDone.includes(4);
  const verdict = effectiveResult(latched)?.result.verdict;
  if (lead4Now && verdict !== undefined) {
    return closeWith(latched, verdict, index);
  }
  const open = openLead(latched.leadsDone);
  if (open !== null && open !== guide.step) {
    return beginLead(latched, open, index);
  }
  return latched;
}
