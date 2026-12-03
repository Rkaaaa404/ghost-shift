# Design: SCADA Guided Flow, Gate Keypad, Audible Music, Jumpscare Blending

Implements `requirements.md` (R1–R5). Line numbers refer to the tree audited on this date and are approximate after earlier tasks land. Time values `t` are case seconds; `wallClock(t)` is `01:50:00 + t`.

## 0. File Map

| File | Status | Symbols / change |
|---|---|---|
| `src/sim/scadaGuide.ts` | NEW (pure; imports only `ghost/engine/checker/h3`, `ghost/engine/checker/types`, `ghost/engine/format`, `ghost/sim` types) | `GuideSlotId`, `GuideSlot`, `GUIDE_SLOTS`, `GuideStep`, `SlotFill`, `GuideProgress`, `StepItem`, `getGuideProgress`, `getStepItems`, `applyGuidedStep`, `unpinSlot`, `verdictCursorFor`, `verdictExplanation`, `guideWhyText`, `isClueAvailable`, `SCADA_INTRO_TEXT` |
| `src/sim/scadaGuide.test.ts` | NEW | R1.4–R1.8, R1.11, R1.12, R1.16, R1.18, R1.19 |
| `src/sim/gateKeypad.ts` | NEW (pure; imports only `./gameState`) | `KEYPAD_LENGTH`, `KEYPAD_PHASES`, `KEYPAD_ERROR_TEXT`, `KEYPAD_INSPECT_TEXT`, `KEYPAD_NOISE_LEVEL`, `KEYPAD_NOISE_MS`, `KEYPAD_FLASH_MS`, `GATE_CODE_SMS_ID`, `KeypadOutcome`, `KeypadRejectReason`, `keypadDigitFromCode`, `pressKeypadDigit`, `backspaceKeypad`, `evaluateGateKeypad`, `keypadNoiseFloor`, `keypadRequirementLines`, `appendGateCodeSms` |
| `src/sim/gateKeypad.test.ts` | NEW | R2.1, R2.3–R2.8, R2.11, R2.16 |
| `src/ui/GateKeypadModal.tsx` | NEW | `GateKeypadModal` |
| `src/ui/ScadaTerminalModal.tsx` | MODIFY | guided layout, `runCheck`, `runGuidedStep`, `confirmGuidedVerdict`, `<details>` Advanced panel |
| `src/audio/synthVoices.ts` | MODIFY (append only) | `CALM_PAD`, `CALM_BELL`, `CalmVoiceHandle`, `playCalmPad`, `playCelestaNote`, `KeypadBeepKind`, `playKeypadTone` |
| `src/audio/soundEngine.ts` | MODIFY | `MusicIntent`, intents, gesture listeners, `applyIntents`, `halt*`, calm scheduler, `playKeypadBeep`, `getMusicIntent`, `getHumIntent` |
| `src/App.tsx` | MODIFY | keypad state and refs, `back_gate` routing, `handleGateKeypadSubmit`, noise floor in tick, `isPaused`, keyboard guard, `appendGateCodeSms` in `handleDialogueOption`, checklist PIN line, keypad render |
| `src/scene/WorldCanvas.tsx` | MODIFY (labels only, ~L1522–1534) | `back_gate` prompt texts |
| `src/index.css` | MODIFY | new `.scada-steps…`, `.scada-talking…`, `.scada-board…`, `.scada-advanced…`, `.gate-keypad…` rules; `.jumpscare-ghost-img` mask, jumpsuit mask, lunge keyframes, reduced-motion block |
| `src/audio/soundEngine.test.ts`, `src/audio/synthVoices.test.ts`, `src/scene/sceneHygiene.test.ts` | MODIFY (append new `it`/`describe` blocks only) | R3, R4 |
| `src/ghost/**`, `src/sim/scadaBridge.ts`, `src/sim/gameState.ts`, `src/sim/objectiveGuide.ts`, `src/scene/jumpscarePreload.ts`, `public/**`, `.kiro/steering/**` | UNTOUCHED | |

New test files: 2. Expected final count: **64 files**, 657 + about 40 new tests, 0 failed.

---

## 1. Guided "Talking Factory" SCADA Flow (R1)

### 1.1 Why the current screen fails

The modal opens at `t=660` and shows every tool at once (requirements S1, S2). Clue 3 is a `logbook` entry, so a player who stays on The Belt can never see it (S5). The fix layers the screen: a guided column that does one thing per click, and an Advanced panel that keeps today's tools untouched.

### 1.2 `src/sim/scadaGuide.ts`

```ts
import { isH3A, isH3B, isH3C } from "../ghost/engine/checker/h3";
import type { H3Condition } from "../ghost/engine/checker/types";
import { wallClock } from "../ghost/engine/format";
import type { EvidenceEntry, EvidenceLedger, Witness } from "../ghost/sim";

type Lookup = Pick<EvidenceLedger, "byId">;

export type GuideSlotId = "baseline" | "speed-drop" | "torque-latch";

export interface GuideSlot {
  readonly n: 1 | 2 | 3;
  readonly id: GuideSlotId;
  readonly board: string;          // Proof Board label
  readonly condition: H3Condition; // checker condition this slot mirrors
  readonly clueId: string;         // canonical evidence id the CTA pins
  readonly t: number;
  readonly witness: Witness;
  readonly cta: string;
  readonly why: string;
}

const PREDICATE: Readonly<Record<H3Condition, (e: EvidenceEntry) => boolean>> = {
  "H3-a": isH3A,
  "H3-b": isH3B,
  "H3-c": isH3C,
};

export const GUIDE_SLOTS: readonly GuideSlot[] = [
  {
    n: 1, id: "baseline", board: "[1/3 Baseline]", condition: "H3-c",
    clueId: "EV-SPD-015610", t: 370, witness: "belt",
    cta: "Step 1: Listen to Belt at 01:56:10 & Pin Clue 1",
    why: "The Belt reads about 1197 rpm at 01:56:10. That is normal speed: the 'before' picture every other clue is compared against.",
  },
  {
    n: 2, id: "speed-drop", board: "[2/3 Speed Drop]", condition: "H3-a",
    clueId: "EV-SPD-015611", t: 371, witness: "belt",
    cta: "Step 2: Listen to Belt at 01:56:11 & Pin Clue 2",
    why: "One second later the Belt reads about 1101 rpm. The belt slowed down first. If the motor had failed first (H1), the strain would show up before the slowdown.",
  },
  {
    n: 3, id: "torque-latch", board: "[3/3 Torque Latch]", condition: "H3-b",
    clueId: "EV-STS-015620-B1", t: 380, witness: "logbook",
    cta: "Step 3: Listen to Logbook at 01:56:20 & Pin Clue 3",
    why: "At 01:56:20 the Logbook latched the torque warning bit. The motor was fighting a belt that could not move, nine seconds after the slowdown.",
  },
];

export const SCADA_INTRO_TEXT =
  "Replay is parked at 02:01:00, just after the 02:00:05 thermal trip. Step 1 rewinds to 01:56:10 to hear the line while it was still healthy.";

export type GuideStep = "step-1" | "step-2" | "step-3" | "verdict" | "solved";

export interface SlotFill {
  readonly slot: GuideSlot;
  /** Pinned entries satisfying slot.condition, sorted by (t, id). Empty = unfilled. */
  readonly entries: readonly EvidenceEntry[];
}

export interface GuideProgress {
  readonly step: GuideStep;
  readonly fills: readonly SlotFill[]; // always 3, slot order
  readonly filledCount: 0 | 1 | 2 | 3;
  readonly next: GuideSlot | null;     // first unfilled slot, null when all filled
}

export function getGuideProgress(ledger: Lookup, pins: readonly string[], solved: boolean): GuideProgress {
  const pinned = pins
    .map((id) => ledger.byId(id))
    .filter((e): e is EvidenceEntry => e !== undefined)
    .sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
  const fills = GUIDE_SLOTS.map((slot) => ({ slot, entries: pinned.filter(PREDICATE[slot.condition]) }));
  const next = fills.find((f) => f.entries.length === 0)?.slot ?? null;
  const filledCount = fills.filter((f) => f.entries.length > 0).length as 0 | 1 | 2 | 3;
  const step: GuideStep = solved ? "solved" : next ? (`step-${next.n}` as GuideStep) : "verdict";
  return { step, fills, filledCount, next };
}

export interface StepItem {
  readonly label: "Step 1" | "Step 2" | "Step 3" | "Verdict";
  readonly state: "done" | "current" | "upcoming";
}

export function getStepItems(p: GuideProgress): StepItem[] {
  const slotItems = p.fills.map((f): StepItem => ({
    label: `Step ${f.slot.n}` as StepItem["label"],
    state: p.step === "solved" || f.entries.length > 0 ? "done" : p.next?.id === f.slot.id ? "current" : "upcoming",
  }));
  const verdict: StepItem = {
    label: "Verdict",
    state: p.step === "solved" ? "done" : p.step === "verdict" ? "current" : "upcoming",
  };
  return [...slotItems, verdict];
}

/** Adds the slot's canonical clue once; never reorders or removes other pins. */
export function applyGuidedStep(pins: readonly string[], slot: GuideSlot): string[] {
  return pins.includes(slot.clueId) ? [...pins] : [...pins, slot.clueId];
}

/** Removes every pin that satisfies the slot (Proof Board click, R1.10). */
export function unpinSlot(ledger: Lookup, pins: readonly string[], slot: GuideSlot): string[] {
  const pred = PREDICATE[slot.condition];
  return pins.filter((id) => {
    const e = ledger.byId(id);
    return !(e && pred(e));
  });
}

/** Earliest cursor at which every pin is visible, never earlier than `cursor`, clamped to 900. */
export function verdictCursorFor(ledger: Lookup, pins: readonly string[], cursor: number, windowEnd = 900): number {
  let at = cursor;
  for (const id of pins) {
    const e = ledger.byId(id);
    if (e && e.t > at) at = e.t;
  }
  return Math.min(windowEnd, Math.max(0, Math.round(at)));
}

export function verdictExplanation(p: GuideProgress): string | null {
  if (p.filledCount < 3) return null;
  const drop = p.fills[1].entries[0];
  const strain = p.fills[2].entries[0];
  return `Belt slowed at ${wallClock(drop.t)} BEFORE motor spiked at ${wallClock(strain.t)} -> Conveyor Jam`;
}

export function guideWhyText(p: GuideProgress, cursor: number): string {
  if (p.step === "solved") return "ROOT CAUSE VERIFIED. Factory Floodlight Override & Dawn 911 Rescue are unlocked.";
  if (p.step === "verdict") return verdictExplanation(p) ?? "";
  if (p.filledCount === 0 && p.next?.n === 1 && cursor !== p.next.t) return SCADA_INTRO_TEXT;
  return p.next?.why ?? "";
}

export function isClueAvailable(ledger: Lookup, slot: GuideSlot): boolean {
  const e = ledger.byId(slot.clueId);
  return e !== undefined && e.t === slot.t && e.witness === slot.witness && PREDICATE[slot.condition](e);
}
```

