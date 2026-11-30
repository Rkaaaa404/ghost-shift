import testimonyCacheJson from "../ghost/data/cases/case-1/testimony-cache.json";
import { CASE_1_ENGINE } from "../ghost/engine/case-1";
import { check } from "../ghost/engine/checker/check";
import type {
  CheckerResult,
  HypothesisId,
} from "../ghost/engine/checker/types";
import { formatValue, wallClock } from "../ghost/engine/format";
import { parseTestimonyCache, type TestimonyCache } from "../ghost/engine/narrator/cache";
import { narrate } from "../ghost/engine/narrator/narrate";
import type { Narration, QuestionIntent } from "../ghost/engine/narrator/types";
import { WITNESSES, WITNESS_NAMES } from "../ghost/engine/witnesses";
import {
  decodeResponse,
  toHex,
  type EvidenceEntry,
  type WireTapRecord,
  type Witness,
} from "../ghost/sim";
import { runCase, type CaseRun, type PollSnapshot } from "../ghost/sim/scenario/run-case";

export interface ScadaSession {
  run: CaseRun;
  cache: TestimonyCache | null;
}

let cachedSession: ScadaSession | null = null;

/** Lazily initializes and caches the deterministic Ghost Shift Line 3 PLC run + validated testimony cache. */
export function getScadaSession(): ScadaSession {
  if (cachedSession) return cachedSession;
  const run = runCase(CASE_1_ENGINE.caseId, CASE_1_ENGINE.defaultSeed);
  const parsed = parseTestimonyCache(testimonyCacheJson);
  cachedSession = {
    run,
    cache: parsed.ok ? parsed.value : null,
  };
  return cachedSession;
}

export function getPollAtCursor(run: CaseRun, cursor: number): PollSnapshot | null {
  let latest: PollSnapshot | null = null;
  for (const p of run.polls) {
    if (p.kind !== "window") continue;
    if (p.t <= cursor) latest = p;
    else break;
  }
  return latest;
}

export function getWireTapAtCursor(run: CaseRun, cursor: number): {
  hex: string;
  decoded: string;
  t: number;
} | null {
  let latest: WireTapRecord | null = null;
  for (const rec of run.ledger.wireTap) {
    if (rec.t <= cursor) latest = rec;
    else break;
  }
  if (!latest) return null;
  const decoded = decodeResponse(latest.response);
  const regs =
    decoded.ok && decoded.value.kind === "response"
      ? decoded.value.values
      : [0, 0, 0, 0, 0];
  return {
    hex: toHex(latest.response),
    decoded: `40001=${formatValue("CUR", regs[0])} | 40002=${formatValue("TMP", regs[1])} | 40003=${formatValue("SPD", regs[2])} | 40004=0x${(regs[3] ?? 0).toString(16)} | 40005=${formatValue("VIB", regs[4])}`,
    t: latest.t,
  };
}

export function getVisibleEvidenceAtCursor(
  run: CaseRun,
  cursor: number,
  witness?: Witness
): EvidenceEntry[] {
  const all = run.ledger.visibleAt(cursor);
  if (!witness) return [...all];
  return all.filter((e) => e.witness === witness);
}

export async function askScadaWitness(params: {
  session: ScadaSession;
  witness: Witness;
  cursor: number;
  intent: QuestionIntent;
  pins: readonly string[];
}): Promise<Narration | null> {
  const { session, witness, cursor, intent, pins } = params;
  const res = await narrate(
    {
      caseId: "case-1",
      witness,
      cursor,
      question: { intent },
      pins,
      verdict: null,
    },
    {
      ledger: session.run.ledger,
      config: CASE_1_ENGINE,
      cache: session.cache,
    }
  );
  return res.ok ? res.value : null;
}

export function evaluateScadaHypothesis(params: {
  session: ScadaSession;
  cursor: number;
  hypothesis: HypothesisId;
  pins: readonly string[];
}): CheckerResult | null {
  const res = check(params.session.run.ledger, {
    cursor: params.cursor,
    hypothesis: params.hypothesis,
    pins: params.pins,
  });
  return res.ok ? res.value : null;
}

export { wallClock, WITNESSES, WITNESS_NAMES };
