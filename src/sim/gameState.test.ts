import { describe, expect, it } from "vitest";
import {
  allMundaneTasksDone,
  computeNoiseLevel,
  createInitialState,
  DIALOGUE_TREE,
  formatClock,
  getActiveObjective,
  stepBlackoutSurvival,
  triggerEnding,
} from "./gameState";

describe("Dead Hour: Mile 47 deterministic state & 4 endings", () => {
  it("initializes at 01:45:00 AM with unread manager message", () => {
    const state = createInitialState();
    expect(state.phase).toBe("title");
    expect(formatClock(state.clockSeconds)).toBe("01:45:00 AM");
    expect(state.unreadCount).toBe(1);
    expect(allMundaneTasksDone(state.tasks)).toBe(false);
  });

  it("tracks mundane tasks including Maya dialogue accurately", () => {
    const state = createInitialState();
    state.phase = "mundane";
    state.tasks.talkedToMaya = true;
    state.tasks.fridgeRestocked = true;
    state.tasks.registerChecked = true;
    expect(allMundaneTasksDone(state.tasks)).toBe(false);
    state.tasks.backDoorLocked = true;
    expect(allMundaneTasksDone(state.tasks)).toBe(true);
    expect(getActiveObjective(state)).toContain("Headlights outside");
  });

  it("validates all 3 NPC dialogue trees without dead links", () => {
    for (const node of Object.values(DIALOGUE_TREE)) {
      expect(["maya", "oldman", "stranger"]).toContain(node.npcId);
      for (const opt of node.options) {
        if (opt.nextNodeId !== null) {
          expect(DIALOGUE_TREE[opt.nextNodeId]).toBeDefined();
        }
      }
    }
  });

  it("computes stealth noise with crouch dampening and mic override", () => {
    expect(
      computeNoiseLevel({
        micDbNormalized: 0,
        isMoving: true,
        isSprinting: false,
        isCrouching: true,
        micEnabled: false,
      })
    ).toBe(12);

    expect(
      computeNoiseLevel({
        micDbNormalized: 85,
        isMoving: false,
        isSprinting: false,
        isCrouching: true,
        micEnabled: true,
      })
    ).toBe(85);
  });

  it("supports all 4 distinct endings", () => {
    const base = createInitialState();
    base.phase = "blackout";

    const e1 = triggerEnding(base, "survived_911", "survived_911");
    expect(e1.phase).toBe("survived");
    expect(e1.endingId).toBe("survived_911");

    const e2 = triggerEnding(base, "escaped_backdoor", "escaped_backdoor");
    expect(e2.phase).toBe("survived");
    expect(e2.endingId).toBe("escaped_backdoor");

    const e3 = triggerEnding(base, "hero_breaker", "hero_breaker");
    expect(e3.phase).toBe("survived");
    expect(e3.endingId).toBe("hero_breaker");

    const e4 = triggerEnding(base, "caught_stalker", "caught_noise");
    expect(e4.phase).toBe("caught");
    expect(e4.endingId).toBe("caught_stalker");
  });

  it("triggers caught ending on sustained high noise during blackout", () => {
    let state = createInitialState();
    state.phase = "blackout";
    state.tasks.frontDoorLocked = true;
    state.tasks.called911 = true;
    state.isHidden = true;
    state.crouching = true;

    for (let i = 0; i < 6; i++) {
      state = stepBlackoutSurvival(state, 0.5, 90);
    }
    expect(state.phase).toBe("caught");
    expect(state.endingId).toBe("caught_stalker");
    expect(state.endingReason).toBe("caught_noise");
  });
});