Design notes:

- Slots mirror checker conditions through the exported predicates (requirements S4), so the guide and the checker cannot disagree (R1.5, R1.6). An advanced player who pins `EV-SPD-015609` instead of `015610` still fills slot 1.
- `verdictExplanation` reads times from the actual pins, so it stays truthful for equivalent pins (R1.11).
- `verdictCursorFor` exists because the checker rejects future pins (`BAD_PINS`, S3). Moving the cursor forward to the latest pinned `t` only reveals evidence up to a pin the player already holds, so it respects the "zero future knowledge" rule.

### 1.3 `ScadaTerminalModal.tsx` changes

State is unchanged (`cursor` 660, `witness` belt, `pins`, `hypothesis`, `narration`, `verdict`, `endpointAvailable`, `seanceOnline`, `voiceEnabled`, `customQuestion`, `asking`). All effects (probe, mute, narration fetch, narration speak) are unchanged, so voice playback keeps working through `speakWitnessNarration` (R1.8, R1.17).

New derived values and handlers:

```tsx
const ledger = session.run.ledger;
const progress = useMemo(() => getGuideProgress(ledger, pins, solved), [ledger, pins, solved]);
const stepItems = getStepItems(progress);
const why = guideWhyText(progress, cursor);

const runCheck = (h: HypothesisId, at: number) => {
  const res = evaluateScadaHypothesis({ session, cursor: at, hypothesis: h, pins });
  setVerdict(res);
  if (!res) return;
  if (res.verdict === "supported" && h === "H3-jam") onSolve();
  else if (res.verdict === "contradicted") onWrongVerdict();
};

// Advanced path: identical behaviour to today's runAccusation (R1.13)
const runAccusation = () => runCheck(hypothesis, cursor);

// Guided step: one React batch -> one narration fetch -> one spoken line (R1.8)
const runGuidedStep = (slot: GuideSlot) => {
  setCursor(slot.t);
  setWitness(slot.witness);
  setPins((prev) => applyGuidedStep(prev, slot));
};

// Guided verdict (R1.12)
const confirmGuidedVerdict = () => {
  if (solved) return;
  const at = verdictCursorFor(ledger, pins, cursor);
  setCursor(at);
  setHypothesis("H3-jam");
  runCheck("H3-jam", at);
};
```

Layout (top to bottom). Everything above `<details>` is new; everything inside it is today's markup moved verbatim.

```tsx
<div className="scada-overlay" onClick={(e) => e.stopPropagation()}>
  <div className="scada-terminal">
    {/* header: unchanged, including SIMULATED INCIDENT • GHOST SHIFT PLC badge and the 3 controls (R1.2) */}

    <ol className="scada-steps" aria-label="Root cause proof steps">
      {stepItems.map((s) => (
        <li key={s.label} className={`scada-step is-${s.state}`} aria-current={s.state === "current" ? "step" : undefined}>
          {s.state === "done" ? "✓ " : ""}{s.label}
        </li>
      ))}
    </ol>

    <div className="scada-guide-grid">
      <section className="scada-talking" aria-live="polite">
        <div className="scada-talking-head">PABRIK BISA BICARA • THE FACTORY SPEAKS</div>
        <div className="scada-talking-name">
          {WITNESS_NAMES[witness]} @ {wallClock(cursor)}
          {voiceEnabled && !muted && testimony ? <span className="scada-speaking-dot">● SPEAKING</span> : null}
          {testimony && !muted && (
            <button type="button" className="scada-speak-btn" onClick={() => speakWitnessNarration(testimony, witness, true)}>🔊 SPEAK</button>
          )}
        </div>
        {/* claims + [cites] + MODE line + UNSUPPORTED stamp: today's testimony markup, moved here (R1.9) */}
        <div className="scada-why"><strong>WHY THIS MATTERS:</strong> {why}</div>
      </section>

      <section className="scada-board">
        <div className="scada-sec-label">PROOF BOARD</div>
        {progress.fills.map((f) => {
          const filled = f.entries[0];
          const isNext = progress.next?.id === f.slot.id;
          return (
            <button type="button" key={f.slot.id}
              className={`scada-slot${filled ? " is-filled" : ""}${isNext ? " is-next" : ""}`}
              disabled={!filled}
              onClick={() => setPins((prev) => unpinSlot(ledger, prev, f.slot))}
              title={filled ? "Click to unpin" : "Empty"}>
              <span className="scada-slot-label">{f.slot.board}</span>
              <span>{filled ? `${filled.id} (${wallClock(filled.t)}) — ${filled.summary}` : "— empty —"}</span>
            </button>
          );
        })}

        {progress.step !== "solved" && progress.next && (
          <button type="button" className="scada-cta"
            disabled={!isClueAvailable(ledger, progress.next) || asking}
            onClick={() => progress.next && runGuidedStep(progress.next)}>
            {isClueAvailable(ledger, progress.next) ? progress.next.cta : "Clue unavailable in this run — use Advanced"}
          </button>
        )}

        {progress.step === "verdict" && (
          <div className="scada-verdict-panel">
            <div className="scada-h3-highlight">H3: Conveyor jammed</div>
            <p>{verdictExplanation(progress)}</p>
            <button type="button" className="scada-cta" onClick={confirmGuidedVerdict}>CONFIRM VERDICT &amp; UNLOCK OVERRIDE</button>
          </div>
        )}
        {progress.step === "solved" && <div className="scada-coroner">{why}</div>}
      </section>
    </div>

    {verdict && (/* today's .scada-verdict box, unchanged, moved here (R1.14) */)}

    <details className="scada-advanced">
      <summary>[Advanced: Inspect Raw {visibleEvidence.length} PLC Logs &amp; Modbus FC03]</summary>
      {/* today's .scada-replay block (clock, 5 jump buttons, ±1 s, range slider, wire tap) */}
      {/* today's .scada-grid: witness tabs, quick intents, ask form, raw evidence list | pin ledger, hypotheses, RUN DETERMINISTIC CAUSAL CHECKER */}
    </details>
  </div>
</div>
```

