import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { blockedByAny, PROP_COLLIDERS } from "../scene/propPlacements";
import {
  canFlipFactoryOverride,
  canUnlockBackGate,
  createInitialState,
  getActiveObjective,
  type GameState,
  type ShiftTasks,
} from "./gameState";
import {
  bearingTo,
  classifyPrompt,
  formatGoalStrip,
  getObjectiveGuide,
  HIDE_SPOTS,
  type ObjectiveGuide,
} from "./objectiveGuide";

function make(phase: GameState["phase"], tasks: Partial<ShiftTasks> = {}, extra: Partial<GameState> = {}): GameState {
  const s = createInitialState();
  return { ...s, phase, tasks: { ...s.tasks, ...tasks }, ...extra };
}

describe("getObjectiveGuide table", () => {
  it("title, survived, caught have no primary", () => {
    for (const p of ["title", "survived", "caught"] as const) {
      expect(getObjectiveGuide(make(p)).primary).toBeNull();
    }
  });

  it("mundane steps 1-5 in order", () => {
    const steps: Array<[Partial<ShiftTasks>, string, string, [number, number, number]]> = [
      [{}, "talk_maya", "STEP 1/5", [-1.1, 2.25, -1.75]],
      [{ talkedToMaya: true }, "restock_fridge", "STEP 2/5", [4.5, 2.1, -2.5]],
      [{ talkedToMaya: true, fridgeRestocked: true }, "check_register", "STEP 3/5", [-2.0, 1.75, -3.1]],
      [{ talkedToMaya: true, fridgeRestocked: true, registerChecked: true }, "lock_back_door", "STEP 4/5", [-8.8, 2.45, -5.2]],
      [
        { talkedToMaya: true, fridgeRestocked: true, registerChecked: true, backDoorLocked: true },
        "talk_foreman",
        "STEP 5/5",
        [-14.6, 2.35, -2.4],
      ],
    ];
    for (const [tasks, id, text, pos] of steps) {
      const g = getObjectiveGuide(make("mundane", tasks));
      expect(g.primary?.id).toBe(id);
      expect(g.primary?.stepText).toBe(text);
      expect(g.primary?.worldPos).toEqual(pos);
    }
    const all = getObjectiveGuide(
      make("mundane", { talkedToMaya: true, fridgeRestocked: true, registerChecked: true, backDoorLocked: true, talkedToForeman: true })
    );
    expect(all.primary?.id).toBe("await_visitor");
    expect(all.primary?.stepText).toBe("STEP 5/5");
  });

  it("out-of-order completion keeps talk_maya primary with STEP 2/5", () => {
    const g = getObjectiveGuide(make("mundane", { backDoorLocked: true }));
    expect(g.primary?.id).toBe("talk_maya");
    expect(g.primary?.stepText).toBe("STEP 2/5");
  });

  it("visitor -> talk_stranger following stranger", () => {
    const g = getObjectiveGuide(make("visitor"));
    expect(g.primary?.id).toBe("talk_stranger");
    expect(g.primary?.followNpc).toBe("stranger");
  });

  it("blackout sequence", () => {
    let g = getObjectiveGuide(make("blackout"));
    expect(g.primary?.id).toBe("lock_front_door");
    expect(g.primary?.stepText).toBe("STEP 1/3");
    expect(g.primary?.urgent).toBe(true);
    g = getObjectiveGuide(make("blackout", { frontDoorLocked: true }));
    expect(g.primary?.id).toBe("diagnose_scada");
    expect(g.primary?.stepText).toBe("STEP 2/3");
    g = getObjectiveGuide(make("blackout", { frontDoorLocked: true, scadaSolved: true }));
    expect(g.primary?.id).toBe("flip_override");
    expect(g.primary?.stepText).toBe("STEP 3/3");
    expect(g.primary?.worldPos).toEqual([-15.8, 2.1, -5.0]);
    g = getObjectiveGuide(make("blackout", { frontDoorLocked: true, scadaSolved: true, breakerRestored: true }));
    expect(g.primary).toBeNull();
  });

  it("called911 -> urgent hide with nearest spot", () => {
    const s = make("blackout", { frontDoorLocked: true, called911: true }, { blackoutSurvivalRemaining: 42.2 });
    const def = getObjectiveGuide(s);
    expect(def.primary?.id).toBe("hide");
    expect(def.primary?.urgent).toBe(true);
    expect(def.primary?.room).toBe("Behind the Counter");
    expect(def.primary?.title).toContain("police in 43s");
    expect(getObjectiveGuide(s, { x: -15, z: 2 }).primary?.room).toBe("Behind the Pallets");
    expect(def.branches.some((b) => b.id === "call_911")).toBe(false);
  });

  it("call_911 branch has null worldPos and [P] hint", () => {
    const b = getObjectiveGuide(make("blackout")).branches.find((x) => x.id === "call_911");
    expect(b?.worldPos).toBeNull();
    expect(b?.keyHint).toBe("[P]");
  });

  it("chase -> corridor exit", () => {
    const g = getObjectiveGuide(make("chase"));
    expect(g.primary?.id).toBe("chase_exit");
    expect(g.primary?.stepText).toBe("ESCAPE");
    expect(g.primary?.worldPos).toEqual([-30, 2.2, -65]);
    expect(g.optional).toHaveLength(0);
  });

  it("optional goals", () => {
    const g = getObjectiveGuide(make("mundane"));
    expect(g.optional.map((o) => o.id)).toEqual(["talk_arthur", "spare_key"]);
    const g2 = getObjectiveGuide(make("blackout", { talkedToOldMan: false }));
    expect(g2.optional.map((o) => o.id)).toEqual(["spare_key"]);
    const g3 = getObjectiveGuide(make("mundane", { talkedToOldMan: true, hasSpareKey: true }));
    expect(g3.optional).toHaveLength(0);
  });
});

