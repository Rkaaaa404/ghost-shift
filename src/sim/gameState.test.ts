import { describe, expect, it } from "vitest";
import {
  allMundaneTasksDone,
  computeNoiseLevel,
  createInitialState,
  DIALOGUE_TREE,
  formatClock,
  getActiveObjective,
  stepBlackoutSurvival,
} from "./gameState";

describe("Dead Hour: Mile 47 deterministic state", () => {
  it("initializes at 01:45:00 AM with unread manager message", () => {
    const state = createInitialState();
    expect(state.phase).toBe("title");
    expect(formatClock(state.clockSeconds)).toBe("01:45:00 AM");
    expect(state.unreadCount).toBe(1);
    expect(allMundaneTasksDone(state.tasks)).toBe(false);
  });

  it("tracks mundane tasks completion accurately", () => {
    const state = createInitialState();
    state.phase = "mundane";
    state.tasks.fridgeRestocked = true;
    state.tasks.registerChecked = true;
    expect(allMundaneTasksDone(state.tasks)).toBe(false);
    state.tasks.backDoorLocked = true;
    expect(allMundaneTasksDone(state.tasks)).toBe(true);
    expect(getActiveObjective(state)).toContain("Headlights outside");
  });

  it("validates dialogue tree transitions without dead links", () => {
    for (const node of Object.values(DIALOGUE_TREE)) {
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
    expect(state.endingReason).toBe("caught_noise");
  });

  it("triggers survived ending when hidden, quiet, and 911 timer completes", () => {
    let state = createInitialState();
    state.phase = "blackout";
    state.tasks.frontDoorLocked = true;
    state.tasks.called911 = true;
    state.isHidden = true;
    state.crouching = true;
    state.blackoutSurvivalRemaining = 1.0;

    state = stepBlackoutSurvival(state, 1.2, 5);
    expect(state.phase).toBe("survived");
    expect(state.endingReason).toBe("survived_911");
  });
});