Behaviour details:

- `<details>` is uncontrolled and starts closed on every mount (R1.15). Advanced state does not affect the guided column: the replay cursor and witness are shared, so a judge who scrubs in Advanced sees the Talking Machine follow.
- The Verdict CTA is not rendered while `solved` (R1.12). After reopen, `solved` comes from `state.tasks.scadaSolved`, so the progress bar shows all done even though `pins` reset.
- The primary CTA is the only `.scada-cta` rendered at any time (R1.7): Step CTA when `progress.next` exists, Verdict CTA when `step === "verdict"`, none when solved.
- The hint string in the old pin box is removed; the Proof Board replaces it.

### 1.4 CSS (append to `index.css` after the existing `.scada-*` rules)

Class names: `.scada-steps`, `.scada-step`, `.is-done`, `.is-current`, `.is-upcoming`, `.scada-guide-grid` (2 columns, 1 column under 820 px), `.scada-talking`, `.scada-talking-head`, `.scada-talking-name`, `.scada-speaking-dot` (opacity pulse), `.scada-why`, `.scada-board`, `.scada-slot`, `.is-filled`, `.is-next` (amber border `#ffbf5e` + 1.2 s opacity pulse), `.scada-slot-label`, `.scada-cta` (full-width, `#166534` background, 13 px bold, 12 px padding), `.scada-verdict-panel`, `.scada-h3-highlight`, `.scada-advanced`, `.scada-advanced > summary`. Palette reuses the existing terminal colours (`#07090a`, `#b6f2c4`, `#8fe3a3`, `#6ad8ff`, `#ffbf5e`). No class contains `jumpscare`; animations use `opacity` only.

### 1.5 Tests (`src/sim/scadaGuide.test.ts`)

Ledger from `getScadaSession().run.ledger` (cached, deterministic).

| # | case | assertion |
|---|---|---|
| 1 | canonical clues | each `GUIDE_SLOTS[i].clueId` exists, matches `t`/`witness`, satisfies its predicate; `isClueAvailable` true for all |
| 2 | empty pins | `step-1`, `filledCount 0`, `next.n 1`; `getStepItems` = current/upcoming/upcoming/upcoming |
| 3 | sequential CTAs | `applyGuidedStep` slot 1 → `step-2`; + slot 2 → `step-3`; + slot 3 → `verdict` |
| 4 | out of order | pins `[EV-STS-015620-B1]` → `next.n 1`, Step 3 item `done` |
| 5 | equivalent pin | `[EV-SPD-015609]` fills slot 1 |
| 6 | solved | `step "solved"`, all four items `done` regardless of pins |
| 7 | exactly one current | for every subset of the 3 canonical clues, unsolved → exactly one `current` |
| 8 | `applyGuidedStep` idempotent | applying the same slot twice yields one copy, other pins kept in order |
| 9 | `unpinSlot` | removes `015609` and `015610` for slot 1, keeps `015611` and `B1` |
| 10 | `verdictCursorFor` | canonical pins @371 → 380; @660 → 660; pin beyond 900 clamps to 900; unknown id ignored |
| 11 | explanation | canonical → exactly `Belt slowed at 01:56:11 BEFORE motor spiked at 01:56:20 -> Conveyor Jam`; `null` below 3 |
| 12 | checker agreement (fast-check, 60 runs) | pool = ids visible at 380 with `t >= 360` (all witnesses); `fc.subarray(pool, { maxLength: 8 })` ∪ optional canonical ids → `filledCount === 3` ⇔ `evaluateScadaHypothesis({ cursor: 380, hypothesis: "H3-jam", pins }).verdict === "supported"` (R1.6) |
| 13 | missing clue | fake `{ byId: () => undefined }` → `isClueAvailable` false, `getGuideProgress` does not throw |
| 14 | intro text | empty pins at cursor 660 → `guideWhyText` = `SCADA_INTRO_TEXT`; at 370 → slot 1 `why` |
| 15 | static guards | `scadaGuide.ts` has no `react`, `../audio`, `window`, `document` import/usage; `ScadaTerminalModal.tsx` contains `SIMULATED INCIDENT • GHOST SHIFT PLC`, `speakWitnessNarration`, `<details`, `[Advanced: Inspect Raw` |

---

## 2. Interactive Gate Keypad (R2)

### 2.1 `src/sim/gateKeypad.ts`

```ts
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
```

`evaluateGateKeypad` calls `canUnlockBackGate` and nothing else for tasks (R2.1). The order (PIN first, then items, then phase) gives one error path for every failure, which matches R2.7.

### 2.2 `src/ui/GateKeypadModal.tsx`

```tsx
interface GateKeypadModalProps {
  tasks: ShiftTasks;
  emergency: boolean;                          // phase === "blackout"
  onSubmit: (entry: string) => KeypadOutcome;  // App plays sounds and changes game state
  onDigitSound: () => void;                    // soundEngine.playKeypadBeep("digit")
  onClose: () => void;
}

export function GateKeypadModal({ tasks, emergency, onSubmit, onDigitSound, onClose }: GateKeypadModalProps) {
  const [entry, setEntry] = useState("");
  const [flash, setFlash] = useState<{ kind: "err" | "ok"; text: string } | null>(null);
  const entryRef = useRef("");
  const req = keypadRequirementLines(tasks);

  // Sounds are played outside state updaters (R2.15, StrictMode).
  const commit = (next: string) => {
    const changed = next !== entryRef.current;
    entryRef.current = next;
    setEntry(next);
    return changed;
  };
  const press = (d: string) => { if (commit(pressKeypadDigit(entryRef.current, d))) onDigitSound(); };
  const back = () => { if (commit(backspaceKeypad(entryRef.current))) onDigitSound(); };
  const clear = () => { if (commit("")) onDigitSound(); };
  // ...
}
```

`entryRef` is the source of truth for handlers, so the window key listener below never reads a stale `entry`. `CLR` and `Backspace` play the digit sound only when they removed something (R2.10).

```tsx
const submit = () => {
  const outcome = onSubmit(entryRef.current);
  if (outcome.kind === "rejected") {
    setEntry("");
    setFlash({ kind: "err", text: KEYPAD_ERROR_TEXT });
  } else if (outcome.kind === "not_emergency") {
    setEntry("");
    setFlash({ kind: "ok", text: KEYPAD_INSPECT_TEXT });
  }
  // "unlock": App closes the modal; "incomplete": nothing
};

useEffect(() => {
  if (!flash) return;
  const id = window.setTimeout(() => setFlash(null), KEYPAD_FLASH_MS);
  return () => window.clearTimeout(id);
}, [flash]);

useEffect(() => {
  const onKey = (e: KeyboardEvent) => {
    const d = keypadDigitFromCode(e.code);
    if (d) { e.preventDefault(); press(d); return; }
    if (e.code === "Backspace") { e.preventDefault(); back(); }
    else if (e.code === "Enter" || e.code === "NumpadEnter") { e.preventDefault(); submit(); }
    else if (e.code === "Escape") { e.preventDefault(); onClose(); }
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}, [press, back, submit, onClose]);
```

