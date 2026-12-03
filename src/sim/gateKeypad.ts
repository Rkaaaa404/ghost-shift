import { GATE_PADLOCK_CODE, canUnlockBackGate, formatClock, type GamePhase, type GameState, type ShiftTasks } from "./gameState";

export const KEYPAD_LENGTH = 4;
export const KEYPAD_PHASES: readonly GamePhase[] = ["mundane", "visitor", "blackout"];
export const KEYPAD_ERROR_TEXT = "INVALID CODE — HE HEARD THE BEEPS!";
export const KEYPAD_INSPECT_TEXT = "Padlock clicks open... then you snap it shut. Ray said: emergencies only.";
export const KEYPAD_NOISE_LEVEL = 64;   // > 52 threshold in stepBlackoutSurvival
export const KEYPAD_NOISE_MS = 2000;
export const KEYPAD_FLASH_MS = 1200;
export const GATE_CODE_SMS_ID = "msg-gate-code";

export type KeypadRejectReason = "wrong_pin" | "missing_key" | "code_unknown" | "wrong_phase";
export type KeypadOutcome =
  | { kind: "incomplete" }
  | { kind: "unlock" }
  | { kind: "not_emergency" }
  | { kind: "rejected"; reason: KeypadRejectReason };

/** "Digit7" | "Numpad7" -> "7"; anything else -> null. */
export function keypadDigitFromCode(code: string): string | null {
  const m = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  return m ? m[1] : null;
}

export function pressKeypadDigit(entry: string, digit: string): string {
  if (!/^[0-9]$/.test(digit) || entry.length >= KEYPAD_LENGTH) return entry;
  return entry + digit;
}

export function backspaceKeypad(entry: string): string {
  return entry.slice(0, -1);
}

export function evaluateGateKeypad(entry: string, tasks: ShiftTasks, phase: GamePhase): KeypadOutcome {
  if (!/^[0-9]{4}$/.test(entry)) return { kind: "incomplete" };
  if (entry !== GATE_PADLOCK_CODE) return { kind: "rejected", reason: "wrong_pin" };
  if (!canUnlockBackGate(tasks)) {
    return { kind: "rejected", reason: tasks.hasSpareKey ? "code_unknown" : "missing_key" };
  }
  if (phase === "blackout") return { kind: "unlock" };
  if (phase === "mundane" || phase === "visitor") return { kind: "not_emergency" };
  return { kind: "rejected", reason: "wrong_phase" };
}

export function keypadNoiseFloor(nowMs: number, penaltyUntilMs: number): number {
  return nowMs < penaltyUntilMs ? KEYPAD_NOISE_LEVEL : 0;
}

export function keypadRequirementLines(tasks: ShiftTasks): { key: string; pin: string } {
  return {
    key: tasks.hasSpareKey ? "Rear Spare Key: ✓" : "Rear Spare Key: ✗ (Breakroom table)",
    pin: tasks.hasGateCode ? "4-Digit PIN: Known ✓ (check [P] Phone)" : "4-Digit PIN: Unknown ✗ (ask Arthur or Ray)",
  };
}

const GIVER_NAME: Readonly<Record<string, string>> = {
  foreman: "Ray (Line 3 Foreman)",
  oldman: "Arthur",
  maya: "Maya",
};

/** Appends the PIN note exactly once, on the false -> true edge of hasGateCode (R2.11). */
export function appendGateCodeSms(prev: GameState, next: GameState, giverNpcId: string | null): GameState {
  if (prev.tasks.hasGateCode || !next.tasks.hasGateCode) return next;
  if (next.phoneMessages.some((m) => m.id === GATE_CODE_SMS_ID)) return next;
  const giver = (giverNpcId && GIVER_NAME[giverNpcId]) || "a regular";
  return {
    ...next,
    unreadCount: next.unreadCount + 1,
    phoneMessages: [
      ...next.phoneMessages,
      {
        id: GATE_CODE_SMS_ID,
        sender: "Shift Notes",
        time: formatClock(next.clockSeconds),
        text: `Saved from ${giver}: Loading Gate padlock PIN ${GATE_PADLOCK_CODE}. Needs the Rear Spare Key too (Breakroom table). Emergencies only.`,
        unread: true,
      },
    ],
  };
}
