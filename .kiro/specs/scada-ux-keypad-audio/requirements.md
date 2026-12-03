# Requirements: SCADA Guided Flow, Gate Keypad, Audible Music, Jumpscare Blending

Author: Kiro Technical Advisor (`claude-opus-5.5`), read-only audit. No file under `src/` or `public/` was modified while writing this spec.
Companion: `design.md` (file map, symbols, constants, code sketches, test plans, task routing, verification commands).
Steering: `.kiro/steering/game-design.md` (Simulated Incident Boundary, No Unfair / Instant Shortcuts, Always Playable Offline).
Baseline: `vitest run` on the current tree (re-run during this audit, 349 s) reports **62 test files, 657 tests, all passing**. Every requirement below keeps those 657 tests green. New tests are additive.

## 0. Audit Findings

Facts come from reading `src/ui/ScadaTerminalModal.tsx`, `src/sim/scadaBridge.ts`, `src/audio/soundEngine.ts`, `src/audio/synthVoices.ts`, `src/App.tsx`, `src/scene/WorldCanvas.tsx`, `src/index.css`, `src/sim/gameState.ts`, `src/sim/objectiveGuide.ts`, `src/scene/jumpscarePreload.ts`, the checker under `src/ghost/engine/checker/`, the existing tests that scan these files, and from two measurements: a one-off `vite-node` probe of `getScadaSession()` (deleted afterwards) and a Pillow scan of the five ghost PNGs.

### SCADA terminal (U1)

- **S1. The modal opens at the end of the story.** `useState<number>(660)` puts the replay cursor at `02:01:00`, after the `02:00:05` thermal trip. The three clues the checker needs sit 290 s earlier at `t=370..380`.
- **S2. The first screen is a wall of data.** At `t=660` the default witness (The Belt) has **661** visible ledger entries (one per second, `t=0..660`); all seven witnesses together have **4,275**. The UI shows 7 witness tabs, 3 quick intents, a free-text form, 5 jump buttons, ±1 s buttons, a 0–900 range slider, a hex FC03 wire tap (`40001=… | 40005=…`), the 14 newest entries, a pin ledger, 3 hypotheses and the checker button, all at once. The only guidance is one grey hint string inside the empty pin box.
- **S3. The three canonical clues (measured):**

  | slot | evidence id | t | wall clock | witness | ledger summary | H3 condition it satisfies |
  |---|---|---|---|---|---|---|
  | 1 Baseline | `EV-SPD-015610` | 370 | `01:56:10` | `belt` | `Speed 1197 rpm` | `H3-c` (in-band speed, `t <= H3_ORDER_T = 370`) |
  | 2 Speed Drop | `EV-SPD-015611` | 371 | `01:56:11` | `belt` | `Speed 1101 rpm` | `H3-a` (low speed, `t >= 370`) |
  | 3 Torque Latch | `EV-STS-015620-B1` | 380 | `01:56:20` | `logbook` | `Torque warning bit (1) set` | `H3-b` (torque latch) |

  With those three pins, `evaluateScadaHypothesis` returns `H3-jam: supported` at cursor 380 and at 660, `H1: contradicted` (by `EV-SPD-015611`, `EV-STS-015620-B1`) and `H2: contradicted`. At cursor 371 the same pins return `null` (`BAD_PINS`, because `EV-STS-015620-B1` is in the future). `EV-SPD-015609` (1200 rpm) also satisfies `H3-c`.
- **S4. Rule H3's verdict depends only on the pins.** `ruleH3(visible, pins)` returns `supported` exactly when each of `H3-a`, `H3-b`, `H3-c` has at least one satisfying pin; `visible` only picks the `missingEvidence` candidate. The predicates `isH3A`, `isH3B`, `isH3C` are exported from `src/ghost/engine/checker/h3.ts`. A guide built on those predicates cannot disagree with the checker.
- **S5. Rendering a clue requires the right witness and cursor.** The evidence list shows `visibleEvidence.slice(-14)` for the selected witness only. Clue 3 is a `logbook` entry and never appears while The Belt is selected.

### Loading gate (U2)