`e.preventDefault()` on `Enter` also cancels the native activation of a focused digit button, so `Enter` after clicking `7` submits instead of typing another `7`.

Markup:

```tsx
<div className="gate-keypad-overlay" role="dialog" aria-modal="true" aria-label="Loading gate padlock keypad" onClick={(e) => e.stopPropagation()}>
  <div className={`gate-keypad${flash?.kind === "err" ? " is-error" : ""}`}>
    <div className="gate-keypad-title">LINE 3 LOADING GATE • PADLOCK</div>
    <div className="gate-keypad-req">
      <span className={tasks.hasSpareKey ? "ok" : "no"}>{req.key}</span>
      <span className={tasks.hasGateCode ? "ok" : "no"}>{req.pin}</span>
      {!emergency && <span className="gate-keypad-note">Power is on. The gate stays shut until an emergency.</span>}
    </div>
    <div className="gate-keypad-display" aria-live="polite" aria-label={`${entry.length} of 4 digits entered`}>
      {Array.from({ length: KEYPAD_LENGTH }, (_, i) => <span key={i}>{entry[i] ?? "_"}</span>)}
    </div>
    {flash && <div className={`gate-keypad-flash is-${flash.kind}`}>{flash.text}</div>}
    <div className="gate-keypad-keys">
      {["1","2","3","4","5","6","7","8","9"].map((d) => <button type="button" key={d} onClick={() => press(d)}>{d}</button>)}
      <button type="button" onClick={clear}>CLR</button>
      <button type="button" onClick={() => press("0")}>0</button>
      <button type="button" className="gate-keypad-unlock" disabled={entry.length < KEYPAD_LENGTH} onClick={submit}>UNLOCK</button>
    </div>
    <button type="button" className="gate-keypad-close" onClick={onClose}>[ESC / STEP AWAY]</button>
  </div>
</div>
```

### 2.3 `App.tsx` wiring

1. **State and refs** (next to `micRef`, ~L184):
   ```ts
   const [gateKeypadOpen, setGateKeypadOpen] = useState(false);
   const gateKeypadOpenRef = useRef(false);
   const keypadNoiseUntilRef = useRef(0);
   const phaseRef = useRef(state.phase);
   useEffect(() => { gateKeypadOpenRef.current = gateKeypadOpen; }, [gateKeypadOpen]);
   useEffect(() => {
     phaseRef.current = state.phase;
     if (!KEYPAD_PHASES.includes(state.phase)) setGateKeypadOpen(false);   // R2.13
   }, [state.phase]);
   ```
2. **`handleInteract`** (~L300): add before `setState`, and delete the old `if (target === "back_gate") { … }` branch inside the updater (~L399–420):
   ```ts
   if (target === "back_gate") {
     if (!KEYPAD_PHASES.includes(phaseRef.current)) return;
     soundEngine.playClick(300);
     document.exitPointerLock?.();
     setGateKeypadOpen(true);
     return;
   }
   ```
3. **`handleGateKeypadSubmit`** (new `useCallback`, deps `[state.tasks, state.phase]`). Sounds run outside updaters; the updater re-evaluates so the ending is decided on the latest state:
   ```ts
   const handleGateKeypadSubmit = useCallback((entry: string): KeypadOutcome => {
     const outcome = evaluateGateKeypad(entry, state.tasks, state.phase);
     if (outcome.kind === "unlock") {
       soundEngine.playKeypadBeep("ok");
       soundEngine.playDoorOpenClose();
       soundEngine.stopChaseBgm();
       setGateKeypadOpen(false);
       setState((prev) =>
         evaluateGateKeypad(entry, prev.tasks, prev.phase).kind === "unlock"
           ? triggerEnding({ ...prev, clockSeconds: Math.max(prev.clockSeconds, 25 * 3600) }, "escaped_backdoor", "escaped_backdoor")
           : prev
       );
     } else if (outcome.kind === "not_emergency") {
       soundEngine.playKeypadBeep("ok");
       setState((prev) => ({ ...prev, subtitle: KEYPAD_INSPECT_TEXT }));
     } else if (outcome.kind === "rejected") {
       soundEngine.playKeypadBeep("err");
       keypadNoiseUntilRef.current = Date.now() + KEYPAD_NOISE_MS;
       setState((prev) => ({ ...prev, noiseLevel: Math.max(prev.noiseLevel, KEYPAD_NOISE_LEVEL), subtitle: KEYPAD_ERROR_TEXT }));
     }
     return outcome;
   }, [state.tasks, state.phase]);
   ```
   `clockSeconds` handling is copied from today's branch so the ending screen is unchanged. After the old `back_gate` branch is deleted, `canUnlockBackGate` has no remaining use in `App.tsx` (its only call is at ~L414); remove it from the import list, because `tsconfig.json` sets `noUnusedLocals: true`.
4. **100 ms tick** (~L825): `const noise = Math.max(computeNoiseLevel({ … }), keypadNoiseFloor(nowMs, keypadNoiseUntilRef.current));` (`nowMs` is already defined at the top of the interval callback). `modalPaused` is unchanged, so the blackout step keeps running while the keypad is open (R2.9).
5. **`isPaused`** (~L951): add `|| gateKeypadOpen`.
6. **Global keydown** (~L700): after the INPUT/TEXTAREA/SELECT block insert `if (gateKeypadOpenRef.current && e.code !== "Escape" && e.code !== "KeyM") return;`. In the `Escape` branch add `setGateKeypadOpen(false);` (R2.13, R2.14).
7. **`handleDialogueOption`** (~L606): move the existing updater body into a local `resolve(prev)` without behaviour changes, then
   ```ts
   const learnsCode = Boolean(opt.grantGateCode) && !state.tasks.hasGateCode;
   setState((prev) => {
     const node = prev.dialogueNodeId ? DIALOGUE_TREE[prev.dialogueNodeId] : null;
     return appendGateCodeSms(prev, resolve(prev), node?.npcId ?? null);
   });
   if (learnsCode) soundEngine.playPhonePing();
   ```
   The existing `soundEngine.playClick(460)` at the top stays.
8. **Checklist** (~L1508): `3. Speedrun Escape (~3h): Get Spare Key + {state.tasks.hasGateCode ? \`Code (${GATE_PADLOCK_CODE})\` : "Code (ask Arthur or Ray)"} + Rear Loading Gate Keypad` (R2.12).
9. **Render** (after the SCADA modal, ~L1553):
   ```tsx
   {gateKeypadOpen && (
     <GateKeypadModal
       tasks={state.tasks}
       emergency={state.phase === "blackout"}
       onSubmit={handleGateKeypadSubmit}
       onDigitSound={playKeypadDigit}            // useCallback(() => soundEngine.playKeypadBeep("digit"), [])
       onClose={() => setGateKeypadOpen(false)}
     />
   )}
   ```

### 2.4 `WorldCanvas.tsx` prompt texts (~L1522–1534)

```ts
nextTarget = "back_gate";
if (p.phase === "blackout") {
  nextLabel = p.hasSpareKey && p.hasGateCode
    ? "[E] Open Loading Gate Keypad (Key ✓ • PIN ✓)"
    : `[E] Inspect Padlock Keypad (Need ${[!p.hasSpareKey && "Spare Key", !p.hasGateCode && "PIN from Arthur/Ray"].filter(Boolean).join(" + ")})`;
} else {
  nextLabel = "[E] Inspect Loading Gate Padlock (4-digit)";
}
```

All three contain `[E]` (R2.17). `classifyPrompt` tags the first as `branch` in blackout (unchanged guide data) and the others as `optional`. `objectiveGuide.test.ts` passes a literal string and is unaffected.

### 2.5 CSS

