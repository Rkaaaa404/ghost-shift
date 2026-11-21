import type {
  CheckerResult,
  CoronerReport,
  H3Condition,
  HypothesisId,
  Narration,
} from '../../engine';
import type { EvidenceId, Witness } from '../../sim';
import { INITIAL_CURSOR } from '../constants';
import type { CaseData } from '../data/load-case';

/** What a witness said, or that the witness did not answer. */
export type TestimonyBody = Narration | { kind: 'no-answer' };

export interface TestimonyRecord {
  seq: number;
  witness: Witness;
  /** The cursor the question was asked at. */
  cursor: number;
  body: TestimonyBody;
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
  /** A time the player chose that appears in 	ext; the live region marks it as such (20.4). */
  playerTime?: string;
  /** Set for the alarm announced by a one-second step across it (Should 24.7); the shell plays its cue. */
  kind?: 'alarm';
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
  pending: { seq: number; witness: Witness; cursor: number } | null;
  /** Newest first, at most TESTIMONY_PER_WITNESS per witness. */
  testimony: readonly TestimonyRecord[];
  /** Current_Result. */
  current: { seq: number; result: CheckerResult } | null;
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
}

export type Phase = 'cold-open' | 'loading' | 'load-error' | 'investigation';

export function createInitialState(options: {
  seanceOffline: boolean;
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
