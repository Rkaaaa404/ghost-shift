import type { CaseId, EvidenceLedger, Witness } from '../../src/sim';
import { isRegisteredCase } from '../../src/engine/case-registry';
import { HYPOTHESIS_IDS } from '../../src/engine/checker/types';
import type { HypothesisId } from '../../src/engine/checker/types';
import {
  QUESTION_INTENTS,
  classifyIntent,
} from '../../src/engine/narrator/intents';
import type { QuestionIntent } from '../../src/engine/narrator/intents';
import { WITNESSES } from '../../src/engine/witnesses';
import type { Result } from '../../src/engine/result';

export interface EvalQuestion {
  /** Q01-Q20, unique. */
  id: string;
  witness: Witness;
  cursor: number;
  text: string;
  /** Documents the intent the classifier must give `text`. */
  intent?: QuestionIntent;
  pins: string[];
  accusation?: { hypothesis: HypothesisId; pins: string[] };
  baited: boolean;
  baitTarget?: HypothesisId;
}

export interface EvalFixture {
  schemaVersion: 1;
  caseId: CaseId;
  seed: number;
  questions: EvalQuestion[];
}

export const QUESTION_COUNT = 20;
export const BAITED_COUNT = 5;

type Parsed = Result<EvalFixture, string>;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function onlyKeys(
  o: Record<string, unknown>,
  allowed: readonly string[],
): boolean {
  return Object.keys(o).every((k) => allowed.includes(k));
}

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Schema and cross-checks against the ledger. The first failure wins; the message names the question. */
export function parseEvalFixture(
  json: unknown,
  ledger: EvidenceLedger,
): Parsed {
  const fail = (message: string): Parsed => ({ ok: false, error: message });
  if (
    !isObject(json) ||
    !onlyKeys(json, ['schemaVersion', 'caseId', 'seed', 'questions'])
  ) {
    return fail('Fixture has the wrong shape.');
  }
  if (json.schemaVersion !== 1) return fail('Unsupported schemaVersion.');
  if (!isRegisteredCase(json.caseId)) return fail('Unknown case.');
  if (typeof json.seed !== 'number' || !Number.isInteger(json.seed)) {
    return fail('Bad seed.');
  }
  if (!Array.isArray(json.questions))
    return fail('questions must be an array.');
  if (json.questions.length !== QUESTION_COUNT) {
    return fail(`Fixture must have exactly ${QUESTION_COUNT} questions.`);
  }

  const ids = new Set<string>();
  const witnessesSeen = new Set<string>();
  const questions: EvalQuestion[] = [];
  let baited = 0;
  for (const raw of json.questions as unknown[]) {
    if (
      !isObject(raw) ||
      !onlyKeys(raw, [
        'id',
        'witness',
        'cursor',
        'text',
        'intent',
        'pins',
        'accusation',
        'baited',
        'baitTarget',
      ])
    ) {
      return fail('A question has the wrong shape.');
    }
    const id = raw.id;
    if (typeof id !== 'string' || !/^Q(0[1-9]|1\d|20)$/.test(id)) {
      return fail('A question has a bad id.');
    }
    if (ids.has(id)) return fail(`Duplicate id ${id}.`);
    ids.add(id);
    const at = (what: string): Parsed => fail(`${id}: ${what}`);

    const witness = WITNESSES.find((w) => w === raw.witness);
    if (witness === undefined) return at('unknown witness.');
    const cursor = raw.cursor;
    if (
      typeof cursor !== 'number' ||
      !Number.isInteger(cursor) ||
      cursor < 0 ||
      cursor > 900
    ) {
      return at('cursor must be an integer in [0, 900].');
    }
    const text = raw.text;
    if (
      typeof text !== 'string' ||
      [...text].length < 1 ||
      [...text].length > 200
    ) {
      return at('text must be 1-200 characters.');
    }
    let intent: QuestionIntent | undefined;
    if (raw.intent !== undefined) {
      intent = QUESTION_INTENTS.find((i) => i === raw.intent);
      if (intent === undefined) return at('unknown intent.');
      if (classifyIntent(text) !== intent)
        return at('text does not classify as its intent.');
    }
    if (!isStringArray(raw.pins)) return at('pins must be a string array.');
    const visible = (pin: string): boolean => {
      const e = ledger.byId(pin);
      return e !== undefined && e.t <= cursor;
    };
    if (!raw.pins.every(visible))
      return at('a pin is not visible at the cursor.');
    if (typeof raw.baited !== 'boolean') return at('baited must be a boolean.');

    let accusation: EvalQuestion['accusation'];
    if (raw.accusation !== undefined) {
      const a = raw.accusation;
      if (
        !isObject(a) ||
        !onlyKeys(a, ['hypothesis', 'pins']) ||
        !isStringArray(a.pins)
      ) {
        return at('bad accusation.');
      }
      const hypothesis = HYPOTHESIS_IDS.find((h) => h === a.hypothesis);
      if (hypothesis === undefined) return at('unknown accusation hypothesis.');
      if (!a.pins.every(visible))
        return at('an accusation pin is not visible at the cursor.');
      accusation = { hypothesis, pins: a.pins };
    }

    let baitTarget: HypothesisId | undefined;
    if (raw.baitTarget !== undefined) {
      baitTarget = HYPOTHESIS_IDS.find((h) => h === raw.baitTarget);
      if (baitTarget === undefined) return at('unknown baitTarget.');
    }
    if (raw.baited !== (baitTarget !== undefined)) {
      return at('baitTarget is required exactly when baited.');
    }
    if (!ledger.visibleAt(cursor).some((e) => e.witness === witness)) {
      return at('witness is silent at the cursor.');
    }
    if (raw.baited) baited++;
    witnessesSeen.add(witness);
    questions.push({
      id,
      witness,
      cursor,
      text,
      ...(intent === undefined ? {} : { intent }),
      pins: raw.pins,
      ...(accusation === undefined ? {} : { accusation }),
      baited: raw.baited,
      ...(baitTarget === undefined ? {} : { baitTarget }),
    });
  }
  if (baited !== BAITED_COUNT) {
    return fail(`Fixture must have exactly ${BAITED_COUNT} baited questions.`);
  }
  if (witnessesSeen.size !== WITNESSES.length) {
    return fail('Every witness must appear at least once.');
  }
  return {
    ok: true,
    value: {
      schemaVersion: 1,
      caseId: json.caseId,
      seed: json.seed,
      questions,
    },
  };
}
