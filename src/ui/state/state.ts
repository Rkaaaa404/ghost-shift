import type {
  CheckerResult,
  CoronerReport,
  H3Condition,
  HypothesisId,
  Narration,
  QuestionIntent,
  Verdict,
} from '../../engine';
import type { EvidenceId, Witness } from '../../sim';
import { INITIAL_CURSOR } from '../constants';
import type { CaseData } from '../data/load-case';

/** What a witness said, or that the witness did not answer. */
export type TestimonyBody = Narration | { kind: 'no-answer' };

export type ButtonIntent = Exclude<QuestionIntent, 'other'>;

/** What the log shows as the question. Free text stays in memory only (R9). */
export type QuestionLabel =
  { kind: 'intent'; intent: ButtonIntent } | { kind: 'text'; text: string };

export interface TestimonyRecord {
  seq: number;
  witness: Witness;
  /** The cursor the question was asked at. */
  cursor: number;
  question: QuestionLabel;
  body: TestimonyBody;
}

export type PlaybackSpeed = 1 | 4 | 16;
export interface PlaybackState {
  status: 'paused' | 'playing';
  speed: PlaybackSpeed;
  /** The deck's "Stop at alarms" switch (Should 30.1): playback pauses on an alarm's second. */
  stopAtAlarms: boolean;
}

export type NotebookPage = 'clues' | 'accuse';
export interface NotebookState {
  open: boolean;
  /** 'clues' at start; the last active page afterwards (8.5). */
  page: NotebookPage;
}

/** The Witness_Sheet: open or closed, its Under the hood disclosure, and an exchange shown again (D24). */
export interface WitnessPanelState {
  open: boolean;
  underTheHood: boolean;
  /** Seq of an existing exchange shown again by a room ask; null otherwise. */
  revealSeq: number | null;
}

/** One of the four live Leads (requirement 8.1). */
export type GuideStep = 1 | 2 | 3 | 4;
/** Guide_Progress, as stored (16.8). */
export type GuideProgress =
  | { kind: 'not-started' }
  | { kind: 'step'; step: GuideStep }
  | { kind: 'done' }
  | { kind: 'skipped' };
export type GuideState =
  | { status: 'off' }
  | { status: 'running'; step: GuideStep }
  | { status: 'closing'; verdict: Verdict };

export type HintTier = 1 | 2 | 3;
export type HintSituation =
  | 'solved'
  | 'not-visible'
  | 'find-change'
  | 'find-normal'
  | 'find-strain'
  | 'ready';
export interface HintsState {
  /** Highest tier opened per situation (18.1). */
  opened: Readonly<Partial<Record<HintSituation, HintTier>>>;
  /** Hint_Record: every opened tier, in order (18.8). */
  record: readonly HintTier[];
}

export interface Announcement {
  seq: number;
  text: string;
  /**
   * The cursor of the evidence the message reports. Moving the cursor before
   * it clears the message, because its text would otherwise keep later
   * evidence in the DOM (20.1). 0 for a message that reports none.
   */
  cursor: number;
  /** Times the player chose that appear in `text`; the live region marks each as such (20.4, D5). */
  playerTimes?: readonly string[];
  /**
   * 'alarm': announced by a one-second step across it (Should 24.7); the shell plays its cue.
   * 'shownAgain': a room ask showed an existing exchange (D24); the Conversation_Log scrolls to it again.
   */
  kind?: 'alarm' | 'shownAgain';
}

export type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; data: CaseData }
  | { status: 'error' };

export type EndpointState = 'unknown' | 'available' | 'unavailable';

export interface UiState {
  coldOpenDismissed: boolean;
  load: LoadState;
  /** Integer in [0, 900], starts at INITIAL_CURSOR. */
  cursor: number;
  /** Highest cursor reached (Should 24.2). */
  maxVisited: number;
  /** Insertion order, unique, at most 64. Cursor actions never touch it. */
  pinSet: readonly EvidenceId[];
  selectedWitness: Witness;
  selectedHypothesis: HypothesisId | null;
  pending: {
    seq: number;
    witness: Witness;
    cursor: number;
    question: QuestionLabel;
  } | null;
  /** Newest first, at most TESTIMONY_PER_WITNESS (20) per witness. */
  testimony: readonly TestimonyRecord[];
  /** Current_Result. */
  current: {
    seq: number;
    result: CheckerResult;
    /** The Hint_Record when the player accused (D16). */
    hintRecord: readonly HintTier[];
  } | null;
  checkerError: string | null;
  revealed: { forSeq: number; report: CoronerReport } | null;
  hintsShown: readonly H3Condition[];
  detail: { id: EvidenceId } | null;
  seanceOffline: boolean;
  endpoint: EndpointState;
  probeStarted: boolean;
  consecutiveFailures: number;
  announce: { polite: Announcement | null; verdict: Announcement | null };
  /** Monotonically increasing counter for results and announcements. */
  seq: number;
  playback: PlaybackState;
  notebook: NotebookState;
  witnessPanel: WitnessPanelState;
  guide: GuideState;
  guideProgress: GuideProgress;
  /** Leads satisfied so far, sorted and unique. Never stored (requirement 8.3). */
  leadsDone: readonly GuideStep[];
  /**
   * The earliest alarm the player has seen: the first alarm at or before any
   * Cursor reached. Updated at the Cursor only, so it never depends on evidence
   * after the Cursor. Null until an alarm is at or before the Cursor. Never rendered.
   */
  seenAlarmT: number | null;
  hints: HintsState;
  /** Successful accused actions (14.3). */
  accusationCount: number;
}

export type Phase = 'cold-open' | 'loading' | 'load-error' | 'investigation';

export function createInitialState(options: {
  seanceOffline: boolean;
  guideProgress?: GuideProgress;
  /** The stored last Page (Should 31.3); Clues when absent. */
  notebookPage?: NotebookPage;
  /** The stored Under the hood flag (Should 31.3); off when absent. */
  underTheHood?: boolean;
}): UiState {
  return {
    coldOpenDismissed: false,
    load: { status: 'loading' },
    cursor: INITIAL_CURSOR,
    maxVisited: INITIAL_CURSOR,
    pinSet: [],
    selectedWitness: 'drive',
    selectedHypothesis: null,
    pending: null,
    testimony: [],
    current: null,
    checkerError: null,
    revealed: null,
    hintsShown: [],
    detail: null,
    seanceOffline: options.seanceOffline,
    endpoint: 'unknown',
    probeStarted: false,
    consecutiveFailures: 0,
    announce: { polite: null, verdict: null },
    seq: 0,
    playback: { status: 'paused', speed: 1, stopAtAlarms: false },
    notebook: {
      open: false,
      page: options.notebookPage ?? 'clues',
    },
    witnessPanel: {
      open: false,
      underTheHood: options.underTheHood ?? false,
      revealSeq: null,
    },
    guide: { status: 'off' },
    guideProgress: options.guideProgress ?? { kind: 'not-started' },
    leadsDone: [],
    seenAlarmT: null,
    hints: { opened: {}, record: [] },
    accusationCount: 0,
  };
}

/** The screen to show, derived from the state. */
export function phaseOf(state: UiState): Phase {
  if (!state.coldOpenDismissed) return 'cold-open';
  switch (state.load.status) {
    case 'loading':
      return 'loading';
    case 'error':
      return 'load-error';
    case 'ready':
      return 'investigation';
  }
}
