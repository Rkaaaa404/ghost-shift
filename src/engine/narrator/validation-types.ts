/** 1 uncited, 2 unknown or future ID, 3 other witness, 4 number, 5 causal or diagnosis term, 6 format. */
export type ValidationCheck = 1 | 2 | 3 | 4 | 5 | 6;

export interface ValidationFailure {
  check: ValidationCheck;
  /** Null for failures that concern the whole response (check 6). */
  claimIndex: number | null;
  /** The offending ID, number, or term, for the eval report. Never logged by the adapter. */
  token?: string;
}