const tasksArb = fc.record({
  talkedToMaya: fc.boolean(),
  fridgeRestocked: fc.boolean(),
  registerChecked: fc.boolean(),
  backDoorLocked: fc.boolean(),
  talkedToForeman: fc.boolean(),
  talkedToOldMan: fc.boolean(),
  hasSpareKey: fc.boolean(),
  hasGateCode: fc.boolean(),
  frontDoorLocked: fc.boolean(),
  scadaSolved: fc.boolean(),
  scadaWrongCount: fc.integer({ min: 0, max: 5 }),
  breakerRestored: fc.boolean(),
  called911: fc.boolean(),
});

describe("blackout gates (property)", () => {
  it("escape_gate branch iff canUnlockBackGate; flip_override only if allowed; primary has worldPos", () => {
    fc.assert(
      fc.property(tasksArb, (tasks) => {
        const state = make("blackout", tasks);
        const g = getObjectiveGuide(state);
        expect(g.branches.some((b) => b.id === "escape_gate")).toBe(canUnlockBackGate(tasks));
        if (g.primary?.id === "flip_override") expect(canFlipFactoryOverride(tasks)).toBe(true);
        if (g.primary) expect(g.primary.worldPos).not.toBeNull();
      })
    );
  });

  it("agrees with getActiveObjective text", () => {
    fc.assert(
      fc.property(tasksArb, (tasks) => {
        const state = make("blackout", tasks, { isHidden: true, crouching: true });
        const g = getObjectiveGuide(state);
        const text = getActiveObjective(state);
        switch (g.primary?.id) {
          case "lock_front_door":
            expect(text).toContain("Lock Front");
            break;
          case "hide":
            expect(/HIDE|STAY SILENT/.test(text)).toBe(true);
            break;
          case "diagnose_scada":
            expect(text).toContain("SCADA");
            break;
          case "flip_override":
            expect(text).toContain("Override");
            break;
          default:
            break;
        }
      })
    );
  });
});

