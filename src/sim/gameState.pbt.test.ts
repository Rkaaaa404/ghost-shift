import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  computeNoiseLevel,
  createInitialState,
  formatClock,
  stepBlackoutSurvival,
} from "./gameState";

describe("Dead Hour: Mile 47 Property-Based Tests (fast-check)", () => {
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

  it("P4: formatClock always outputs HH:MM:SS AM format", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 86399 }), (sec) => {
        const formatted = formatClock(sec);
        expect(formatted).toMatch(/^\d{2}:\d{2}:\d{2} AM$/);
      })
    );
  });
});
