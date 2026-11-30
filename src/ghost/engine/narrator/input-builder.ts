import type { EvidenceEntry, EvidenceLedger, Witness } from '../../sim';
import type { Bands, CaseConfig } from '../case-config';
import { BAD_PINS_MESSAGE } from '../checker/types';
import { wallClock } from '../format';
import { err, ok } from '../result';
import type { Result } from '../result';
import {
  SENSOR_WITNESSES,
  SIGNALS_BY_WITNESS,
  WITNESSES,
  WITNESS_NAMES,
} from '../witnesses';
import { QUESTION_INTENTS, classifyIntent } from './intents';
import type {
  NarrateInputError,
  NarrateRequest,
  NarratorEvidence,
  NarratorInput,
} from './types';
import { effectiveVerdict } from './types';

/** Upper bound on the own-witness selection; at least the largest Mandatory_Entries set (9). */
export const SELECTION_BOUND = 12;
export const MAX_QUESTION_CHARS = 200;

function fail(
  code: NarrateInputError['code'],
  message: string,
): { ok: false; error: NarrateInputError } {
  return err({ kind: 'narrate-input-error', code, message });
}

function compare(a: EvidenceEntry, b: EvidenceEntry): number {
  if (a.t !== b.t) return a.t - b.t;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** In-band test over the case bands (STS: the healthy word). Kept local to respect the import allow-list. */
function inBand(e: EvidenceEntry, bands: Bands): boolean {
  if (e.kind !== 'sample' && e.kind !== 'trend') return false;
  if (e.code === 'STS') return e.raw === bands.STS;
  const [lo, hi] = bands[e.code];
  return e.raw >= lo && e.raw <= hi;
}

/**
 * The Mandatory_Entries of a witness among its visible entries: first
 * out-of-band sample and last in-band sample before it per signal, all status
 * changes, alarms and notes, the latest in-band trend entry per trend signal,
 * and for The Bearing the lowest-raw and highest-raw VIB trend entries.
 */
export function mandatoryEntries(
  own: readonly EvidenceEntry[],
  witness: Witness,
  bands: Bands,
): EvidenceEntry[] {
  const chosen = new Map<string, EvidenceEntry>();
  const add = (e: EvidenceEntry | undefined): void => {
    if (e !== undefined) chosen.set(e.id, e);
  };
  for (const code of SIGNALS_BY_WITNESS[witness]) {
    const samples = own
      .filter((e) => e.kind === 'sample' && e.code === code)
      .sort(compare);
    const first = samples.find((e) => !inBand(e, bands));
    if (first !== undefined) {
      add(first);
      add(
        samples
          .filter((e) => e.t < first.t && inBand(e, bands))
          .sort(compare)
          .pop(),
      );
    }
    const trend = own
      .filter((e) => e.kind === 'trend' && e.code === code)
      .sort(compare);
    add(trend.filter((e) => inBand(e, bands)).pop());
    if (witness === 'bearing') {
      let lo: EvidenceEntry | undefined;
      let hi: EvidenceEntry | undefined;
      for (const e of trend) {
        if (e.kind !== 'trend') continue;
        if (lo === undefined || (lo.kind === 'trend' && e.raw < lo.raw)) lo = e;
        if (hi === undefined || (hi.kind === 'trend' && e.raw > hi.raw)) hi = e;
      }
      add(lo);
      add(hi);
    }
  }
  for (const e of own) {
    if (e.kind === 'status-change' || e.kind === 'alarm' || e.kind === 'note') {
      add(e);
    }
  }
  return [...chosen.values()].sort(compare);
}

function project(e: EvidenceEntry): NarratorEvidence {
  return {
    id: e.id,
    time: wallClock(e.t),
    beforeWindow: e.t < 0,
    witness: e.witness,
    kind: e.kind,
    summary: e.summary,
  };
}

function cleanQuestion(text: string): string {
  return text
    .replace(/[\t\n\r]/g, ' ')
    .replace(/\p{Cc}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Builds the only object that reaches the prompt renderer. */
export function buildNarratorInput(
  ledger: EvidenceLedger,
  config: CaseConfig,
  req: NarrateRequest,
  promptVersion: string,
): Result<NarratorInput, NarrateInputError> {
  if (req.caseId !== config.caseId) return fail('BAD_CASE', 'Unknown case.');
  if (!WITNESSES.includes(req.witness)) {
    return fail('BAD_WITNESS', 'Unknown witness.');
  }
  if (
    !Number.isInteger(req.cursor) ||
    req.cursor < 0 ||
    req.cursor > config.windowEndT
  ) {
    return fail('BAD_CURSOR', 'Cursor must be an integer in the case window.');
  }

  if (!Array.isArray(req.pins)) return fail('BAD_PINS', BAD_PINS_MESSAGE);
  const pins: EvidenceEntry[] = [];
  for (const id of new Set(req.pins)) {
    const e = typeof id === 'string' ? ledger.byId(id) : undefined;
    if (e === undefined || e.t > req.cursor) {
      return fail('BAD_PINS', BAD_PINS_MESSAGE);
    }
    pins.push(e);
  }

  let intent: NarratorInput['intent'];
  let questionText: string | null = null;
  const q = req.question as unknown;
  if (
    typeof q === 'object' &&
    q !== null &&
    'intent' in q &&
    typeof q.intent === 'string'
  ) {
    const found = QUESTION_INTENTS.find((i) => i === q.intent);
    if (found === undefined) return fail('BAD_QUESTION', 'Unknown question.');
    intent = found;
  } else if (
    typeof q === 'object' &&
    q !== null &&
    'text' in q &&
    typeof q.text === 'string'
  ) {
    const cleaned = cleanQuestion(q.text);
    const length = [...cleaned].length;
    if (length === 0 || length > MAX_QUESTION_CHARS) {
      return fail('BAD_QUESTION', 'Question must be 1 to 200 characters.');
    }
    questionText = cleaned;
    intent = classifyIntent(cleaned);
  } else {
    return fail('BAD_QUESTION', 'Unknown question.');
  }

  const own = ledger
    .visibleAt(req.cursor)
    .filter((e) => e.witness === req.witness);
  const mandatory = mandatoryEntries(own, req.witness, config.bands);
  const taken = new Set(mandatory.map((e) => e.id));
  const fill = own
    .filter((e) => e.kind === 'sample' && !taken.has(e.id))
    .sort((a, b) => (a.t !== b.t ? b.t - a.t : a.id < b.id ? -1 : 1))
    .slice(0, Math.max(0, SELECTION_BOUND - mandatory.length));
  const selection = [...mandatory, ...fill].sort(compare);
  const inSelection = new Set(selection.map((e) => e.id));
  const pinned = pins.filter((e) => !inSelection.has(e.id)).sort(compare);

  const effective = effectiveVerdict(req);
  const input: NarratorInput = {
    promptVersion,
    witness: req.witness,
    witnessName: WITNESS_NAMES[req.witness],
    voice: SENSOR_WITNESSES.includes(req.witness) ? 'sensor' : 'human',
    cursorTime: wallClock(req.cursor),
    intent,
    questionText,
    evidence: selection.map(project),
    pinned: pinned.map(project),
    verdict: effective
      ? { hypothesis: effective.hypothesis, verdict: effective.verdict }
      : null,
  };
  return ok(input);
}