- **G1. The escape is a single key press.** In `handleInteract`, `target === "back_gate"` with `phase === "blackout" && canUnlockBackGate(tasks)` immediately calls `triggerEnding(…, "escaped_backdoor")`. Outside that case it only sets a subtitle.
- **G2. The PIN leaks before it is learned.** The Tab checklist always prints `Code (4703)`, and the non-blackout `back_gate` subtitle always prints `Code 4703`. The WorldCanvas label prints `4703` only when `hasGateCode` is true.
- **G3. Nothing records the PIN for later.** `hasGateCode` is granted by dialogue options with `grantGateCode: true` (`foreman_done2`, two `oldman` nodes). No phone message is added. `GATE_PADLOCK_CODE = "4703"` exists in `gameState.ts` but is unused by `App.tsx`.
- **G4. Noise is recomputed every tick.** The 100 ms loop sets `noiseLevel` from `computeNoiseLevel(...)` on every tick, so any one-off `noiseLevel` write is overwritten within 100 ms. `stepBlackoutSurvival` raises `stalkerAlert` by `(noise - 45) * 0.85 * dt` while noise > 52. The blackout step is skipped only while `phoneOpen`, `scadaOpen` or a dialogue is active.
- **G5. React runs state updaters twice in development.** `main.tsx` wraps `<App />` in `<StrictMode>`. Sounds triggered inside `setState(prev => …)` updaters play twice in dev. Existing code does this; new code must not.

### Audio (U3)

- **A1. The gesture listener unlocks a flag, not the audio.** The constructor registers `pointerdown` and `keydown` with `{ once: true }`. The handler sets `this.unlocked = true` and resumes `this.ctx` only if a context already exists. It never creates the `AudioContext` and never restarts anything.
- **A2. Music requested before the first gesture is dropped, not deferred.** On `?autostart=…` the phase effect calls `startAmbientHum()`, `startCalmTheme()` or `startChaseBgm()` before any gesture. `ensureCtx()` returns `null`, so `startAmbientHum` and `startChaseBgm` return and are never retried until the phase changes. `startCalmTheme` keeps a 4.4 s `setInterval` that eventually creates the context on a later tick, outside any gesture, so the first audible chord arrives up to 4.4 s after the click. With `?autostart=blackout` or `chase`, the chase loop stays silent for the whole phase.
- **A3. `once: true` can burn the only listener on a non-activating event.** Browsers do not grant user activation for every `keydown` (for example `Escape`), and on touch devices `pointerdown` does not grant it either (`pointerup`/`touchend` do). After such an event the listeners are gone and only an explicit `unlockFromGesture()` (title screen START) can recover.
- **A4. The calm theme is close to inaudible and has gaps.** Each chord's master gain peaks at `0.032` (about −30 dBFS) and goes straight to `ctx.destination`, bypassing the `sfxBus` compressor. The partial gains sum to 0.99, so the peak output is about 0.032. The envelope decays exponentially from `t+0.9` to `0.001` at `t+4.4`, and the next chord starts at `t+4.4`, so every bar ends in near-silence. `stopCalmTheme()` clears only the timer; up to 4.5 s of the last chord keeps ringing into the blackout.
- **A5. Test constraints.** `soundEngine.test.ts` stubs `window` with `{ AudioContext, addEventListener: vi.fn(), setInterval, clearInterval }` (no `removeEventListener`, no `document`), requires zero nodes before the first gesture and while muted, one compressor bus, no `new Audio(` and no `/audio/` string. `synthVoices.ts` exports `MAX_VOICE_GAIN = 0.35` and `envelope()` throws above it; `synthVoices.test.ts` asserts every non-modulator gain write ≤ 0.35 for one-shots.

### Jumpscare images (U4)

