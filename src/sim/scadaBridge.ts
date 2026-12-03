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
import type {
  Narration,
  NarrationSource,
  Question,
  QuestionIntent,
} from "../ghost/engine/narrator/types";
import { validateResponse } from "../ghost/engine/narrator/validator";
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

/**
 * Probes Ghost Shift's deployed serverless /api/narrate endpoint (returns 405 JSON on GET).
 * Returns false seamlessly on pure-static/offline local Vite dev.
 */
export async function probeLiveScadaEndpoint(timeoutMs = 2500): Promise<boolean> {
  if (typeof window === "undefined" || typeof fetch === "undefined") return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("/api/narrate", {
      method: "GET",
      signal: controller.signal,
    });
    const contentType = res.headers.get("content-type") ?? "";
    return res.status === 405 && contentType.toLowerCase().includes("application/json");
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function acceptLiveNarration(
  json: unknown,
  params: {
    session: ScadaSession;
    witness: Witness;
    cursor: number;
    pins: readonly string[];
    supportedState: boolean;
  }
): Narration | null {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const obj = json as Record<string, unknown>;
  if (obj.witness !== params.witness || obj.cursor !== params.cursor) return null;
  if (obj.kind === "silent") {
    return { kind: "silent", witness: params.witness, cursor: params.cursor };
  }
  if (obj.kind !== "testimony") return null;
  const source = obj.source;
  if (source !== "live" && source !== "cache" && source !== "template") return null;
  const checked = validateResponse(
    { claims: obj.claims, unsupported: obj.unsupported },
    {
      ledger: params.session.run.ledger,
      cursor: params.cursor,
      witness: params.witness,
      pins: new Set(params.pins),
      supportedState: params.supportedState,
    }
  );
  if (!checked.ok) return null;
  return {
    kind: "testimony",
    witness: params.witness,
    cursor: params.cursor,
    claims: checked.response.claims,
    unsupported: checked.response.unsupported,
    source: source as NarrationSource,
  };
}

export async function askScadaWitness(params: {
  session: ScadaSession;
  witness: Witness;
  cursor: number;
  intent?: QuestionIntent;
  questionText?: string;
  pins: readonly string[];
  seanceOnline?: boolean;
  verdict?: CheckerResult | null;
}): Promise<Narration | null> {
  const {
    session,
    witness,
    cursor,
    intent = "observe",
    questionText,
    pins,
    seanceOnline = false,
    verdict = null,
  } = params;

  const trimmed = questionText?.trim();
  const question: Question = trimmed ? { text: trimmed.slice(0, 380) } : { intent };

  if (seanceOnline && typeof fetch !== "undefined") {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch("/api/narrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId: "case-1",
          witness,
          cursor,
          pins: [...pins],
          question,
          ...(verdict
            ? {
                accusation: {
                  hypothesis: verdict.hypothesis,
                  pins: [...verdict.pins],
                  cursor: verdict.cursor,
                },
              }
            : {}),
        }),
        signal: controller.signal,
      });
      if (res.status === 200) {
        const json: unknown = await res.json();
        const accepted = acceptLiveNarration(json, {
          session,
          witness,
          cursor,
          pins,
          supportedState: verdict?.verdict === "supported",
        });
        if (accepted) return accepted;
      }
    } catch {
      // Seamless fallback to offline Séance cache/template below
    } finally {
      clearTimeout(timer);
    }
  }

  const res = await narrate(
    {
      caseId: "case-1",
      witness,
      cursor,
      question,
      pins,
      verdict:
        verdict === null
          ? null
          : {
              hypothesis: verdict.hypothesis,
              verdict: verdict.verdict,
              accusationCursor: verdict.cursor,
            },
    },
    {
      ledger: session.run.ledger,
      config: CASE_1_ENGINE,
      cache: session.cache,
    }
  );
  return res.ok ? res.value : null;
}

const WITNESS_VOICE_PITCH: Record<Witness, number> = {
  belt: 0.78,
  drive: 0.65,
  stator: 0.62,
  bearing: 0.72,
  logbook: 0.96,
  "day-shift": 0.9,
  "night-watch": 0.82,
};

export function stopWitnessSpeech(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Lets Line 3 machine & human witnesses literally speak their verified testimony aloud
 * via Web Speech API while honoring user mute state.
 */
export function speakWitnessNarration(
  narration: Narration | null,
  witness: Witness,
  enabled: boolean
): void {
  if (!enabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  if (!narration) return;

  const text =
    narration.kind === "silent"
      ? `${WITNESS_NAMES[witness]} is silent at this timestamp.`
      : narration.claims.map((c) => c.text).join(" ");
  if (!text.trim()) return;

  try {
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.pitch = WITNESS_VOICE_PITCH[witness] ?? 0.85;
    utter.rate = 0.96;
    utter.volume = 0.72;
    window.speechSynthesis.speak(utter);
  } catch {
    // Graceful no-op if speechSynthesis is blocked
  }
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
