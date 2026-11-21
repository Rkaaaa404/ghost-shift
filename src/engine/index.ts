/** Client-safe barrel for the investigation engine. */
export { check, reveal } from './checker/check';
export { HYPOTHESIS_IDS, BAD_PINS_MESSAGE } from './checker/types';
export type {
  Accusation,
  CheckerInputError,
  CheckerResult,
  CoronerReport,
  CoronerStep,
  CoronerStepId,
  H3Condition,
  HypothesisId,
  MissingEvidenceItem,
  ReportOptions,
  RevealError,
  Verdict,
} from './checker/types';
export type { Result } from './result';
export { validateResponse, validateFlavor } from './narrator/validator';
export type {
  FlavorContext,
  ValidationCheck,
  ValidationContext,
  ValidationFailure,
  ValidationResult,
} from './narrator/validator';
export type { Claim, NarratorResponse } from './narrator/schema';
