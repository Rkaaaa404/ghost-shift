import { describe, expect, it } from "vitest";
import {
  allMundaneTasksDone,
  CHASE_CORRIDOR_LENGTH,
  computeNoiseLevel,
  createInitialState,
  DIALOGUE_TREE,
  formatClock,
  getActiveObjective,
  stepBlackoutSurvival,
  stepChaseSequence,
  stepStamina,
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

  it("launches Long Way chase climax right before True Ending and resolves stamina/exit", () => {
    let state = createInitialState();
    state.phase = "blackout";
    state.tasks.frontDoorLocked = true;
    state.tasks.called911 = true;
    state.blackoutSurvivalRemaining = 0.2;
    state.isHidden = true;
    state.crouching = true;

    state = stepBlackoutSurvival(state, 0.5, 5);
    expect(state.phase).toBe("chase");

    // Exhaust stamina via Shift sprint
    let stam = { stamina: 10, exhausted: false, sprinting: false };
    stam = stepStamina({ ...stam, wantsSprint: true, isMoving: true, dt: 0.5 });
    expect(stam.stamina).toBe(0);
    expect(stam.exhausted).toBe(true);
    // Exhausted cannot sprint until recovery >= 25
    const blocked = stepStamina({ ...stam, wantsSprint: true, isMoving: true, dt: 0.5 });
    expect(blocked.sprinting).toBe(false);

    // Reaching corridor exit unlocks True Ending
    const survived = stepChaseSequence(state, {
      playerZ: -(CHASE_CORRIDOR_LENGTH - 3),
      chaserZ: -45,
      dt: 0.1,
    });
    expect(survived.phase).toBe("survived");
    expect(survived.endingId).toBe("survived_911");

    // Getting caught in hallway triggers caught ending
    const caught = stepChaseSequence(state, {
      playerZ: -20,
      chaserZ: -19.5,
      dt: 0.1,
    });
    expect(caught.phase).toBe("caught");
    expect(caught.endingId).toBe("caught_stalker");
  });
});
