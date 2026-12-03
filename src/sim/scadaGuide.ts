import { isH3A, isH3B, isH3C } from "../ghost/engine/checker/h3";
import type { H3Condition } from "../ghost/engine/checker/types";
import { wallClock } from "../ghost/engine/format";
import type { EvidenceEntry, EvidenceLedger, Witness } from "../ghost/sim";

type Lookup = Pick<EvidenceLedger, "byId">;

export type GuideSlotId = "baseline" | "speed-drop" | "torque-latch";

export interface GuideSlot {
  readonly n: 1 | 2 | 3;
  readonly id: GuideSlotId;
  readonly board: string; // Proof Board label
  readonly condition: H3Condition; // checker condition this slot mirrors
  readonly clueId: string; // canonical evidence id the CTA pins
  readonly t: number;
  readonly witness: Witness;
  readonly cta: string;
  readonly why: string;
}

const PREDICATE: Readonly<Record<H3Condition, (e: EvidenceEntry) => boolean>> = {
  "H3-a": isH3A,
  "H3-b": isH3B,
  "H3-c": isH3C,
};

export const GUIDE_SLOTS: readonly GuideSlot[] = [
  {
    n: 1,
    id: "baseline",
    board: "[1/3 Baseline]",
    condition: "H3-c",
    clueId: "EV-SPD-015610",
    t: 370,
    witness: "belt",
    cta: "Step 1: Listen to Belt at 01:56:10 & Pin Clue 1",
    why: "The Belt reads about 1197 rpm at 01:56:10. That is normal speed: the 'before' picture every other clue is compared against.",
  },
  {
    n: 2,
    id: "speed-drop",
    board: "[2/3 Speed Drop]",
    condition: "H3-a",
    clueId: "EV-SPD-015611",
    t: 371,
    witness: "belt",
    cta: "Step 2: Listen to Belt at 01:56:11 & Pin Clue 2",
    why: "One second later the Belt reads about 1101 rpm. The belt slowed down first. If the motor had failed first (H1), the strain would show up before the slowdown.",
  },
  {
    n: 3,
    id: "torque-latch",
    board: "[3/3 Torque Latch]",
    condition: "H3-b",
    clueId: "EV-STS-015620-B1",
    t: 380,
    witness: "logbook",
    cta: "Step 3: Listen to Logbook at 01:56:20 & Pin Clue 3",
    why: "At 01:56:20 the Logbook latched the torque warning bit. The motor was fighting a belt that could not move, nine seconds after the slowdown.",
  },
];

export const SCADA_INTRO_TEXT =
  "Replay is parked at 02:01:00, just after the 02:00:05 thermal trip. Step 1 rewinds to 01:56:10 to hear the line while it was still healthy.";

export type GuideStep = "step-1" | "step-2" | "step-3" | "verdict" | "solved";

export interface SlotFill {
  readonly slot: GuideSlot;
  /** Pinned entries satisfying slot.condition, sorted by (t, id). Empty = unfilled. */
  readonly entries: readonly EvidenceEntry[];
}

export interface GuideProgress {
  readonly step: GuideStep;
  readonly fills: readonly SlotFill[]; // always 3, slot order
  readonly filledCount: 0 | 1 | 2 | 3;
  readonly next: GuideSlot | null; // first unfilled slot, null when all filled
}

export function getGuideProgress(ledger: Lookup, pins: readonly string[], solved: boolean): GuideProgress {
  const pinned = pins
    .map((id) => ledger.byId(id))
    .filter((e): e is EvidenceEntry => e !== undefined)
    .sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
  const fills = GUIDE_SLOTS.map((slot) => ({ slot, entries: pinned.filter(PREDICATE[slot.condition]) }));
  const next = fills.find((f) => f.entries.length === 0)?.slot ?? null;
  const filledCount = fills.filter((f) => f.entries.length > 0).length as 0 | 1 | 2 | 3;
  const step: GuideStep = solved ? "solved" : next ? (`step-${next.n}` as GuideStep) : "verdict";
  return { step, fills, filledCount, next };
}

export interface StepItem {
  readonly label: "Step 1" | "Step 2" | "Step 3" | "Verdict";
  readonly state: "done" | "current" | "upcoming";
}

export function getStepItems(p: GuideProgress): StepItem[] {
  const slotItems = p.fills.map(
    (f): StepItem => ({
      label: `Step ${f.slot.n}` as StepItem["label"],
      state:
        p.step === "solved" || f.entries.length > 0
          ? "done"
          : p.next?.id === f.slot.id
            ? "current"
            : "upcoming",
    }),
  );
  const verdict: StepItem = {
    label: "Verdict",
    state: p.step === "solved" ? "done" : p.step === "verdict" ? "current" : "upcoming",
  };
  return [...slotItems, verdict];
}

/** Adds the slot's canonical clue once; never reorders or removes other pins. */
export function applyGuidedStep(pins: readonly string[], slot: GuideSlot): string[] {
  return pins.includes(slot.clueId) ? [...pins] : [...pins, slot.clueId];
}

/** Removes every pin that satisfies the slot (Proof Board click, R1.10). */
export function unpinSlot(ledger: Lookup, pins: readonly string[], slot: GuideSlot): string[] {
  const pred = PREDICATE[slot.condition];
  return pins.filter((id) => {
    const e = ledger.byId(id);
    return !(e && pred(e));
  });
}

/** Earliest cursor at which every pin is visible, never earlier than `cursor`, clamped to 900. */
export function verdictCursorFor(ledger: Lookup, pins: readonly string[], cursor: number, windowEnd = 900): number {
  let at = cursor;
  for (const id of pins) {
    const e = ledger.byId(id);
    if (e && e.t > at) at = e.t;
  }
  return Math.min(windowEnd, Math.max(0, Math.round(at)));
}

export function verdictExplanation(p: GuideProgress): string | null {
  if (p.filledCount < 3) return null;
  const drop = p.fills[1].entries[0];
  const strain = p.fills[2].entries[0];
  return `Belt slowed at ${wallClock(drop.t)} BEFORE motor spiked at ${wallClock(strain.t)} -> Conveyor Jam`;
}

export function guideWhyText(p: GuideProgress, cursor: number): string {
  if (p.step === "solved") return "ROOT CAUSE VERIFIED. Factory Floodlight Override & Dawn 911 Rescue are unlocked.";
  if (p.step === "verdict") return verdictExplanation(p) ?? "";
  if (p.filledCount === 0 && p.next?.n === 1 && cursor !== p.next.t) return SCADA_INTRO_TEXT;
  return p.next?.why ?? "";
}

export function isClueAvailable(ledger: Lookup, slot: GuideSlot): boolean {
  const e = ledger.byId(slot.clueId);
  return e !== undefined && e.t === slot.t && e.witness === slot.witness && PREDICATE[slot.condition](e);
}
