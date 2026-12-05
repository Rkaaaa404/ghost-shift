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
export { narrate } from './narrator/narrate';
export { templateTestimony } from './narrator/template';
export { parseTestimonyCache } from './narrator/cache';
export type { TestimonyCache, CacheParseError } from './narrator/cache';
export { createFakeProvider } from './narrator/providers/fake';
export type { FakeProvider, FakeStep } from './narrator/providers/fake';
export type {
  NarratorProvider,
  RenderedPrompt,
} from './narrator/providers/provider';
export type {
  AttemptRecord,
  NarrateDeps,
  NarrateInputError,
  NarrateRequest,
  Narration,
  NarrationSource,
  Question,
  QuestionIntent,
  VerdictContext,
} from './narrator/types';
export { CASE_1_ENGINE } from './case-1';
export { WITNESSES, WITNESS_NAMES, SIGNALS_BY_WITNESS } from './witnesses';
export { QUESTION_INTENTS } from './narrator/intents';
export { formatValue, wallClock } from './format';
export { effectiveVerdict } from './narrator/types';
export {
  getEngineCase,
  isRegisteredCase,
  registeredCaseIds,
} from './case-registry';
export type { EngineCase } from './case-registry';
