import { getEngineCase, isRegisteredCase } from '../../src/engine';
import type { Question, QuestionIntent } from '../../src/engine';
import type { CaseId, Witness } from '../../src/sim';
import { err, ok } from '../../src/engine/result';
import type { Result } from '../../src/engine/result';
import { QUESTION_INTENTS } from '../../src/engine/narrator/intents';
import { WITNESSES } from '../../src/engine/witnesses';

export const MAX_BODY_BYTES = 4096;
const MAX_PINS = 64;
const MAX_QUESTION_CHARS = 400;
const MAX_HYPOTHESIS_CHARS = 40;
const PIN_PATTERN = /^EV-[A-Z0-9-]{1,24}$/;

export interface ParsedAccusation {
  hypothesis: string;
  pins: string[];
  cursor: number;
}

export interface ParsedNarrateBody {
  caseId: CaseId;
  witness: Witness;
  cursor: number;
  pins: string[];
  question: Question;
  accusation?: ParsedAccusation;
}

export interface HttpReject {
  status: 400 | 405 | 413;
  message: string;
}

const REJECT_405: HttpReject = { status: 405, message: 'Method not allowed' };
const REJECT_413: HttpReject = { status: 413, message: 'Payload too large' };
const REJECT_400: HttpReject = { status: 400, message: 'Bad request' };

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function hasKeys(
  o: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[] = [],
): boolean {
  const keys = Object.keys(o);
  return (
    required.every((k) => keys.includes(k)) &&
    keys.every((k) => required.includes(k) || optional.includes(k))
  );
}

function isCursor(v: unknown, windowEndT: number): v is number {
  return (
    Number.isInteger(v) && (v as number) >= 0 && (v as number) <= windowEndT
  );
}

function parsePins(v: unknown): string[] | null {
  if (!Array.isArray(v) || v.length > MAX_PINS) return null;
  for (const p of v) {
    if (typeof p !== 'string' || !PIN_PATTERN.test(p)) return null;
  }
  return v as string[];
}

function parseQuestion(v: unknown): Question | null {
  if (!isObject(v)) return null;
  if (hasKeys(v, ['intent'])) {
    const intent = v.intent;
    return typeof intent === 'string' &&
      (QUESTION_INTENTS as readonly string[]).includes(intent)
      ? { intent: intent as QuestionIntent }
      : null;
  }
  if (hasKeys(v, ['text'])) {
    return typeof v.text === 'string' && v.text.length <= MAX_QUESTION_CHARS
      ? { text: v.text }
      : null;
  }
  return null;
}

function parseAccusation(
  v: unknown,
  windowEndT: number,
): ParsedAccusation | null {
  if (!isObject(v) || !hasKeys(v, ['hypothesis', 'pins', 'cursor'])) {
    return null;
  }
  const pins = parsePins(v.pins);
  if (
    typeof v.hypothesis !== 'string' ||
    v.hypothesis.length > MAX_HYPOTHESIS_CHARS ||
    pins === null ||
    !isCursor(v.cursor, windowEndT)
  ) {
    return null;
  }
  return { hypothesis: v.hypothesis, pins, cursor: v.cursor };
}

/** Reads at most MAX_BODY_BYTES + 1 bytes; null means the body is too large. */
async function readLimited(request: Request): Promise<string | null> {
  if (request.body === null) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Validates method, content type, size and every field. Rejections carry a
 * status and a generic message only.
 */
export async function parseNarrateBody(
  request: Request,
): Promise<Result<ParsedNarrateBody, HttpReject>> {
  if (request.method !== 'POST') return err(REJECT_405);
  const type = request.headers.get('content-type') ?? '';
  if (!type.toLowerCase().startsWith('application/json')) {
    return err(REJECT_400);
  }
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return err(REJECT_413);
  }
  const text = await readLimited(request);
  if (text === null) return err(REJECT_413);

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return err(REJECT_400);
  }
  if (
    !isObject(json) ||
    !hasKeys(json, ['caseId', 'witness', 'cursor', 'pins', 'question'], ['accusation'])
  ) {
    return err(REJECT_400);
  }
  const { caseId, witness, cursor } = json;
  if (typeof caseId !== 'string' || !isRegisteredCase(caseId)) {
    return err(REJECT_400);
  }
  const { windowEndT } = getEngineCase(caseId).config;
  const pins = parsePins(json.pins);
  const question = parseQuestion(json.question);
  if (
    typeof witness !== 'string' ||
    !(WITNESSES as readonly string[]).includes(witness) ||
    !isCursor(cursor, windowEndT) ||
    pins === null ||
    question === null
  ) {
    return err(REJECT_400);
  }
  const body: ParsedNarrateBody = {
    caseId,
    witness: witness as Witness,
    cursor,
    pins,
    question,
  };
  if ('accusation' in json) {
    const accusation = parseAccusation(json.accusation, windowEndT);
    if (accusation === null) return err(REJECT_400);
    body.accusation = accusation;
  }
  return ok(body);
}