`.gate-keypad-overlay` (fixed, `inset: 0`, `z-index: 48`, `rgba(2,3,4,0.82)` backdrop colour), `.gate-keypad` (300 px, gunmetal `#15181a` with `#3f4448` border, 6 px radius), `.gate-keypad-display` (monospace 30 px, `#ffbf5e` on `#050607`, letter-spacing 10 px), `.gate-keypad-keys` (3×4 grid, 54 px square buttons), `.gate-keypad-unlock` (`#166534`), `.gate-keypad-flash.is-err` (`#ff7b72`), `.gate-keypad.is-error` runs `@keyframes gate-keypad-shake` (transform `translateX` ±6 px, 0.32 s, 4 steps). Transform and opacity only.

### 2.6 Tests (`src/sim/gateKeypad.test.ts`)

| # | case | assertion |
|---|---|---|
| 1 | `keypadDigitFromCode` | `Digit0..9`, `Numpad0..9` map; `KeyE`, `Enter`, `NumpadAdd` → null |
| 2 | entry editing | 5th digit ignored; non-digit ignored; backspace on `""` stays `""` |
| 3 | incomplete | `""`, `"470"`, `"47a3"` → `incomplete` |
| 4 | unlock | `"4703"`, both items, blackout → `unlock` |
| 5 | inspect | same in `mundane` and `visitor` → `not_emergency` |
| 6 | rejections | wrong PIN → `wrong_pin`; right PIN without key → `missing_key`; key but `!hasGateCode` → `code_unknown`; `chase` → `wrong_phase` |
| 7 | property (fast-check) | ∀ 4-digit string, booleans, phase: `kind === "unlock"` ⇔ `entry === GATE_PADLOCK_CODE && canUnlockBackGate(tasks) && phase === "blackout"` |
| 8 | noise floor | `keypadNoiseFloor(999, 1000) === 64`; `(1000, 1000) === 0` |
| 9 | SMS edge | false→true appends one `msg-gate-code`, `unread: true`, text contains `4703` and `Arthur` for `oldman`; `unreadCount + 1` |
| 10 | SMS idempotent | true→true and an existing `msg-gate-code` → returned state is `next` unchanged (same reference) |
| 11 | requirement lines | four combinations produce the exact R2.4 strings and never contain `4703` |
| 12 | static guards | `App.tsx` contains neither the leak string `Spare Key + Code 4703 needed` nor the literal `Code (4703)` (the checklist uses `GATE_PADLOCK_CODE` behind `hasGateCode`); `App.tsx` calls `evaluateGateKeypad`; `gateKeypad.ts` imports `canUnlockBackGate`. Post-learning subtitles such as `Ray shared Gate Code 4703` are allowed. |

---

## 3. Audible Music and Reliable Gesture Unlock (R3)

### 3.1 Root causes (requirements A1–A4)

| symptom | cause | fix |
|---|---|---|
| silence after first click on `?autostart=*` | gesture handler only flips `unlocked`; no context is created; earlier `start*` calls already returned | handler calls `unlockFromGesture()`, which creates/resumes the context inside the event and replays stored intents |
| hum and chase never start until a phase change | `startAmbientHum`/`startChaseBgm` return when `ensureCtx()` is `null` and are never retried | intents are stored before the `ctx` check |
| first calm chord up to 4.4 s late | interval keeps running without a context and creates it on a later tick | calm scheduler starts only once a context exists; gesture replay starts the first pad immediately |
| one wasted event kills unlocking | `{ once: true }` on `pointerdown`/`keydown` | listeners persist until `ctx.state === "running"`; add `pointerup` and `touchend` |
| calm theme barely audible, gaps between chords | 0.032 peak straight to `destination`; 4.4 s exponential decay, 4.4 s period | 0.16 peak through `sfxBus`, 5.0 s pads every 2.8 s with a hold, sub-bass and bell notes |
| last chord rings into the blackout | `stopCalmTheme` only clears the timer | tracked voice handles released within 0.3 s |

### 3.2 `synthVoices.ts` additions (append after `ChaseLoop`)

```ts
export const CALM_PAD = {
  peak: 0.16, attack: 1.2, holdUntil: 3.2, dur: 5.0,
  lowpassHz: 720, rootGain: 0.3, partialGain: 0.12, detuneCents: 6,
  subPeak: 0.12, subLowpassHz: 160,
} as const;
export const CALM_BELL = { peak: 0.07, decay: 1.8, partialRatio: 2.76, partialGain: 0.3, lowpassHz: 3200 } as const;
export const CALM_RELEASE_S = 0.3;

export interface CalmVoiceHandle {
  readonly end: number;
  /** Fades every envelope to FLOOR by at + 0.3 s and stops sources by at + 0.35 s. */
  release(at: number): void;
}

function padEnvelope(ctx: BaseAudioContext, t0: number, peak: number): GainNode {
  if (peak > MAX_VOICE_GAIN) throw new RangeError(`voice gain ${peak} > ${MAX_VOICE_GAIN}`);
  const g = ctx.createGain();
  g.gain.setValueAtTime(FLOOR, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + CALM_PAD.attack);
  g.gain.setValueAtTime(peak, t0 + CALM_PAD.holdUntil);
  g.gain.exponentialRampToValueAtTime(FLOOR, t0 + CALM_PAD.dur);
  return g;
}

function makeHandle(end: number, envs: GainNode[], sources: AudioScheduledSourceNode[]): CalmVoiceHandle {
  return {
    end,
    release(at: number): void {
      for (const g of envs) {
        g.gain.cancelScheduledValues(at);
        g.gain.setValueAtTime(Math.min(g.gain.value, MAX_VOICE_GAIN), at);
        g.gain.linearRampToValueAtTime(FLOOR, at + CALM_RELEASE_S);
      }
      for (const s of sources) {
        try { s.stop(at + CALM_RELEASE_S + 0.05); } catch { /* already stopped */ }
      }
    },
  };
}

export function playCalmPad(ctx: BaseAudioContext, out: AudioNode, t0: number, chord: readonly number[]): CalmVoiceHandle {
  const end = t0 + CALM_PAD.dur;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(CALM_PAD.lowpassHz, t0);
  filter.Q.setValueAtTime(0.7, t0);
  const master = padEnvelope(ctx, t0, CALM_PAD.peak);
  filter.connect(master);
  master.connect(out);

  const sources: OscillatorNode[] = [];
  const mixes: GainNode[] = [];
  chord.forEach((f, i) => {
    const o = ctx.createOscillator();
    o.type = i === 0 ? "triangle" : "sine";
    o.frequency.setValueAtTime(f, t0);
    o.detune.setValueAtTime(i % 2 === 0 ? -CALM_PAD.detuneCents : CALM_PAD.detuneCents, t0);
    const mix = ctx.createGain();
    mix.gain.setValueAtTime(i === 0 ? CALM_PAD.rootGain : CALM_PAD.partialGain, t0);
    o.connect(mix);
    mix.connect(filter);
    o.start(t0 + i * 0.06);
    o.stop(end + 0.02);
    sources.push(o);
    mixes.push(mix);
  });

  const sub = ctx.createOscillator();
  sub.type = "sine";
  sub.frequency.setValueAtTime(chord[0] / 2, t0);
  const subFilter = ctx.createBiquadFilter();
  subFilter.type = "lowpass";
  subFilter.frequency.setValueAtTime(CALM_PAD.subLowpassHz, t0);
  const subEnv = padEnvelope(ctx, t0, CALM_PAD.subPeak);
  sub.connect(subFilter);
  subFilter.connect(subEnv);
  subEnv.connect(out);
  sub.start(t0);
  sub.stop(end + 0.02);
  sources.push(sub);

  releaseOnEnd(sub, [filter, master, subFilter, subEnv, ...mixes, ...sources]);
  return makeHandle(end, [master, subEnv], sources);
}

/** Sparse bell: fundamental + inharmonic 2.76x partial, ~1.8 s decay. */
export function playCelestaNote(ctx: BaseAudioContext, out: AudioNode, t0: number, freq: number): CalmVoiceHandle {
  const end = t0 + CALM_BELL.decay;
  const env = envelope(ctx, t0, CALM_BELL.decay, CALM_BELL.peak, 0.004);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(CALM_BELL.lowpassHz, t0);
  lp.connect(env);
  env.connect(out);
  const fund = ctx.createOscillator();
  fund.type = "sine";
  fund.frequency.setValueAtTime(freq, t0);
  fund.connect(lp);
  const part = ctx.createOscillator();
  part.type = "sine";
  part.frequency.setValueAtTime(freq * CALM_BELL.partialRatio, t0);
  const partMix = ctx.createGain();
  partMix.gain.setValueAtTime(CALM_BELL.partialGain, t0);
  part.connect(partMix);
  partMix.connect(lp);
  for (const o of [fund, part]) { o.start(t0); o.stop(end + 0.02); }
  releaseOnEnd(fund, [env, lp, fund, part, partMix]);
  return makeHandle(end, [env], [fund, part]);
}

export type KeypadBeepKind = "digit" | "ok" | "err";

/** Returns the end time on the ctx clock. Peaks: digit 0.12, ok 0.14, err 0.18. */
export function playKeypadTone(ctx: BaseAudioContext, out: AudioNode, t0: number, kind: KeypadBeepKind): number {
  switch (kind) {
    case "digit": // DTMF-like pair
      tone(ctx, out, { type: "sine", t0, dur: 0.09, pitch: [[0, 770]], peak: 0.12, attack: 0.003 });
      return tone(ctx, out, { type: "sine", t0, dur: 0.09, pitch: [[0, 1336]], peak: 0.12, attack: 0.003 });
    case "ok": // rising two-tone + shackle clunk
      tone(ctx, out, { type: "sine", t0, dur: 0.12, pitch: [[0, 1046.5]], peak: 0.14, attack: 0.004 });
      noise(ctx, out, t0 + 0.05, 0.06, { type: "lowpass", freq: [[0, 900]] }, 0.1);
      return tone(ctx, out, { type: "sine", t0: t0 + 0.11, dur: 0.28, pitch: [[0, 1568]], peak: 0.14, attack: 0.004 });
    case "err": { // two beating square pulses
      let end = t0;
      for (const off of [0, 0.22]) {
        for (const f of [146.8, 155.6]) {
          end = Math.max(end, tone(ctx, out, {
            type: "square", t0: t0 + off, dur: 0.18, pitch: [[0, f]], peak: 0.18, attack: 0.004,
            filter: { type: "lowpass", freq: [[0, 1100]] },
          }));
        }
      }
      return end;
    }
  }
}
```

