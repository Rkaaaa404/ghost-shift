import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isH3A, isH3B, isH3C } from "../ghost/engine/checker/h3";
import {
  GUIDE_SLOTS,
  SCADA_INTRO_TEXT,
  applyGuidedStep,
  getGuideProgress,
  getStepItems,
  guideWhyText,
  isClueAvailable,
  unpinSlot,
  verdictCursorFor,
  verdictExplanation,
} from "./scadaGuide";
import { evaluateScadaHypothesis, getScadaSession, getVisibleEvidenceAtCursor } from "./scadaBridge";

const session = getScadaSession();
const ledger = session.run.ledger;
const CANON = GUIDE_SLOTS.map((s) => s.clueId);
const states = (pins: string[], solved = false) =>
  getStepItems(getGuideProgress(ledger, pins, solved)).map((i) => i.state);

describe("scadaGuide", () => {
  it("1: canonical clues exist and satisfy their predicates", () => {
    const preds = { "H3-a": isH3A, "H3-b": isH3B, "H3-c": isH3C };
    for (const slot of GUIDE_SLOTS) {
      const e = ledger.byId(slot.clueId);
      expect(e).toBeDefined();
      expect(e!.t).toBe(slot.t);
      expect(e!.witness).toBe(slot.witness);
      expect(preds[slot.condition](e!)).toBe(true);
      expect(isClueAvailable(ledger, slot)).toBe(true);
    }
  });

  it("2: empty pins start at step-1", () => {
    const p = getGuideProgress(ledger, [], false);
    expect(p.step).toBe("step-1");
    expect(p.filledCount).toBe(0);
    expect(p.next?.n).toBe(1);
    expect(states([])).toEqual(["current", "upcoming", "upcoming", "upcoming"]);
  });

  it("3: sequential CTAs advance steps", () => {
    let pins: string[] = [];
    const steps: string[] = [];
    for (const slot of GUIDE_SLOTS) {
      pins = applyGuidedStep(pins, slot);
      steps.push(getGuideProgress(ledger, pins, false).step);
    }
    expect(steps).toEqual(["step-2", "step-3", "verdict"]);
  });

  it("4: out-of-order pin leaves step 1 next and step 3 done", () => {
    const p = getGuideProgress(ledger, ["EV-STS-015620-B1"], false);
    expect(p.next?.n).toBe(1);
    expect(getStepItems(p)[2].state).toBe("done");
  });

  it("5: equivalent pin fills slot 1", () => {
    const p = getGuideProgress(ledger, ["EV-SPD-015609"], false);
    expect(p.fills[0].entries.length).toBeGreaterThan(0);
    expect(p.next?.n).toBe(2);
  });

  it("6: solved marks everything done", () => {
    for (const pins of [[], CANON]) {
      const p = getGuideProgress(ledger, pins, true);
      expect(p.step).toBe("solved");
      expect(getStepItems(p).every((i) => i.state === "done")).toBe(true);
    }
  });

  it("7: exactly one current step for every canonical subset", () => {
    for (let mask = 0; mask < 8; mask++) {
      const pins = CANON.filter((_, i) => mask & (1 << i));
      expect(states(pins).filter((s) => s === "current")).toHaveLength(1);
    }
  });

  it("8: applyGuidedStep is idempotent and keeps other pins in order", () => {
    const base = ["EV-X", CANON[1]];
    const once = applyGuidedStep(base, GUIDE_SLOTS[0]);
    const twice = applyGuidedStep(once, GUIDE_SLOTS[0]);
    expect(once).toEqual(["EV-X", CANON[1], CANON[0]]);
    expect(twice).toEqual(once);
    expect(twice.filter((id) => id === CANON[0])).toHaveLength(1);
  });

  it("9: unpinSlot removes every pin satisfying the slot", () => {
    const pins = ["EV-SPD-015609", "EV-SPD-015610", "EV-SPD-015611", "EV-STS-015620-B1"];
    expect(unpinSlot(ledger, pins, GUIDE_SLOTS[0])).toEqual(["EV-SPD-015611", "EV-STS-015620-B1"]);
  });

  it("10: verdictCursorFor moves forward only and clamps", () => {
    expect(verdictCursorFor(ledger, CANON, 371)).toBe(380);
    expect(verdictCursorFor(ledger, CANON, 660)).toBe(660);
    expect(verdictCursorFor(ledger, [...CANON, "EV-NOPE"], 371)).toBe(380);
    const far = { byId: (id: string) => (id === "far" ? ({ t: 5000 } as never) : undefined) };
    expect(verdictCursorFor(far, ["far"], 0)).toBe(900);
  });

  it("11: verdict explanation", () => {
    expect(verdictExplanation(getGuideProgress(ledger, CANON, false))).toBe(
      "Belt slowed at 01:56:11 BEFORE motor spiked at 01:56:20 -> Conveyor Jam",
    );
    expect(verdictExplanation(getGuideProgress(ledger, CANON.slice(0, 2), false))).toBeNull();
  });

  it("12: guided progress agrees with the causal checker (60 runs)", () => {
    const pool = getVisibleEvidenceAtCursor(session.run, 380)
      .filter((e) => e.t >= 360)
      .map((e) => e.id);
    fc.assert(
      fc.property(fc.subarray(pool, { maxLength: 8 }), fc.subarray(CANON), (subset, extra) => {
        const pins = [...new Set([...subset, ...extra])];
        const filled = getGuideProgress(ledger, pins, false).filledCount === 3;
        const res = evaluateScadaHypothesis({ session, cursor: 380, hypothesis: "H3-jam", pins });
        expect(filled).toBe(res?.verdict === "supported");
      }),
      { numRuns: 60 },
    );
  });

  it("13: missing clue is handled", () => {
    const empty = { byId: () => undefined };
    expect(isClueAvailable(empty, GUIDE_SLOTS[0])).toBe(false);
    expect(() => getGuideProgress(empty, CANON, false)).not.toThrow();
  });

  it("14: intro text at cursor 660, slot why at 370", () => {
    const p = getGuideProgress(ledger, [], false);
    expect(guideWhyText(p, 660)).toBe(SCADA_INTRO_TEXT);
    expect(guideWhyText(p, 370)).toBe(GUIDE_SLOTS[0].why);
  });

  it("15a: scadaGuide.ts static guards", () => {
    const src = readFileSync(resolve(__dirname, "scadaGuide.ts"), "utf8");
    expect(src).not.toMatch(/from\s+["']react["']/);
    expect(src).not.toMatch(/\.\.\/audio/);
    expect(src).not.toMatch(/\bwindow\b/);
    expect(src).not.toMatch(/\bdocument\b/);
  });

  it("15b: ScadaTerminalModal.tsx static guards", () => {
    const src = readFileSync(resolve(__dirname, "../ui/ScadaTerminalModal.tsx"), "utf8");
    expect(src).toContain("SIMULATED INCIDENT • GHOST SHIFT PLC");
    expect(src).toContain("speakWitnessNarration");
    expect(src).toContain("<details");
    expect(src).toContain("[Advanced: Inspect Raw");
    expect(src).not.toContain("Hint: Rewind to 01:56:10");
  });
});
