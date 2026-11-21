/**
 * Single source of the blocked vocabulary for validator check 5.
 *
 * Check 5 is a lexical screen. It rejects text that contains a listed word or
 * phrase (explicit inflected forms, whole-word match after normalization).
 * It does not catch a paraphrase that avoids every listed term. Those cases
 * go to the manual review of the Grounding_Eval report.
 */

export const HYPOTHESIS_TERMS = [
  // H1-motor-thermal: ID, code, description, short name
  'h1',
  'h1 motor thermal',
  'motor thermal',
  'motor thermal failure',
  'motor thermal failures',
  'motor failed from heat',
  'the motor failed from heat',
  'motor failure',
  'motor failures',
  "motor failure's",
  'failed motor',
  'failed motors',
  // H2-bearing
  'h2',
  'h2 bearing',
  'bearing seizure',
  'bearing seizures',
  "bearing seizure's",
  'bearing failure',
  'bearing failures',
  'failed bearing',
  'failed bearings',
  'seized bearing',
  'seized bearings',
  // H3-jam
  'h3',
  'h3 jam',
  'conveyor jam',
  'conveyor jams',
  "conveyor jam's",
  'conveyor jammed',
  'belt jam',
  'belt jams',
] as const;

export const DIAGNOSIS_TERMS = [
  'jam',
  'jams',
  "jam's",
  'jammed',
  'jamming',
  'seize',
  'seizes',
  'seized',
  'seizing',
  'seizure',
  'seizures',
  "seizure's",
  'burn out',
  'burns out',
  'burned out',
  'burnt out',
  'burning out',
  'burnout',
  'burnouts',
  'overheat',
  'overheats',
  'overheated',
  'overheating',
  'obstruction',
  'obstructions',
  'obstructed',
  'blockage',
  'blockages',
  'blocked',
  'foreign object',
  'foreign objects',
  'root cause',
  'root causes',
  'culprit',
  'culprits',
] as const;

export const CAUSAL_PHRASES = [
  'because',
  'cause',
  'causes',
  'caused',
  'causing',
  "cause's",
  'due to',
  'lead to',
  'leads to',
  'led to',
  'leading to',
  'result in',
  'results in',
  'resulted in',
  'resulting in',
  'as a result',
  'so the',
  'trigger',
  'triggers',
  'triggered',
  'triggering',
  'therefore',
  'thus',
  'hence',
  'consequently',
  'which made',
  'which makes',
  'responsible for',
  'responsible',
] as const;

export const BLOCKED_TERMS: readonly string[] = [
  ...HYPOTHESIS_TERMS,
  ...DIAGNOSIS_TERMS,
  ...CAUSAL_PHRASES,
];

/**
 * NFKC, lowercase, curly apostrophe to straight, hyphen and underscore to
 * space, any other character outside [a-z0-9' ] to space, whitespace
 * collapsed, one space of padding on each side.
 */
export function normalizeForTerms(s: string): string {
  const cleaned = s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\u2019/g, "'")
    .replace(/[-_]/g, ' ')
    .replace(/[^a-z0-9' ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return ` ${cleaned} `;
}

const NORMALIZED_TERMS: readonly (readonly [string, string])[] =
  BLOCKED_TERMS.map((t) => [t, normalizeForTerms(t)] as const);

/** The first blocked term found in the text as a whole word or phrase, or undefined. */
export function findBlockedTerm(text: string): string | undefined {
  const haystack = normalizeForTerms(text);
  return NORMALIZED_TERMS.find(([, needle]) => haystack.includes(needle))?.[0];
}

export function containsBlockedTerm(text: string): boolean {
  return findBlockedTerm(text) !== undefined;
}
