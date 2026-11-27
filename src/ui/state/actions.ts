import type { H3Condition, HypothesisId } from '../../engine';
import type { Witness } from '../../sim';
import type { CaseData } from '../data/load-case';
import type { RoomAskDecision } from '../room/room-ask';
import type {
  NotebookPage,
  PlaybackSpeed,
  QuestionLabel,
  TestimonyBody,
} from './state';

/** How a live request ended, for the failure counter (11.9). */
export type LiveOutcome = 'skipped' | 'ok' | 'failed' | 'aborted';

export type Action =
  | { type: 'coldOpenDismissed' }
  | { type: 'loadSucceeded'; data: CaseData }
  | { type: 'loadFailed' }
  | { type: 'retryRequested' }
  | { type: 'cursorSet'; t: number }
  | { type: 'cursorStepped'; delta: number }
  | { type: 'previousEvent' }
  | { type: 'eventJump'; t: number }
  | { type: 'pin'; id: string }
  | { type: 'unpin'; id: string }
  | { type: 'pinsCleared' }
  | { type: 'witnessSelected'; witness: Witness }
  | {
      type: 'questionSent';
      seq: number;
      witness: Witness;
      cursor: number;
      question: QuestionLabel;
    }
  | {
      type: 'narrationReceived';
      seq: number;
      body: TestimonyBody;
      live: LiveOutcome;
    }
  | { type: 'probeStarted' }
  | { type: 'probeFinished'; available: boolean }
  | { type: 'seanceToggled' }
  | { type: 'hypothesisSelected'; hypothesis: HypothesisId }
  | { type: 'accused' }
  | { type: 'revealRequested' }
  | { type: 'hintShown'; condition: H3Condition }
  | { type: 'detailOpened'; id: string }
  | { type: 'detailClosed' }
  | { type: 'playToggled' }
  | { type: 'playbackTick' }
  | { type: 'speedSet'; speed: PlaybackSpeed }
  | { type: 'playbackPaused' }
  | { type: 'stopAtAlarmsToggled' }
  | { type: 'knownEndJump' }
  | { type: 'notebookOpened'; page?: NotebookPage }
  | { type: 'notebookClosed' }
  | { type: 'pageSelected'; page: NotebookPage }
  | { type: 'underTheHoodToggled' }
  | { type: 'witnessPanelClosed' }
  | { type: 'witnessHoodToggled' }
  | { type: 'roomWitnessActivated'; witness: Witness; reuse: RoomAskDecision }
  | { type: 'guideAcknowledged' }
  | { type: 'guideSkipped' }
  | { type: 'guideReplayed' }
  | { type: 'hintTierOpened'; tier: 1 | 2 }
  | { type: 'hintAnswerConfirmed' };
