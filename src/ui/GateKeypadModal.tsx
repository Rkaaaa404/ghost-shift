import { useCallback, useEffect, useRef, useState } from "react";
import type { ShiftTasks } from "../sim/gameState";
import {
  backspaceKeypad,
  KEYPAD_ERROR_TEXT,
  KEYPAD_FLASH_MS,
  KEYPAD_INSPECT_TEXT,
  KEYPAD_LENGTH,
  keypadDigitFromCode,
  keypadRequirementLines,
  pressKeypadDigit,
  type KeypadOutcome,
} from "../sim/gateKeypad";

interface GateKeypadModalProps {
  tasks: ShiftTasks;
  emergency: boolean; // phase === "blackout"
  onSubmit: (entry: string) => KeypadOutcome; // App plays sounds and changes game state
  onDigitSound: () => void; // soundEngine.playKeypadBeep("digit")
  onClose: () => void;
}

export function GateKeypadModal({ tasks, emergency, onSubmit, onDigitSound, onClose }: GateKeypadModalProps) {
  const [entry, setEntry] = useState("");
  const [flash, setFlash] = useState<{ kind: "err" | "ok"; text: string } | null>(null);
  const entryRef = useRef("");
  const req = keypadRequirementLines(tasks);

  // Sounds are played outside state updaters (StrictMode-safe).
  const commit = useCallback((next: string) => {
    const changed = next !== entryRef.current;
    entryRef.current = next;
    setEntry(next);
    return changed;
  }, []);
  const press = useCallback(
    (d: string) => {
      if (commit(pressKeypadDigit(entryRef.current, d))) onDigitSound();
    },
    [commit, onDigitSound],
  );
  const back = useCallback(() => {
    if (commit(backspaceKeypad(entryRef.current))) onDigitSound();
  }, [commit, onDigitSound]);
  const clear = useCallback(() => {
    if (commit("")) onDigitSound();
  }, [commit, onDigitSound]);

  const submit = useCallback(() => {
    const outcome = onSubmit(entryRef.current);
    if (outcome.kind === "rejected") {
      commit("");
      setFlash({ kind: "err", text: KEYPAD_ERROR_TEXT });
    } else if (outcome.kind === "not_emergency") {
      commit("");
      setFlash({ kind: "ok", text: KEYPAD_INSPECT_TEXT });
    }
    // "unlock": App closes the modal; "incomplete": nothing
  }, [onSubmit, commit]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), KEYPAD_FLASH_MS);
    return () => window.clearTimeout(id);
  }, [flash]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const d = keypadDigitFromCode(e.code);
      if (d) {
        e.preventDefault();
        press(d);
        return;
      }
      if (e.code === "Backspace") {
        e.preventDefault();
        back();
      } else if (e.code === "Enter" || e.code === "NumpadEnter") {
        e.preventDefault();
        submit();
      } else if (e.code === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, back, submit, onClose]);

  return (
    <div
      className="gate-keypad-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Loading gate padlock keypad"
      onClick={(e) => e.stopPropagation()}
    >
      <div className={`gate-keypad${flash?.kind === "err" ? " is-error" : ""}`}>
        <div className="gate-keypad-title">LINE 3 LOADING GATE • PADLOCK</div>
        <div className="gate-keypad-req">
          <span className={tasks.hasSpareKey ? "ok" : "no"}>{req.key}</span>
          <span className={tasks.hasGateCode ? "ok" : "no"}>{req.pin}</span>
          {!emergency && (
            <span className="gate-keypad-note">Power is on. The gate stays shut until an emergency.</span>
          )}
        </div>
        <div className="gate-keypad-display" aria-live="polite" aria-label={`${entry.length} of 4 digits entered`}>
          {Array.from({ length: KEYPAD_LENGTH }, (_, i) => (
            <span key={i}>{entry[i] ?? "_"}</span>
          ))}
        </div>
        {flash && <div className={`gate-keypad-flash is-${flash.kind}`}>{flash.text}</div>}
        <div className="gate-keypad-keys">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button type="button" key={d} onClick={() => press(d)}>
              {d}
            </button>
          ))}
          <button type="button" onClick={clear}>
            CLR
          </button>
          <button type="button" onClick={() => press("0")}>
            0
          </button>
          <button
            type="button"
            className="gate-keypad-unlock"
            disabled={entry.length < KEYPAD_LENGTH}
            onClick={submit}
          >
            UNLOCK
          </button>
        </div>
        <button type="button" className="gate-keypad-close" onClick={onClose}>
          [ESC / STEP AWAY]
        </button>
      </div>
    </div>
  );
}
