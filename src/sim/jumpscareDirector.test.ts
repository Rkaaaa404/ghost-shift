import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  createDirectorState,
  JUMPSCARE_SCENARIOS,
  rollJumpscareForEvent,
  type JumpscareTriggerEvent,
} from "./jumpscareDirector";

describe("Jumpscare Director scenarios & probabilities", () => {
  it("defines 7 distinct scenarios with valid probability bounds", () => {
    const scenarios = Object.values(JUMPSCARE_SCENARIOS);
    expect(scenarios.length).toBe(7);
    for (const s of scenarios) {
      expect(s.probability).toBeGreaterThan(0);
      expect(s.probability).toBeLessThanOrEqual(1);
      expect(s.durationMs).toBeGreaterThanOrEqual(900);
      expect(s.ghostImage).toMatch(/^\/assets\/ghost_(cracked|void|stalker|jumpsuit_face|jumpsuit)\.png$/);
    }
  });

  it("triggers when RNG rolls under probability and respects cooldown", () => {
    let dir = createDirectorState();
    dir = rollJumpscareForEvent(dir, "fridge_close", 10, 10_000, () => 0.1);
    expect(dir.activeJumpscare?.id).toBe("fridge_reflection");
    expect(dir.triggeredIds).toContain("fridge_reflection");

    // Second event within cooldown (nowSec=12, activeUntil=11150) should be blocked
    const dir2 = rollJumpscareForEvent(dir, "register_checked", 12, 12_000, () => 0.1);
    expect(dir2.triggeredIds).not.toContain("window_tap");

    // After cooldown expires (nowSec=40), next scenario can trigger
    const dir3 = rollJumpscareForEvent(dir, "register_checked", 40, 40_000, () => 0.1);
    expect(dir3.activeJumpscare?.id).toBe("window_tap");
  });

  it("P5 (PBT): rollJumpscareForEvent never exceeds 1 active jumpscare and respects probability=1 vs 0", () => {
    const events: JumpscareTriggerEvent[] = [
      "fridge_close",
      "register_checked",
      "enter_hallway",
      "near_booth",
      "pickup_key",
      "blackout_sweep",
      "chase_lunge",
    ];
    fc.assert(
      fc.property(
        fc.constantFrom(...events),
        fc.integer({ min: 100, max: 5000 }),
        fc.float({ min: Math.fround(0), max: Math.fround(1), noNaN: true }),
        (ev, sec, roll) => {
          const dir = createDirectorState();
          const next = rollJumpscareForEvent(dir, ev, sec, sec * 1000, () => roll);
          const scenario = Object.values(JUMPSCARE_SCENARIOS).find(
            (s) => s.trigger === ev
          )!;
          if (roll <= scenario.probability) {
            expect(next.activeJumpscare?.id).toBe(scenario.id);
          } else {
            expect(next.activeJumpscare).toBeNull();
          }
        }
      )
    );
  });
});