- **J1. Measured asset facts.** All five PNGs are RGBA, 8-bit. Sizes match `GHOST_IMAGE_SIZE` (512×512, `ghost_jumpsuit.png` 512×768), and `jumpscarePreload.test.ts` checks them against the IHDR bytes. Opaque pixels are grey-scale (0.0 % of pixels with alpha > 32 have chroma > 40, except `ghost_jumpsuit.png` at 2 %). The edges are **not** opaque `#000000`: every pixel in the outer 24 px band has alpha ≤ 128, and the alpha bounding boxes start 26–65 px inside the frame. Four faces already have a wide soft alpha falloff (semi-transparent ÷ opaque pixels ≈ 1.11). `ghost_jumpsuit.png` is a hard cut-out (0.03).
- **J2. Why they do not blend today.** `.jumpscare-ghost-img.is-active` shows the image at `opacity: 1` with no mask. The grey face (median luminance 81–164 of 255 for four images) sits on top of the red radial tint as a flat sticker, and the full-body jumpsuit shows a crisp silhouette edge.
- **J3. Hygiene guard.** `sceneHygiene.test.ts` (R2.7) rejects `filter:`, `backdrop-filter:` and `mix-blend-mode:` in any CSS rule whose selector contains `jumpscare` and in every `@keyframes jumpscare-*`. `App.tsx` must not contain `mixBlendMode`.

## 1. Glossary

- **Guide slot**: one of the three Proof Board positions in S3. A slot is *filled* when any current pin satisfies its H3 condition, not only the canonical ID.
- **Guided step**: Step 1, Step 2, Step 3 or Verdict. The *current step* is the first unfilled slot in slot order, or Verdict when all three are filled.
- **Primary CTA**: the single highlighted button that performs the current step.
- **Advanced panel**: the collapsed `<details>` element holding the raw replay controls, wire tap, witness tabs, interrogation inputs, raw evidence list and free hypothesis picker.
- **Music intent**: what the game has asked the `SoundEngine` to play (`"calm" | "chase" | "none"`, plus a separate hum flag), independent of whether audio is currently possible.
- **Gesture replay**: on the first user-activating event, create or resume the `AudioContext` inside that event and start whatever the music intent says.
- **Keypad outcome**: the result of evaluating a 4-digit entry against the tasks and phase (`incomplete`, `unlock`, `not_emergency`, `rejected`).

## 2. Requirements (EARS)

### R1. Guided "Talking Factory" SCADA flow (U1)

User story: As a first-time player, I want the SCADA terminal to tell me the next thing to do and why it matters, so I can prove the Line 3 root cause without reading hex registers or hundreds of log lines. As a technical judge, I want every raw tool to remain one click away.

- **R1.1** The system SHALL keep `src/ghost/sim/**`, `src/ghost/engine/**`, `src/ghost/data/**` and `src/sim/scadaBridge.ts` byte-for-byte unchanged.
- **R1.2** The modal SHALL always render the badge text `SIMULATED INCIDENT • GHOST SHIFT PLC`, in every guided step, in the solved state, and whether the Advanced panel is open or closed.
- **R1.3** The modal SHALL render a step progress bar with exactly four items in this order: `Step 1`, `Step 2`, `Step 3`, `Verdict`. Each item SHALL show one of three states: done, current, upcoming. Exactly one item SHALL be current while the case is unsolved.
- **R1.4** The current step SHALL be the first unfilled guide slot in slot order (1 Baseline, 2 Speed Drop, 3 Torque Latch). WHEN all three slots are filled, the current step SHALL be Verdict. WHEN `solved` is true, all four items SHALL show done.
- **R1.5** A guide slot SHALL count as filled exactly when at least one pinned entry satisfies that slot's condition: slot 1 `isH3C`, slot 2 `isH3A`, slot 3 `isH3B`. The guide SHALL use these exported predicates and SHALL NOT reimplement the thresholds.
- **R1.6** FOR ALL pin sets that are visible at a cursor `c`, "all three slots filled" SHALL be true if and only if `evaluateScadaHypothesis({ cursor: c, hypothesis: "H3-jam", pins })?.verdict === "supported"`.
- **R1.7** The modal SHALL show exactly one Primary CTA while the case is unsolved. Its labels SHALL be:
  - Step 1: `Step 1: Listen to Belt at 01:56:10 & Pin Clue 1`
  - Step 2: `Step 2: Listen to Belt at 01:56:11 & Pin Clue 2`
  - Step 3: `Step 3: Listen to Logbook at 01:56:20 & Pin Clue 3`
  - Verdict: `CONFIRM VERDICT & UNLOCK OVERRIDE`