describe("bearingTo", () => {
  it("worked example", () => {
    const b = bearingTo({ x: -2.5, z: -4.3, yaw: Math.PI }, [-1.1, 2.25, -1.75]);
    expect(b.arrow).toBe("↖");
    expect(b.relAngle).toBeCloseTo(-0.502, 2);
    expect(b.distance).toBeCloseTo(2.91, 2);
  });

  it("ahead, behind, right", () => {
    const p = { x: 0, z: 0, yaw: 0 };
    expect(bearingTo(p, [0, 0, -5]).arrow).toBe("↑");
    expect(bearingTo(p, [0, 0, 5]).arrow).toBe("↓");
    expect(bearingTo(p, [5, 0, 0]).arrow).toBe("→");
    expect(bearingTo(p, [-5, 0, 0]).arrow).toBe("←");
  });

  it("relAngle in (-pi, pi]", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -50, max: 50, noNaN: true }),
        fc.double({ min: -50, max: 50, noNaN: true }),
        fc.double({ min: -7, max: 7, noNaN: true }),
        (x, z, yaw) => {
          const b = bearingTo({ x: 0, z: 0, yaw }, [x, 0, z]);
          expect(b.relAngle).toBeGreaterThan(-Math.PI - 1e-9);
          expect(b.relAngle).toBeLessThanOrEqual(Math.PI);
        }
      )
    );
  });
});

describe("formatGoalStrip", () => {
  const maya = getObjectiveGuide(make("mundane")).primary!;
  it("exact worked string", () => {
    const b = bearingTo({ x: -2.5, z: -4.3, yaw: Math.PI }, maya.worldPos!);
    expect(formatGoalStrip(maya, b)).toBe("GOAL [1/5] • Store Counter — 3m ↖");
  });
  it("here under 1.8 m", () => {
    const b = bearingTo({ x: -1.1, z: -1.0, yaw: 0 }, maya.worldPos!);
    expect(formatGoalStrip(maya, b)).toBe("GOAL [1/5] • Store Counter — here");
  });
  it("chase start", () => {
    const exit = getObjectiveGuide(make("chase")).primary!;
    const b = bearingTo({ x: -30, z: -0.5, yaw: 0 }, exit.worldPos!);
    expect(formatGoalStrip(exit, b)).toBe("GOAL [ESCAPE] • Corridor Exit — 65m ↑");
  });
  it("null bearing", () => {
    expect(formatGoalStrip(maya, null)).toBe("GOAL [1/5] • Store Counter");
  });
});

describe("classifyPrompt", () => {
  const blackoutGuide: ObjectiveGuide = getObjectiveGuide(
    make("blackout", { frontDoorLocked: true, hasSpareKey: true, hasGateCode: true })
  );
  const mundane = getObjectiveGuide(make("mundane"));
  it("four examples", () => {
    expect(classifyPrompt("[E] Talk to Maya", "maya", mundane)).toEqual({ tag: "main", text: "[E] Talk to Maya" });
    expect(classifyPrompt("[E] Pour Hot Coffee (+25 Stamina)", "coffee", mundane).tag).toBe("optional");
    expect(classifyPrompt("Lock Front Store Door First", "front_door", mundane)).toEqual({
      tag: null,
      text: "Lock Front Store Door First",
    });
    expect(
      classifyPrompt("[E] Enter Code 4703 & Escape via Loading Gate!", "back_gate", blackoutGuide).tag
    ).toBe("branch");
  });
  it("null label", () => {
    expect(classifyPrompt(null, null, mundane)).toEqual({ tag: null, text: null });
  });
});

describe("HIDE_SPOTS", () => {
  const zones: Record<string, (x: number, z: number) => boolean> = {
    "Behind the Counter": (x, z) => x >= -5.2 && x <= -0.7 && z >= -5.2 && z <= -3.7,
    "Behind the Snack Rack": (x, z) => x >= 1.3 && x <= 3.8 && z >= -0.7 && z <= 0.6,
    "Breakroom Corner": (x, z) => x >= -11.4 && x <= -8.2 && z >= 1.2,
    "Behind the Pallets": (x, z) => x <= -18.4 && z >= 1.5,
  };
  for (const s of HIDE_SPOTS) {
    it(`${s.name} is inside its zone and unblocked`, () => {
      expect(zones[s.name](s.pos[0], s.pos[2])).toBe(true);
      expect(blockedByAny(PROP_COLLIDERS, s.pos[0], s.pos[2], 0.34)).toBe(false);
    });
  }
});
