import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  canFlipFactoryOverride,
  canUnlockBackGate,
  CHASE_CORRIDOR_HALF_W,
  computeNoiseLevel,
  createInitialState,
  formatClock,
  getShiftProgress,
  planFallingFurniture,
  stepBlackoutSurvival,
  stepStamina,
} from "./gameState";

describe("Dead Hour: Mile 47 + Ghost Shift Property-Based Tests (fast-check)", () => {
  it("P1: computeNoiseLevel is always bounded within [0, 100]", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -50, max: 200 }),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        (micDbNormalized, isMoving, isSprinting, isCrouching, micEnabled) => {
          const level = computeNoiseLevel({
            micDbNormalized,
            isMoving,
            isSprinting,
            isCrouching,
            micEnabled,
          });
          expect(level).toBeGreaterThanOrEqual(0);
          expect(level).toBeLessThanOrEqual(100);
        }
      )
    );
  });

  it("P2: crouching movement noise never exceeds standing or sprinting noise", () => {
    fc.assert(
      fc.property(fc.boolean(), (isMoving) => {
        const crouchNoise = computeNoiseLevel({
          micDbNormalized: 0,
          isMoving,
          isSprinting: false,
          isCrouching: true,
          micEnabled: false,
        });
        const standNoise = computeNoiseLevel({
          micDbNormalized: 0,
          isMoving,
          isSprinting: false,
          isCrouching: false,
          micEnabled: false,
        });
        const sprintNoise = computeNoiseLevel({
          micDbNormalized: 0,
          isMoving,
          isSprinting: true,
          isCrouching: false,
          micEnabled: false,
        });
        expect(crouchNoise).toBeLessThanOrEqual(standNoise);
        expect(standNoise).toBeLessThanOrEqual(sprintNoise);
      })
    );
  });

  it("P3: stepBlackoutSurvival keeps remaining >= 0 and alert in [0, 100]", () => {
    fc.assert(
      fc.property(
        fc.float({ min: Math.fround(0.01), max: Math.fround(5.0), noNaN: true }),
        fc.integer({ min: 0, max: 100 }),
        fc.boolean(),
        fc.boolean(),
        (dt, noise, isHidden, crouching) => {
          const state = createInitialState();
          state.phase = "blackout";
          state.tasks.frontDoorLocked = true;
          state.tasks.called911 = true;
          state.isHidden = isHidden;
          state.crouching = crouching;

          const next = stepBlackoutSurvival(state, dt, noise);
          expect(next.blackoutSurvivalRemaining).toBeGreaterThanOrEqual(0);
          expect(next.stalkerAlert).toBeGreaterThanOrEqual(0);
          expect(next.stalkerAlert).toBeLessThanOrEqual(100);
          if (next.stalkerAlert >= 100) {
            expect(next.phase).toBe("caught");
          }
        }
      )
    );
  });

  it("P4: formatClock always outputs HH:MM:SS AM/PM across 24h & multi-day shifts", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 200_000 }), (sec) => {
        const formatted = formatClock(sec);
        expect(formatted).toMatch(/^(0[1-9]|1[0-2]):[0-5]\d:[0-5]\d (AM|PM)$/);
      })
    );
  });

  it("P5: getShiftProgress always stays in HR 1..8 and 0..100%", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 150_000 }), (sec) => {
        const p = getShiftProgress(sec);
        expect(p.hourNumber).toBeGreaterThanOrEqual(1);
        expect(p.hourNumber).toBeLessThanOrEqual(8);
        expect(p.percent).toBeGreaterThanOrEqual(0);
        expect(p.percent).toBeLessThanOrEqual(100);
      })
    );
  });

  it("P6: stepStamina always keeps stamina in [0, 100] and blocks exhausted sprint", () => {
    fc.assert(
      fc.property(
        fc.float({ min: Math.fround(0), max: Math.fround(100), noNaN: true }),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.float({ min: Math.fround(0), max: Math.fround(2.5), noNaN: true }),
        (stamina, exhausted, wantsSprint, isMoving, dt) => {
          const res = stepStamina({ stamina, exhausted, wantsSprint, isMoving, dt });
          expect(res.stamina).toBeGreaterThanOrEqual(0);
          expect(res.stamina).toBeLessThanOrEqual(100);
          if (exhausted) {
            expect(res.sprinting).toBe(false);
          }
        }
      )
    );
  });

  it("P7: planFallingFurniture always leaves >= 1.2m passable gap inside the corridor", () => {
    fc.assert(
      fc.property(fc.integer({ min: -500, max: 500 }), (idx) => {
        const spec = planFallingFurniture(idx);
        const leftSpace = spec.offsetX - spec.halfW - -CHASE_CORRIDOR_HALF_W;
        const rightSpace = CHASE_CORRIDOR_HALF_W - (spec.offsetX + spec.halfW);
        expect(Math.max(leftSpace, rightSpace)).toBeGreaterThanOrEqual(1.2);
      })
    );
  });

  it("P8: anti-shortcut ending gates strictly require their conjunction", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        (frontDoorLocked, scadaSolved, hasSpareKey, hasGateCode) => {
          const tasks = {
            ...createInitialState().tasks,
            frontDoorLocked,
            scadaSolved,
            hasSpareKey,
            hasGateCode,
          };
          expect(canFlipFactoryOverride(tasks)).toBe(frontDoorLocked && scadaSolved);
          expect(canUnlockBackGate(tasks)).toBe(hasSpareKey && hasGateCode);
        }
      )
    );
  });
});