Every envelope passes through `envelope()` or `padEnvelope()`, both of which throw above `MAX_VOICE_GAIN` (R3.14). Mix gains are fixed values ≤ 0.3.

Loudness estimate. One pad's partial sum is `0.3 + 4 × 0.12 = 0.78`, times the 0.16 master, which gives about 0.125 peak (−18 dBFS). During the 2.2 s overlap two pads plus sub-bass (0.12) and a bell (0.07) can reach about 0.44 before the compressor (threshold −14 dB ≈ 0.2, ratio 6). Today's peak is about 0.032 (−30 dBFS), so the calm theme gets about 12–14 dB louder in practice. It stays below the chase loop, whose bus peaks at 0.8.

### 3.3 `soundEngine.ts` changes

```ts
import { /* existing */, playCalmPad, playCelestaNote, playKeypadTone, type CalmVoiceHandle, type KeypadBeepKind } from "./synthVoices";

export type MusicIntent = "calm" | "chase" | "none";
const GESTURE_EVENTS = ["pointerdown", "pointerup", "touchend", "keydown"] as const;
const CALM_PAD_PERIOD_MS = 2800;
/** Two bell notes per chord, an octave above chord tones: [offset s, Hz]. */
const CALM_MOTIF: readonly (readonly (readonly [number, number])[])[] = [
  [[0.7, 659.26], [1.9, 987.77]],  // Am9: E5, B5
  [[0.7, 880.0], [1.9, 783.99]],   // Fmaj9: A5, G5
  [[0.7, 698.46], [1.9, 1046.5]],  // Dm11: F5, C6
  [[0.7, 587.33], [1.9, 783.99]],  // Em7: D5, G5
];

// new fields
private musicIntent: MusicIntent = "none";
private humIntent = false;
private calmPadIdx = 0;
private readonly calmVoices = new Set<CalmVoiceHandle>();
private listening = false;
private readonly onGesture = (): void => this.unlockFromGesture();

constructor() {
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    for (const type of GESTURE_EVENTS) window.addEventListener(type, this.onGesture, { passive: true });
    this.listening = true;
  }
}

private detachGestureListeners(): void {
  if (!this.listening || typeof window === "undefined" || typeof window.removeEventListener !== "function") return;
  for (const type of GESTURE_EVENTS) window.removeEventListener(type, this.onGesture);
  this.listening = false;
}

unlockFromGesture(): void {
  this.unlocked = true;
  const ctx = this.ensureCtx();          // null while muted (R3.5)
  if (!ctx) return;
  if (ctx.state === "running") this.detachGestureListeners();
  else void ctx.resume().then(() => { if (ctx.state === "running") this.detachGestureListeners(); }).catch(() => {});
  this.applyIntents();
}

private applyIntents(): void {
  if (this.muted) return;
  if (this.humIntent) this.startAmbientHum();
  if (this.musicIntent === "calm") this.startCalmTheme();
  else if (this.musicIntent === "chase") this.startChaseBgm();
}

getMusicIntent(): MusicIntent { return this.musicIntent; }
getHumIntent(): boolean { return this.humIntent; }
```

Intent and halt split. Public `stop*` methods record intent and then halt. Mute only halts (R3.1, R3.2, R3.6):

```ts
setMuted(nextMuted: boolean): void {
  this.muted = nextMuted;
  if (nextMuted) {
    this.haltCalm(); this.haltHum(); this.haltChase();
    /* radio + speechSynthesis.cancel(): unchanged */
  } else if (this.unlocked) {
    this.applyIntents();
  }
}

startCalmTheme(): void {
  this.musicIntent = "calm";
  if (this.muted || typeof window === "undefined" || this.calmTimer !== null) return;
  const ctx = this.ensureCtx();
  if (!ctx) return;                                  // deferred to the first gesture
  this.schedulePad(ctx);
  this.calmTimer = window.setInterval(() => {
    const c = this.ensureCtx();
    if (c && !this.muted) this.schedulePad(c);
  }, CALM_PAD_PERIOD_MS);
}

private schedulePad(ctx: AudioContext): void {
  const now = ctx.currentTime;
  for (const h of this.calmVoices) if (h.end < now) this.calmVoices.delete(h);   // lazy prune, no timers
  const idx = this.calmPadIdx++;
  const bus = this.getSfxBus(ctx);
  const t0 = now + 0.02;
  this.calmVoices.add(playCalmPad(ctx, bus, t0, CALM_CHORDS[idx % CALM_CHORDS.length]));
  if (idx % 3 !== 2) {
    for (const [off, hz] of CALM_MOTIF[idx % CALM_MOTIF.length]) {
      this.calmVoices.add(playCelestaNote(ctx, bus, t0 + off, hz));
    }
  }
}

stopCalmTheme(): void { if (this.musicIntent === "calm") this.musicIntent = "none"; this.haltCalm(); }

private haltCalm(): void {
  if (this.calmTimer !== null && typeof window !== "undefined") window.clearInterval(this.calmTimer);
  this.calmTimer = null;
  const at = this.ctx?.currentTime ?? 0;
  for (const h of this.calmVoices) h.release(at);
  this.calmVoices.clear();
}

startAmbientHum(): void { this.humIntent = true; /* existing body (ctx check, 58 Hz saw → 140 Hz LP → 0.018) */ }
stopAmbientHum(): void { this.humIntent = false; this.haltHum(); }
private haltHum(): void { /* existing stopAmbientHum body */ }

startChaseBgm(): void {
  this.musicIntent = "chase";
  this.haltCalm();
  if (this.muted || this.chaseLoop?.running) return;
  const ctx = this.ensureCtx();
  if (!ctx) return;
  this.chaseLoop = new ChaseLoop(ctx, this.getSfxBus(ctx));
  this.chaseLoop.start();
}
stopChaseBgm(): void { if (this.musicIntent === "chase") this.musicIntent = "none"; this.haltChase(); }
private haltChase(): void { this.chaseLoop?.stop(0.3); this.chaseLoop = null; }

stopAll(): void { this.musicIntent = "none"; this.humIntent = false; this.haltCalm(); this.haltHum(); this.haltChase(); }

playKeypadBeep(kind: KeypadBeepKind): void {
  if (this.muted) return;
  const ctx = this.ensureCtx();
  if (!ctx) return;
  playKeypadTone(ctx, this.getSfxBus(ctx), ctx.currentTime + 0.005, kind);
}
```

