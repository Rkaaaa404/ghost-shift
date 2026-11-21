import { DIAGNOSIS_TERMS, HYPOTHESIS_TERMS } from './blocked-terms';

export const QUESTION_INTENTS = [
  'observe',
  'timeline',
  'baseline',
  'peak',
  'cause',
  'accuse',
  'other',
] as const;

export type QuestionIntent = (typeof QUESTION_INTENTS)[number];

/** Intents that ask for a cause or a culprit. Without a supported verdict they are `unsupported`. */
export const CAUSE_SEEKING: ReadonlySet<QuestionIntent> = new Set([
  'cause',
  'accuse',
]);

/** Intents that have cache entries. */
export const CACHEABLE_INTENTS: readonly QuestionIntent[] = [
  'observe',
  'timeline',
  'baseline',
  'peak',
  'cause',
  'accuse',
];

/** Every witness's default intent for the cache fallback tier. */
export const DEFAULT_INTENT: QuestionIntent = 'observe';

function normalize(text: string): string {
  const cleaned = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\u2019/g, "'")
    .replace(/[-_]/g, ' ')
    .replace(/[^a-z0-9' ?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return ` ${cleaned} `;
}

const phrase = (p: string): string => ` ${p} `;

const ACCUSE: readonly string[] = [
  ...HYPOTHESIS_TERMS,
  ...DIAGNOSIS_TERMS,
  'was it',
  'is it',
  'could it',
  'was this',
  'it was the',
  'fail',
  'failed',
  'failure',
  'fault',
  'faulty',
  'broken',
  'broke',
  'blame',
  'culprit',
  'guilty',
  'lying',
  'liar',
];
const CAUSE: readonly string[] = [
  'why',
  'cause',
  'causes',
  'caused',
  'reason',
  'because',
  'explain',
  'how come',
  'what made',
  'what stopped',
];
const PEAK: readonly string[] = [
  'highest',
  'lowest',
  'max',
  'maximum',
  'min',
  'minimum',
  'peak',
  'hottest',
  'fastest',
  'slowest',
  'how high',
  'how hot',
  'how fast',
  'how low',
  'how much',
];
const TIMELINE: readonly string[] = [
  'when',
  'what time',
  'first',
  'start',
  'started',
  'begin',
  'began',
  'change',
  'changed',
  'after',
  'order',
  'sequence',
];
const BASELINE: readonly string[] = [
  'normal',
  'usual',
  'usually',
  'before',
  'earlier',
  'history',
  'trend',
  'baseline',
  'steady',
  'yesterday',
];
const OBSERVE: readonly string[] = [
  'see',
  'saw',
  'seen',
  'read',
  'reading',
  'readings',
  'measure',
  'measured',
  'show',
  'tell',
  'notice',
  'noticed',
  'hear',
  'heard',
  'write',
  'wrote',
  'note',
  'status',
  'now',
  'what happened',
];

const RULES: readonly (readonly [QuestionIntent, readonly string[]])[] = [
  ['accuse', ACCUSE],
  ['cause', CAUSE],
  ['peak', PEAK],
  ['timeline', TIMELINE],
  ['baseline', BASELINE],
  ['observe', OBSERVE],
];

const normalizedRules = RULES.map(
  ([intent, terms]) =>
    [intent, terms.map((t) => phrase(normalize(t).trim()))] as const,
);

/** Maps free question text to exactly one intent. Total and pure. */
export function classifyIntent(text: string): QuestionIntent {
  const haystack = normalize(text).replace(/\?/g, ' ').replace(/\s+/g, ' ');
  for (const [intent, terms] of normalizedRules) {
    if (terms.some((t) => haystack.includes(t))) return intent;
  }
  return 'other';
}