- **R1.8** WHEN the player activates a Step CTA, the modal SHALL, in one React update, set the cursor to the slot's `t`, select the slot's witness, and add the slot's canonical evidence ID to the pins if it is not already present. The existing narration effect SHALL then fetch the `observe` testimony for that witness and cursor and, IF voice is enabled and the game is not muted, speak it through `speakWitnessNarration`.
- **R1.9** The modal SHALL show a "Talking Machine" panel (heading `PABRIK BISA BICARA • THE FACTORY SPEAKS`) that names the witness currently speaking, shows its current testimony claims with their cited evidence IDs (same data as today's testimony box), keeps the `🔊 SPEAK` replay button and the `UNSUPPORTED SPECULATION — CITATION CAGED` stamp, and shows a plain-English "Why this matters" sentence for the current step.
- **R1.10** The modal SHALL show a 3-slot Proof Board with labels `[1/3 Baseline]`, `[2/3 Speed Drop]`, `[3/3 Torque Latch]`. A filled slot SHALL show the pinned evidence ID, its wall-clock time and its ledger summary. The next missing slot SHALL be visually highlighted. Activating a filled slot SHALL unpin the entries that fill it.
- **R1.11** WHEN all three slots are filled and the case is unsolved, the modal SHALL highlight `H3: Conveyor jammed` and show the explanation `Belt slowed at {A} BEFORE motor spiked at {B} -> Conveyor Jam`, where `{A}` is the wall clock of the earliest pin filling slot 2 and `{B}` is the wall clock of the earliest pin filling slot 3. With the canonical clues the text SHALL read `Belt slowed at 01:56:11 BEFORE motor spiked at 01:56:20 -> Conveyor Jam`.
- **R1.12** WHEN the player activates `CONFIRM VERDICT & UNLOCK OVERRIDE`, the modal SHALL evaluate `H3-jam` at `max(cursor, latest pinned t)` (clamped to 900), move the cursor there, store the verdict, and call `onSolve()` exactly when the verdict is `supported`. The button SHALL be disabled while `solved` is true.
- **R1.13** The modal SHALL keep the free hypothesis picker (H1, H2, H3) and the `RUN DETERMINISTIC CAUSAL CHECKER` button inside the Advanced panel with today's behaviour: `supported` for H3 calls `onSolve()`; `contradicted` calls `onWrongVerdict()`. This keeps the misdiagnosis path to Ending 4.
- **R1.14** The verdict result box (verdict title, contradicting IDs, missing proof, coroner line) SHALL render outside the Advanced panel so the outcome of either path is always visible.
- **R1.15** The modal SHALL put the replay clock buttons, ±1 s buttons, range slider, FC03 wire tap, 7 witness tabs, quick intents, free-text question form and raw evidence list inside one `<details>` element that is closed when the modal opens. Its `<summary>` SHALL read `[Advanced: Inspect Raw {N} PLC Logs & Modbus FC03]`, where `{N}` is the number of entries visible for the selected witness at the cursor (661 when the modal opens at `t=660` on The Belt).
- **R1.16** The modal SHALL keep the initial cursor at `t=660` and the initial witness `belt`. The Talking Machine panel SHALL say, before Step 1, that the replay is parked at `02:01:00` just after the trip and that Step 1 rewinds to `01:56:10`.
- **R1.17** The guided flow SHALL work with the Séance offline (no `/api/narrate`) and with voice off or the game muted. Speech SHALL remain optional; no step SHALL wait for speech.
- **R1.18** The guide logic SHALL live in `src/sim/scadaGuide.ts` as pure functions with no React, DOM or audio imports, and SHALL be covered by `src/sim/scadaGuide.test.ts`.
- **R1.19** IF a guided step's canonical evidence ID is not present in the ledger, THEN the CTA SHALL be disabled with the text `Clue unavailable in this run — use Advanced` and the modal SHALL NOT throw.

### R2. Interactive 4-digit loading gate keypad (U2)

User story: As a player, I want to punch the padlock PIN myself under pressure, so the escape feels earned and a wrong guess has a cost.

- **R2.1** The system SHALL keep `canUnlockBackGate(tasks)` unchanged (`hasSpareKey && hasGateCode`) and SHALL use it as the only task check for the escape.
- **R2.2** WHEN the player presses `[E]` on the `back_gate` target in phase `mundane`, `visitor` or `blackout`, the system SHALL open the Gate Keypad modal and exit pointer lock. Pressing `[E]` SHALL NOT trigger any ending by itself.
- **R2.3** The keypad SHALL show a 4-position display (`_ _ _ _`, filled left to right with the typed digits), buttons `0`–`9`, `CLR` and `UNLOCK`, and a close control. It SHALL accept keyboard `Digit0`–`Digit9` and `Numpad0`–`Numpad9` (append), `Backspace` (delete last), `Enter`/`NumpadEnter` (submit) and `Escape` (close). A fifth digit SHALL be ignored. `UNLOCK` SHALL be disabled until 4 digits are entered.
- **R2.4** The keypad SHALL show the padlock requirements: `Rear Spare Key: ✓` or `Rear Spare Key: ✗ (Breakroom table)`, and `4-Digit PIN: Known ✓ (check [P] Phone)` or `4-Digit PIN: Unknown ✗ (ask Arthur or Ray)`. It SHALL NOT display the PIN itself.
- **R2.5** WHEN a 4-digit entry equals `GATE_PADLOCK_CODE` AND `canUnlockBackGate(tasks)` AND phase is `blackout`, the system SHALL play the keypad `ok` sound and the door sound, stop the chase BGM, close the keypad and call `triggerEnding(…, "escaped_backdoor", "escaped_backdoor")`.
- **R2.6** WHEN a 4-digit entry equals `GATE_PADLOCK_CODE` AND `canUnlockBackGate(tasks)` AND phase is `mundane` or `visitor`, the system SHALL play the `ok` sound, keep the game running, and show `Padlock clicks open... then you snap it shut. Ray said: emergencies only.`
- **R2.7** WHEN a 4-digit entry is submitted and none of R2.5 or R2.6 applies (wrong PIN, spare key missing, or PIN not yet learned), the system SHALL play the keypad `err` sound, show `INVALID CODE — HE HEARD THE BEEPS!` in the keypad for 1.2 s, clear the entry, set the subtitle to the same text, and raise the noise floor to 64 for 2.0 s.
- **R2.8** WHILE a keypad noise penalty is active, the 100 ms loop SHALL use `max(computeNoiseLevel(...), 64)` as the noise level, so the HUD meter and `stepBlackoutSurvival` both see it.
- **R2.9** The keypad SHALL pause player movement and world interaction (included in `isPaused`) but SHALL NOT pause the blackout survival step. The stalker keeps listening while the player types.
- **R2.10** Each digit press SHALL play the keypad `digit` sound. `CLR` and `Backspace` SHALL play the `digit` sound only when they remove at least one digit.
- **R2.11** WHEN `tasks.hasGateCode` changes from false to true through any dialogue option, the system SHALL append one phone message with id `msg-gate-code`, sender `Shift Notes`, the current `formatClock` time, `unread: true`, and text containing `4703` and the NPC who gave it, and SHALL increment `unreadCount` by 1. The message SHALL be appended at most once per shift.
- **R2.12** The Tab checklist SHALL show `Code (4703)` only when `hasGateCode` is true, and `Code (ask Arthur or Ray)` otherwise. No other UI text outside dialogue and the R2.11 message SHALL show the PIN before `hasGateCode` is true.
- **R2.13** The keypad SHALL close WHEN the phase becomes `chase`, `survived`, `caught` or `title`, and WHEN the global `Escape` handler runs.
- **R2.14** WHILE the keypad is open, the global keyboard handler SHALL ignore every key except `Escape` and `KeyM` (mute), so digits and `P`/`Tab`/`F`/`C` do not leak into other systems.
- **R2.15** All sounds for keypad outcomes SHALL be played outside `setState` updater functions (G5).
- **R2.16** The keypad outcome logic SHALL live in `src/sim/gateKeypad.ts` as pure functions (outcome evaluation, entry editing, gate-code SMS append) covered by `src/sim/gateKeypad.test.ts`.
- **R2.17** The `back_gate` prompt in `WorldCanvas.tsx` SHALL contain `[E]` in every phase where R2.2 applies and SHALL NOT show the PIN unless `hasGateCode` is true.

### R3. Audible midnight music and reliable gesture unlock (U3)

User story: As a player, I want music and hum to start on my very first click or key press, at a level I can hear, and to match the phase I am in.

- **R3.1** The `SoundEngine` SHALL record a music intent (`"calm" | "chase" | "none"`) and a hum intent (boolean) on every `startCalmTheme`, `startChaseBgm`, `startAmbientHum`, `stopCalmTheme`, `stopChaseBgm`, `stopAmbientHum` and `stopAll` call, including calls made while muted, before the first gesture, or without `window`.
- **R3.2** `stopCalmTheme()` SHALL reset the music intent to `"none"` only if it is `"calm"`; `stopChaseBgm()` only if it is `"chase"`. `startChaseBgm()` SHALL silence the calm theme through a private halt method, and the music intent SHALL be `"chase"` when it returns.
- **R3.3** WHEN a gesture listener fires, the engine SHALL call `unlockFromGesture()` synchronously inside the event. `unlockFromGesture()` SHALL create the `AudioContext` if missing, call `resume()` if suspended, and then start the hum if the hum intent is set and start the calm theme or chase loop according to the music intent.
- **R3.4** The engine SHALL listen for `pointerdown`, `pointerup`, `touchend` and `keydown` on `window` without `once: true`, and SHALL remove all four listeners only after the context reports `state === "running"`. Removal SHALL be skipped when `window.removeEventListener` is not a function.
- **R3.5** WHILE muted, a gesture SHALL set the unlocked flag but SHALL create no context and no nodes. WHEN un-muted after a gesture, the engine SHALL restart audio from the stored intents.
- **R3.6** `setMuted(true)` SHALL silence all music and hum without clearing the intents. `setMuted(false)` SHALL re-apply the intents.
- **R3.7** Before the first gesture, every public method SHALL create zero audio nodes (existing test).
- **R3.8** The calm theme SHALL route through the shared `sfxBus` compressor, not `ctx.destination`.
- **R3.9** The calm theme SHALL schedule one pad every 2.8 s. Each pad SHALL last 5.0 s with a master envelope that rises linearly to 0.16 by 1.2 s, holds 0.16 until 3.2 s, and decays to 0.0001 by 5.0 s, so consecutive pads overlap by 2.2 s and the summed master envelope never drops below 0.13 (−1.3 dB from the peak) after the first 1.2 s.
- **R3.10** Each pad SHALL include a low-passed sub-bass voice one octave below the chord root (peak ≤ 0.12, low-pass ≤ 180 Hz) and the chord partials through a low-pass at about 720 Hz.
- **R3.11** The calm theme SHALL add sparse celesta/bell motif notes: two notes per pad at +0.7 s and +1.9 s, skipped on every third pad, each with peak ≤ 0.07 and decay ≤ 1.8 s. The note sequence SHALL be deterministic (no `Math.random`).
- **R3.12** WHEN `stopCalmTheme()` or a mute silences the calm theme, every pad and bell still sounding SHALL fade to 0.0001 within 0.3 s and its sources SHALL stop within 0.35 s.
- **R3.13** The `SoundEngine` SHALL expose `playKeypadBeep(kind: "digit" | "ok" | "err"): void`, routed through `sfxBus`, silent and node-free while muted or before the first gesture.
- **R3.14** Every voice-level gain node created by the calm theme, the bell notes and the keypad sounds SHALL peak at ≤ `MAX_VOICE_GAIN` (0.35). These voices SHALL be built in `synthVoices.ts` with an envelope that throws above `MAX_VOICE_GAIN`.
- **R3.15** `soundEngine.ts` SHALL still contain no `new Audio(` and no `/audio/` string, and SHALL still create exactly one compressor per context.
- **R3.16** WHEN the first gesture happens during `blackout` or `chase` (music intent `"chase"`), the chase loop SHALL start and the calm theme SHALL NOT start.

### R4. Jumpscare image blending (U4)

User story: As a player, I want the ghost face to emerge out of the red darkness instead of appearing as a pasted photo.

- **R4.1** `.jumpscare-ghost-img` SHALL apply a `mask-image` (and `-webkit-mask-image`) radial gradient that is fully opaque in the face centre and reaches full transparency at the element edge.
- **R4.2** `ghost_jumpsuit.png` (full body, hard cut-out) SHALL use its own vertical `linear-gradient` mask that fades the top 6 % and the bottom 18 %, selected with `.jumpscare-ghost-img[src$="ghost_jumpsuit.png"]`.
- **R4.3** The active image SHALL peak at `opacity: 0.94` and its lunge keyframes SHALL animate only `transform` and `opacity`, including a short opacity stutter.
- **R4.4** No CSS rule whose selector contains `jumpscare` and no `@keyframes jumpscare-*` SHALL contain `filter:`, `backdrop-filter:` or `mix-blend-mode:`. `App.tsx` SHALL NOT contain `mixBlendMode`.
- **R4.5** Under `prefers-reduced-motion: reduce`, the image SHALL keep its mask and show a static `scale(1.08)` with no animation.
- **R4.6** The system SHALL NOT change any file under `public/assets/` or `GHOST_IMAGE_SIZE` in this work, since the measured sizes already match (J1). IF the owner later re-exports any ghost PNG with new dimensions, THEN `GHOST_IMAGE_SIZE` SHALL be updated in the same change so `jumpscarePreload.test.ts` stays green.

### R5. Guardrails and regression

- **R5.1** All 62 existing test files and 657 existing tests SHALL pass unchanged after every task. New tests SHALL be added only in new files (`scadaGuide.test.ts`, `gateKeypad.test.ts`) or as new `it` blocks appended to `soundEngine.test.ts`, `synthVoices.test.ts` and `sceneHygiene.test.ts`.
- **R5.2** `npm run typecheck` and `npm run build` SHALL pass.
- **R5.3** The SCADA modal and the factory scene SHALL keep labelling the Line 3 incident as simulated (R1.2; `factoryBuilder.ts` untouched).
- **R5.4** Neither the Factory Override nor the Loading Gate escape SHALL become reachable earlier than today. Both still require the `blackout` phase, which needs the mundane tasks, the visitor dialogue and the stranger exit. The escape additionally requires 4 correct digits and both items. The guided SCADA flow shortens deduction inside the terminal only; `canFlipFactoryOverride` and the front-door lock are unchanged.
- **R5.5** The game SHALL remain fully playable with no API key (offline Séance) and with no microphone permission.

## 3. Out of Scope

- Changing checker rules, ledger content, Séance cache, witness voices or the `/api/narrate` server.
- New ghost artwork or grey-scale re-exports (the measured faces are already grey-scale).
- Persisting SCADA pins across modal sessions (today pins reset on close; the guide restarts from Step 1 unless `solved`).
- `docs/kiro-log.md` evidence rows (added by the implementing tasks, not by this spec).

## 4. Assumptions (non-interactive session; owner did not confirm)

- **A-1.** "661 raw PLC logs" refers to The Belt's entries at `t=660`; the Advanced summary shows the live count (R1.15).
- **A-2.** A correct PIN typed before `hasGateCode` is learned is rejected like a wrong PIN (R2.7). This keeps `canUnlockBackGate` as the single authority and blocks repeat players from skipping Arthur/Ray. R2.12 removes the checklist leak that would otherwise make this feel unfair.
- **A-3.** Opening the keypad outside the blackout is an "inspect" mode with no ending (R2.6), because the escape ending has only ever been available in `blackout`.
- **A-4.** The gate-code note is sent as `Shift Notes` (the player's own memo) rather than as a text from Arthur, who has no phone in the story.
- **A-5.** The noise penalty (64 for 2.0 s) adds about 1.6 `stalkerAlert` per tick, about 32 per wrong entry when nothing else is happening; three wrong entries in quick succession can end the run. This is tunable in `gateKeypad.ts`.