Call-site check (no App change needed for audio):

- `startShift` already calls `unlockFromGesture()` then `stopChaseBgm()`, `startAmbientHum()`, `startCalmTheme()`. Result: intent `calm`, hum on.
- Phase effect (`[state.phase, muted]`): mundane/visitor → calm + hum; blackout/chase → `startChaseBgm()` (intent `chase`); other → `stopAll()`. On `?autostart=blackout` the intent is `chase` before any gesture, and the first key press starts the chase loop (R3.16).
- `playPowerCut()` calls `stopCalmTheme()` + `stopAmbientHum()`, then the tick calls `startChaseBgm()`. Ends as `chase`, hum off.
- `playSiren()` calls `stopChaseBgm()`. Endings then hit `stopAll()` through the phase effect.
- `scadaBridge.test.ts` calls `soundEngine.startCalmTheme()` in Node with no `window`: the method sets the intent and returns.

### 3.4 Tests

Append to `src/audio/soundEngine.test.ts` (new `describe("gesture replay and calm theme")`). The gesture handler is fetched from the stubbed `window.addEventListener` mock. `freshEngine()` also imports the module singleton, which registers its own listeners first, so tests take the last registration:

```ts
const gesture = (type: string): (() => void) => {
  const calls = (window.addEventListener as unknown as Mock).mock.calls.filter(([t]) => t === type);
  return calls[calls.length - 1][1] as () => void;
};
```

| # | case | assertion |
|---|---|---|
| 1 | listeners | `pointerdown`, `pointerup`, `touchend`, `keydown` registered; options have no `once` |
| 2 | deferred calm + hum | `startAmbientHum(); startCalmTheme()` → 0 nodes; `gesture("pointerdown")()` → 1 context, an osc with frequency 58, exactly 1 compressor, a gain whose writes include 0.16 |
| 3 | deferred chase | `startChaseBgm()` → 0 nodes; `gesture("keydown")()` → drones 110/116.54 present, no gain write equal to 0.16 |
| 4 | pad overlap | after unlock + start: 1 pad master; `vi.advanceTimersByTime(2800)` → 2 masters; each master's writes are `[0.0001, 0.16, 0.16, 0.0001]` |
| 5 | voice cap | after 3 pads and one of each keypad beep, every non-modulator `gain` node write ≤ 0.35 |
| 6 | release | set `currentTime = 1`; `stopCalmTheme()` → every pad/bell osc's last `stop` ≤ 1.35 + 1e-9; `getMusicIntent()` = `none` |
| 7 | mute keeps intent | unlock + `startCalmTheme()` + `setMuted(true)` → intent `calm`, no new nodes on timer advance; `setMuted(false)` → new pad nodes created |
| 8 | intent ownership | `startCalmTheme(); stopChaseBgm()` → still `calm`; `startChaseBgm()` → `chase`, calm timer cleared (no new pad after 2800 ms) |
| 9 | keypad gating | `playKeypadBeep("digit")` before gesture and while muted → 0 nodes; after gesture → nodes created |
| 10 | muted gesture | `setMuted(true); gesture("pointerdown")()` → 0 contexts |

The existing tests stay valid: zero nodes before the gesture and while muted, one compressor, no `new Audio(` and no `/audio/`.

Append to `src/audio/synthVoices.test.ts` (new `describe("calm and keypad voices")`, same `FakeAudioContext`):

| # | case | assertion |
|---|---|---|
| 1 | `playCalmPad` | max voice gain ≤ 0.35 and includes 0.16 and 0.12; `end === t0 + 5.0`; max stop ≤ t0 + 5.02 |
| 2 | pad release | `release(t0 + 1)` → last stop of every osc ≤ t0 + 1.35 + 1e-9 |
| 3 | `playCelestaNote` | max voice gain ≤ 0.07 + 1e-9; end ≤ t0 + 1.8; partial frequency = 2.76 × f |
| 4 | `playKeypadTone` × 3 | each: max voice gain ≤ 0.35 and > 0; end ≤ t0 + 0.45 |
| 5 | cap constants | `CALM_PAD.peak`, `CALM_PAD.subPeak`, `CALM_PAD.rootGain`, `CALM_BELL.peak` are all ≤ `MAX_VOICE_GAIN`; `CALM_PAD.holdUntil < 2.8 + CALM_PAD.attack < CALM_PAD.dur` (overlap invariant) |

---

## 4. Jumpscare Blending (R4)

### 4.1 Approach

The faces are already grey-scale with transparent borders (requirements J1), so no asset or `jumpscarePreload.ts` change is needed. What is missing is a gradual falloff into the red tint layer. CSS masks do this on the compositor without `filter` or blend modes. `object-fit: contain` with `width: auto; height: 86vh` sizes the element box to the image's aspect ratio, so a percentage mask lines up with the image.

### 4.2 CSS (replaces `.jumpscare-ghost-img`, `.jumpscare-ghost-img.is-active`, `@keyframes jumpscare-lunge` and the reduced-motion block, ~L197–232)

```css
.jumpscare-ghost-img {
  position: fixed;
  top: 50%;
  left: 50%;
  height: 86vh;
  width: auto;
  max-width: 90vw;
  object-fit: contain;
  pointer-events: none;
  z-index: 27;
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.72);
  will-change: transform, opacity;
  -webkit-mask-image: radial-gradient(ellipse 50% 50% at 50% 46%, #000 0%, #000 46%, rgba(0, 0, 0, 0.55) 68%, transparent 100%);
  mask-image: radial-gradient(ellipse 50% 50% at 50% 46%, #000 0%, #000 46%, rgba(0, 0, 0, 0.55) 68%, transparent 100%);
  -webkit-mask-repeat: no-repeat;
  mask-repeat: no-repeat;
  -webkit-mask-size: 100% 100%;
  mask-size: 100% 100%;
}
/* Full-body cut-out: fade head-room and legs into the dark instead of an oval */
.jumpscare-ghost-img[src$="ghost_jumpsuit.png"] {
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 6%, #000 82%, transparent 100%);
  mask-image: linear-gradient(to bottom, transparent 0%, #000 6%, #000 82%, transparent 100%);
}
.jumpscare-ghost-img.is-active {
  opacity: 0.94;
  animation: jumpscare-lunge 0.36s steps(4, end) infinite alternate;
}
@keyframes jumpscare-lunge {
  0%   { transform: translate(-50%, -50%) scale(0.72) rotate(-4deg); opacity: 0.55; }
  20%  { transform: translate(-48%, -52%) scale(1.24) rotate(3deg);  opacity: 0.94; }
  45%  { transform: translate(-52%, -48%) scale(1.12) rotate(-3deg); opacity: 0.72; }
  70%  { transform: translate(-49%, -51%) scale(1.28) rotate(2deg);  opacity: 0.94; }
  100% { transform: translate(-50%, -50%) scale(1.14) rotate(-2deg); opacity: 0.86; }
}

@media (prefers-reduced-motion: reduce) {
  .jumpscare-ghost-img.is-active {
    animation: none;
    opacity: 0.94;
    transform: translate(-50%, -50%) scale(1.08);
  }
  .jumpscare-tint.is-active,
  .jumpscare-glow.is-active {
    animation: none;
    opacity: 1;
  }
}
```

