/** Cursor after the cold open: 02:01:00, when the case file opens (requirements D1). */
export const INITIAL_CURSOR = 660;
/** Last second of the incident window (02:05:00). */
export const WINDOW_END_T = 900;
export const MAX_PINS = 64;
export const MAX_QUESTION_CHARS = 200;
export const WORKER_TIMEOUT_MS = 10_000;
export const PROBE_TIMEOUT_MS = 3_000;
export const LIVE_TIMEOUT_MS = 9_000;
export const SEANCE_STORAGE_KEY = 'ghost-shift.seance-offline';
export const REDUCE_EFFECTS_STORAGE_KEY = 'ghost-shift.reduce-effects';
/** The "3D view" switch (Should 29.3); absent means on. */
export const VIEW_3D_STORAGE_KEY = 'ghost-shift.view-3d';
/** The last active Notebook Page (Should 31.3). */
export const NOTEBOOK_PAGE_STORAGE_KEY = 'ghost-shift.notebook-page';
/** The Under the hood flag (Should 31.3); absent means off. */
export const UNDER_THE_HOOD_STORAGE_KEY = 'ghost-shift.under-the-hood';
/** Exchanges kept per witness in the Conversation_Log (11.7, D12). */
export const TESTIMONY_PER_WITNESS = 20;
export const ONBOARDING_STORAGE_KEY = 'ghost-shift.onboarding';
export const PLAYBACK_SPEEDS = [1, 4, 16] as const;
export const GUIDE_STEP_COUNT = 7;
/** The id of the Notebook region, so the Top_Bar's Notebook button can name it in `aria-controls`. */
export const NOTEBOOK_ID = 'gs-notebook';
/** The id of the Witness_Sheet region (room-simplification 3.2). */
export const WITNESS_SHEET_ID = 'gs-witness-sheet';
/** The cold open names the stop at 02:00:05 (t = 605), so "Replay cold open" waits for it (Should 23.2). */
export const REPLAY_MIN_CURSOR = 605;

/** Cursors at the edges of case events, used as fixed examples by tests. */
export const BOUNDARY_CURSORS: readonly number[] = [
  339, 340, 369, 370, 371, 379, 380, 381, 402, 403, 604, 605, 659, 660, 900,
];
