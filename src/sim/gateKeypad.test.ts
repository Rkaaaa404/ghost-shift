import fc from "fast-check";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  GATE_CODE_SMS_ID,
  KEYPAD_ERROR_TEXT,
  KEYPAD_INSPECT_TEXT,
  KEYPAD_NOISE_LEVEL,
  appendGateCodeSms,
  backspaceKeypad,
  evaluateGateKeypad,
  keypadDigitFromCode,
  keypadNoiseFloor,
  keypadRequirementLines,
  pressKeypadDigit,
} from "./gateKeypad";
import {
  GATE_PADLOCK_CODE,
  canUnlockBackGate,
  createInitialState,
  type GamePhase,
  type GameState,
  type ShiftTasks,
} from "./gameState";

const tasksWith = (hasSpareKey: boolean, hasGateCode: boolean): ShiftTasks => ({
  ...createInitialState().tasks,
  hasSpareKey,
  hasGateCode,
});

const withGateCode = (s: GameState, hasGateCode: boolean): GameState => ({
  ...s,
  tasks: { ...s.tasks, hasGateCode },
});

describe("gateKeypad", () => {
  it("1: maps key codes to digits", () => {
    for (let d = 0; d <= 9; d++) {
      expect(keypadDigitFromCode(`Digit${d}`)).toBe(String(d));
      expect(keypadDigitFromCode(`Numpad${d}`)).toBe(String(d));
    }
    for (const c of ["KeyE", "Enter", "NumpadAdd"]) expect(keypadDigitFromCode(c)).toBeNull();
  });

  it("2: entry editing", () => {
    expect(pressKeypadDigit("4703", "1")).toBe("4703");
    expect(pressKeypadDigit("47", "a")).toBe("47");
    expect(pressKeypadDigit("47", "12")).toBe("47");
    expect(pressKeypadDigit("47", "0")).toBe("470");
    expect(backspaceKeypad("")).toBe("");
    expect(backspaceKeypad("47")).toBe("4");
  });

  it("3: incomplete entries", () => {
    const t = tasksWith(true, true);
    for (const e of ["", "470", "47a3"]) {
      expect(evaluateGateKeypad(e, t, "blackout")).toEqual({ kind: "incomplete" });
    }
  });

  it("4: unlock", () => {
    expect(evaluateGateKeypad("4703", tasksWith(true, true), "blackout")).toEqual({ kind: "unlock" });
  });

  it("5: not an emergency in mundane/visitor", () => {
    for (const p of ["mundane", "visitor"] as const) {
      expect(evaluateGateKeypad("4703", tasksWith(true, true), p)).toEqual({ kind: "not_emergency" });
    }
  });

  it("6: rejections", () => {
    expect(evaluateGateKeypad("1234", tasksWith(true, true), "blackout")).toEqual({ kind: "rejected", reason: "wrong_pin" });
    expect(evaluateGateKeypad("4703", tasksWith(false, true), "blackout")).toEqual({ kind: "rejected", reason: "missing_key" });
    expect(evaluateGateKeypad("4703", tasksWith(false, false), "blackout")).toEqual({ kind: "rejected", reason: "missing_key" });
    expect(evaluateGateKeypad("4703", tasksWith(true, false), "blackout")).toEqual({ kind: "rejected", reason: "code_unknown" });
    expect(evaluateGateKeypad("4703", tasksWith(true, true), "chase")).toEqual({ kind: "rejected", reason: "wrong_phase" });
    expect(KEYPAD_ERROR_TEXT.length).toBeGreaterThan(0);
    expect(KEYPAD_INSPECT_TEXT.length).toBeGreaterThan(0);
  });

  it("7: unlock iff PIN, canUnlockBackGate and blackout (property)", () => {
    const phases: GamePhase[] = ["title", "mundane", "visitor", "blackout", "chase", "survived", "caught"];
    fc.assert(
      fc.property(
        fc.stringMatching(/^[0-9]{4}$/),
        fc.boolean(),
        fc.boolean(),
        fc.constantFrom(...phases),
        (entry, key, code, phase) => {
          const tasks = tasksWith(key, code);
          const out = evaluateGateKeypad(entry, tasks, phase);
          expect(out.kind === "unlock").toBe(
            entry === GATE_PADLOCK_CODE && canUnlockBackGate(tasks) && phase === "blackout",
          );
        },
      ),
    );
  });

  it("8: noise floor", () => {
    expect(keypadNoiseFloor(999, 1000)).toBe(64);
    expect(KEYPAD_NOISE_LEVEL).toBe(64);
    expect(keypadNoiseFloor(1000, 1000)).toBe(0);
  });

  it("9: SMS appended on false->true edge", () => {
    const prev = withGateCode(createInitialState(), false);
    const next = withGateCode(prev, true);
    const out = appendGateCodeSms(prev, next, "oldman");
    const added = out.phoneMessages.filter((m) => m.id === GATE_CODE_SMS_ID);
    expect(added).toHaveLength(1);
    expect(added[0].unread).toBe(true);
    expect(added[0].text).toContain("4703");
    expect(added[0].text).toContain("Arthur");
    expect(out.unreadCount).toBe(next.unreadCount + 1);
    expect(out.phoneMessages).toHaveLength(next.phoneMessages.length + 1);
  });

  it("10: SMS idempotent", () => {
    const base = withGateCode(createInitialState(), true);
    const next = withGateCode(base, true);
    expect(appendGateCodeSms(base, next, "oldman")).toBe(next);
    const prev = withGateCode(base, false);
    const once = appendGateCodeSms(prev, next, "foreman");
    const again = appendGateCodeSms(prev, once, "foreman");
    expect(again).toBe(once);
  });

  it("11: requirement lines never leak the PIN", () => {
    for (const key of [true, false]) {
      for (const code of [true, false]) {
        const lines = keypadRequirementLines(tasksWith(key, code));
        expect(lines.key).toBe(key ? "Rear Spare Key: ✓" : "Rear Spare Key: ✗ (Breakroom table)");
        expect(lines.pin).toBe(
          code ? "4-Digit PIN: Known ✓ (check [P] Phone)" : "4-Digit PIN: Unknown ✗ (ask Arthur or Ray)",
        );
        expect(lines.key).not.toContain(GATE_PADLOCK_CODE);
        expect(lines.pin).not.toContain(GATE_PADLOCK_CODE);
      }
    }
  });

  it("12: static guard - gateKeypad.ts imports canUnlockBackGate", () => {
    const src = readFileSync(new URL("./gateKeypad.ts", import.meta.url), "utf8");
    expect(src).toMatch(/import\s*\{[^}]*canUnlockBackGate[^}]*\}\s*from\s*"\.\/gameState"/);
  });

  it("12: static guard - App.tsx uses evaluateGateKeypad and does not leak the PIN", () => {
    const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
    expect(app).toContain("evaluateGateKeypad");
    expect(app).not.toContain("Spare Key + Code 4703 needed");
    expect(app).not.toContain("Code (4703)");
  });
});