Notes:

- The radial mask is fully opaque out to 46 % of each half-axis, 55 % at 68 %, and 0 at the edge. The alpha bounding boxes start 5–13 % inside the frame, so hair, ears and chin fade into the red tint while the eyes and mouth stay solid.
- `[src$="ghost_jumpsuit.png"]` does not match `ghost_jumpsuit_face.png`. Specificity (0,2,0) beats `.jumpscare-ghost-img` (0,1,0).
- `.jumpscare-tint`, `.jumpscare-glow` and `@keyframes jumpscare-pulse` are unchanged.
- `sceneHygiene.test.ts` R2.7 scans every block above; none contains `filter:`, `backdrop-filter:` or `mix-blend-mode:`. `mask-image:` is not matched by `\bfilter\s*:`.

### 4.3 Test (append to `src/scene/sceneHygiene.test.ts`)

`it("U4: ghost image is masked and lunge animates only transform/opacity")`, using the file's `cssBlocks` helper:

- the block with prelude exactly `.jumpscare-ghost-img` contains `mask-image:` and `-webkit-mask-image:`;
- the block `.jumpscare-ghost-img[src$="ghost_jumpsuit.png"]` exists;
- in `@keyframes jumpscare-lunge`, every property name matched by `/([a-z-]+)\s*:/g` is `transform` or `opacity`.

---

## 5. Guardrail Check (R5)

| guardrail | how this design keeps it |
|---|---|
| Simulated Incident Boundary | Badge stays in the header in every state (R1.2); test 15 in §1.5 asserts the string. `factoryBuilder.ts` untouched. |
| No Unfair / Instant Shortcuts | Escape: `blackout` phase + `canUnlockBackGate` + 4 typed digits; a correct PIN without `hasGateCode` is rejected; the checklist no longer leaks the PIN. Override: unchanged `canFlipFactoryOverride` (front door + `scadaSolved`). The guided flow makes the terminal 4 clicks once you are at it, but reaching it during the blackout still takes the full mundane → visitor → blackout chain. |
| Always Playable Offline | Guide is pure and works with `seanceOnline` off; narration falls back to cache/template as today; keypad and audio need no network; mic fallback untouched. |
| Existing tests | No existing test is edited; new assertions live in 2 new files and appended blocks (R5.1). |

---

## 6. Implementation Order and Kiro CLI Tier Routing

Each task ends with `npm run typecheck` plus its targeted tests. The full suite runs after T2, T4, T6 and T8.

| # | task | files | tier | acceptance |
|---|---|---|---|---|
| T1 | Guide helpers | `scadaGuide.ts`, `scadaGuide.test.ts` | sonnet | `vitest run src/sim/scadaGuide.test.ts` |
| T2 | Guided modal + CSS | `ScadaTerminalModal.tsx`, `index.css` (`.scada-*` append) | sonnet (opus review of diff) | full suite; `?autostart=blackout&scada=1`: Steps 1→3 → Confirm → `ROOT CAUSE VERIFIED`; Advanced opens and H1 still contradicts |
| T3 | Keypad helpers | `gateKeypad.ts`, `gateKeypad.test.ts` | sonnet | targeted test |
| T4 | Keypad modal + App + WorldCanvas labels + CSS | `GateKeypadModal.tsx`, `App.tsx`, `WorldCanvas.tsx`, `index.css` (`.gate-keypad-*`) | sonnet | full suite; manual run in §7 |
| T5 | Calm and keypad voices | `synthVoices.ts`, `synthVoices.test.ts` (append) | sonnet | targeted test |
| T6 | Intents, gesture replay, calm scheduler, `playKeypadBeep` | `soundEngine.ts`, `soundEngine.test.ts` (append) | sonnet (opus review of diff) | full suite |
| T7 | Jumpscare mask CSS + hygiene test | `index.css`, `sceneHygiene.test.ts` (append) | haiku | `vitest run src/scene/sceneHygiene.test.ts`; `?jumpscare=stalker|void|jumpsuit` |
| T8 | Build + evidence row | `docs/kiro-log.md` | haiku | `npm run build`; full suite 64 files green |

Escalation follows the skill policy: haiku fails once → sonnet with the failing diff; sonnet fails twice → opus diagnosis.

## 7. Verification Commands

This WSL shell has no Linux `node`. The audit ran the suite with the Windows binary: `"/mnt/c/Program Files/nodejs/node.exe" node_modules/vitest/vitest.mjs run` (349 s for 62 files). The `npm` forms below are for a native shell.

```bash
# 1. Types and targeted tests
npm run typecheck
npx vitest run src/sim/scadaGuide.test.ts src/sim/gateKeypad.test.ts \
  src/audio/soundEngine.test.ts src/audio/synthVoices.test.ts src/scene/sceneHygiene.test.ts

# 2. Full regression: expect "Test Files 64 passed (64)", Tests 657 + new, 0 failed
npm test

# 3. Build
npm run build

# 4. Static guards
#    The workspace is not a git repository. Record checksums of the untouched files before T1
#    and compare after T8 (the second command must print only "OK" lines):
find src/ghost src/sim/scadaBridge.ts src/sim/gameState.ts src/sim/objectiveGuide.ts src/scene/jumpscarePreload.ts public -type f -print0 | xargs -0 sha256sum > ../untouched.sha256   # before T1
sha256sum -c ../untouched.sha256 | grep -v ": OK$"                                                                                                      # after T8: prints nothing
# each of these should print nothing:
grep -n "mixBlendMode\|Spare Key + Code 4703\|Code (4703)" src/App.tsx
grep -n "once: true" src/audio/soundEngine.ts
#    (filter / blend checks on jumpscare CSS are enforced by sceneHygiene.test.ts R2.7)

# 5. Manual checks (dev server)
#   ?autostart=1          first click anywhere -> hum + warm pads within ~0.1 s; no gap between chords over 20 s
#   ?autostart=blackout   first key press -> chase loop starts; calm theme never plays
#   M (mute) then M       music returns in the same phase
#   ?autostart=blackout&scada=1  badge visible; Step 1/2/3 CTAs speak (voice on) and fill the board; Confirm -> solved
#   Full run to blackout without Arthur/Ray: gate [E] opens keypad, PIN ✗; 4703 -> error flash, noise meter jumps to 64
#   Learn PIN from Arthur: [P] shows "Shift Notes" PIN message; Tab shows Code (4703)
#   Blackout with key + PIN: type 4703 + Enter -> chime + door, chase BGM stops, Ending 3 screen
#   ?jumpscare=stalker | void | jumpsuit   face edges dissolve into the red tint; jumpsuit fades at head and feet
```

## 8. Risks and Mitigations

| risk | impact | mitigation |
|---|---|---|
| Guided flow makes the SCADA proof too easy | judges see less deduction | Advanced panel keeps the full manual path; every CTA explains why the clue matters; wrong verdicts are still possible in Advanced. |
| Louder calm theme masks dialogue blips and footsteps | mix balance | Pads run through the compressor; peak 0.16 is a single constant (`CALM_PAD.peak`) for tuning. |
| `ctx.resume()` resolves while still `suspended` (iOS, background tab) | listeners kept | Listeners only detach when `running`; the next gesture retries. |
| `gain.value` during automation reads the last set value on some engines | small click on release | `release` clamps to ≤ 0.35 and ramps over 0.3 s; a click at 0.16 is masked by the fade. |
| Keypad open while the stalker hunts feels unfair | caught while typing | Only wrong entries add noise; typing the right PIN is silent to the stalker; `[ESC]` steps away instantly. |
| StrictMode double-invokes updaters | double sounds | All new sound calls run outside updaters (R2.15). |
| `mask-image` unsupported in very old browsers | unmasked face (today's look) | Graceful: the property is ignored and the scare still works. |
| `<details>` toggle is keyboard-focusable; Space toggles it | none | The global handler ignores only form fields; Space has no game binding. |
