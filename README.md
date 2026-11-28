<p align="center">
  <img src="docs/media/banner.svg" alt="Ghost Shift. Line 3 stopped at 2:00 AM. Nobody was watching. The only witnesses are the machines, and one of them is lying." width="100%">
</p>

<p align="center">
  <b>Play it:</b> <a href="https://ghostshift.rkaaaa.my.id">https://ghostshift.rkaaaa.my.id</a>
</p>

<p align="center">
  <img src="docs/media/replay.gif" alt="The replay cursor stepping through the shed from 01:55:40 to 02:01:00. The beacon lights at 01:56:20, and the lights go out at the 02:00:05 overtemp trip." width="900">
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-2ea043?style=flat-square">
  <img alt="Tests: 1993 passing" src="https://img.shields.io/badge/tests-1993%20passing-2ea043?style=flat-square">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb?style=flat-square">
  <img alt="three.js" src="https://img.shields.io/badge/three.js-PSX%20scene-000000?style=flat-square">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646cff?style=flat-square">
  <img alt="Built with Kiro" src="https://img.shields.io/badge/Built%20with-Kiro-8845f4?style=flat-square">
</p>

<p align="center"><sub>Kiroween 2026 &middot; Frankenstein category &middot; every incident is simulated</sub></p>

## What it is

You stand in the shed at Line 3. The line has stopped. A simulated PLC ran it through a scripted fault, and the machines kept records. Each one is a witness.

1. **Watch the replay.** The replay deck plays the night forward and backward.
2. **Ask the machines.** Click a machine in the room and it answers, citing evidence IDs.
3. **Pin clues.** Pin the readings that matter to your notebook.
4. **Accuse.** File a report that names a cause. A deterministic checker rules on it: supported, contradicted or insufficient.

The lesson: **the loudest, latest alarm is rarely the cause.** Everyone blames the overtemp trip at 02:00:05. The case is solved by a quieter signal four minutes earlier.

*Every incident in the game is simulated. Ghost Shift is a training toy, not a control, safety or diagnostic tool.*

## How to play

**The shed.** The room is the main screen. A low-poly 3D scene shows Line 3 and replays only what the cursor has reached: the belt slows, the motor glows, the beacon turns when the torque warning latches, and the lights die at the trip. Click or key-select a machine part to question that witness. Without WebGL, a 2D backdrop of the same shed takes over, with the same seven keyboard-reachable hotspots.

**The witness sheet.** Clicking a machine, or picking it from the keyboard, opens one sheet for that witness: its readings in plain words with a sparkline, its testimony with evidence IDs, and a Pin button. The raw Modbus wire tap sits under "Under the hood" inside the sheet.

**The replay deck** (bottom bar): Play or pause, a speed toggle (1x, 4x, 16x; at 16x the whole night plays in under a minute), a track with alarm ticks up to the cursor, and a big clock. Step, previous event and "Stop at alarms" are keyboard shortcuts, listed in Menu → Keys. Any manual move of the cursor pauses playback.

**The menu.** The top bar holds the objective, the Notebook button and one Menu button. Hint, Glossary, Keys, Replay the guide and the settings (offline séance, sound, reduce effects, 3D view, stop at alarms) live in the menu.

**The notebook** (opens over the room, and beside it at 1280 px and wider):

| Tab | What is there |
|---|---|
| Clues | Your pinned evidence, plus the alarm log and shift notes as printouts. |
| Accuse | The incident report, the verdict and, when it is allowed, the coroner's report. |

**The night foreman.** A first-time player gets a guided case in seven steps, written as shift notes. The foreman is never a visible person and never evidence. Each step waits for the real action, and you can skip the guide or replay it from the menu.

1. What happened
2. Play the replay
3. Open the notebook
4. The loudest alarm is not always the cause
5. Ask a machine
6. Pin a clue
7. Accuse

**Glossary and hints.** The Glossary button explains terms in plain language (rpm, torque warning, status bits, Modbus register, wire tap and more). The Hint button has three tiers: a nudge, a direction, and the answer. The answer tier asks for confirmation first, and the verdict shows which hints you used.

## The night, minute by minute

<sub>Spoiler: this shows the true order of events.</sub>

```mermaid
gantt
    title Line 3 from 01:55:40 to 02:00:05 (simulated clock)
    dateFormat  HH:mm:ss
    axisFormat  %H:%M:%S
    section Quiet first signal
    Night Watch hears a rattle (EV-NOTE-2)      :milestone, m1, 01:55:40, 0s
    Last normal belt speed (EV-SPD-015610)      :milestone, m2, 01:56:10, 0s
    Belt falls from 1200 to 420 rpm             :active, a1, 01:56:11, 8s
    Torque warning latches (EV-ALM-1)           :milestone, m3, 01:56:20, 0s
    Current rises and stays high                :active, a2, 01:56:21, 02:00:05
    Belt stalled at 0 rpm                       :active, a3, 01:58:00, 02:00:05
    section Slow heat
    Winding temperature climbs                  :a4, 01:56:43, 02:00:05
    section Loud alarm
    Overtemp trip and E-stop (EV-ALM-2) :crit, milestone, m4, 02:00:05, 0s
```

The belt speed drop (01:56:11) and the torque warning (01:56:20) come first. The temperature rises because of the stall current, and the trip at 02:00:05 is the last link in the chain.

## How it is built

The checker decides. The narrator only gives the witnesses a voice, and its text is rejected unless every claim cites valid evidence.

```mermaid
flowchart LR
    subgraph SIM["Simulation (Web Worker, seeded, deterministic)"]
        PLC["PLC simulation<br/>100 ms scan"] --> REG["Modbus holding registers<br/>40001 to 40005"]
        REG --> HIST["Historian<br/>1 s poll"]
        REG --> TAP["Modbus wire tap<br/>FC03 frames"]
    end
    HIST --> LEDGER[("Evidence ledger")]
    LEDGER --> CHK{"Causal checker<br/>decides the verdict"}
    LEDGER --> NARR["Narrator<br/>cache, templates, Gemini"]
    NARR --> VAL{"Validator<br/>citations, no future, no verdict"}
    CHK --> VAL
    subgraph UI["Room UI (cursor-bound)"]
        ROOM["Room, replay deck, notebook, guide"]
        SCENE["3D PSX scene<br/>lazy chunk"]
    end
    TAP --> ROOM
    LEDGER --> ROOM
    CHK -->|verdict| ROOM
    VAL -->|"cited testimony"| ROOM
    ROOM -->|"cursor view model"| SCENE
```

Three parts that don't usually meet:

| Part | What it does |
|---|---|
| **Industrial telemetry** | A PLC simulation publishes its state as Modbus holding registers. A wire tap shows the raw request and response bytes, and a historian samples the signals the way real plants do. |
| **A rules engine** | A deterministic causal checker decides each verdict, with the evidence you missed. |
| **A generative narrator** | Gemini speaks for each witness. Each reply is validated against the evidence ledger before it is shown: every claim needs evidence IDs, nothing later than the cursor, and no verdict the checker hasn't given. |

## Screenshots

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/cold-open.png" alt="The alarm cold open: a dark factory, the klaxon and the message that Line 3 stopped at 02:00:05." width="100%"><br>
      <sub><b>Cold open.</b> The alarm sounds and the case file opens.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/room.png" alt="The shed at 01:56:26 with the beacon lit and the replay deck at the bottom." width="100%"><br>
      <sub><b>The shed.</b> Line 3 at 01:56:26, with the beacon lit and the replay deck below.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/guide.png" alt="The night foreman's first guided step, shown over the shed with the replay deck below." width="100%"><br>
      <sub><b>The night foreman.</b> A guide note, not evidence. It waits for your action.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/witness.png" alt="The Belt's Witness_Sheet at 01:56:10, with its speed reading, a sparkline, cited testimony and Pin buttons." width="100%"><br>
      <sub><b>Witness sheet.</b> Click a machine in the room. The Belt answers in a sheet, and every claim cites evidence IDs.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/clues.png" alt="Three pinned clues on the Clues page: two belt speed readings and the torque warning bit." width="100%"><br>
      <sub><b>Clues.</b> Pinned evidence, with the alarm log as printouts.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/verdict.png" alt="A SUPPORTED verdict on the Accuse page, with the start of the coroner's report below it." width="100%"><br>
      <sub><b>Verdict.</b> SUPPORTED after the pinned clues back the conveyor jam.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/backdrop.png" alt="The 2D backdrop of the shed, used when WebGL is unavailable." width="100%"><br>
      <sub><b>2D backdrop.</b> The same case without WebGL.</sub>
    </td>
    <td width="50%"></td>
  </tr>
</table>

## Rules the game never breaks

- **The checker decides; the model only narrates.** Verdicts come only from the checker.
- **No future knowledge.** At scrub time *t*, nothing in the UI, the 3D scene, the guide, the hints or the testimony reveals evidence later than *t*. Pins, verdicts and reports from later times are hidden, not deleted.
- **Every claim is cited.** Testimony without valid evidence IDs is rejected, never shown.
- **The guide is not evidence.** The night foreman speaks only in shift notes, never reveals evidence later than the cursor and never decides a verdict.
- **Fully playable offline.** With "Séance offline" on, or with no API key, the case is solvable from cached testimony and templates.
- **The 3D scene is never required.** The case can be solved from the 2D backdrop, the notebook and the replay deck with only a keyboard, with reduced motion, or without WebGL. If the scene fails, it turns itself off quietly and the backdrop takes over.
- **The player can be wrong.** A wrong accusation shows the contradicting evidence. The coroner's report appears only after a supported verdict or an explicit Reveal.
- **Accessible.** Keyboard scrubbing and pinning, no state shown by colour alone, and `prefers-reduced-motion` respected. Flashes are capped at three per second, even when you scrub fast.

## Run it

Requires Node.js 20.19+ or 22.12+ (Vite 8).

```bash
npm install
npm run dev          # http://localhost:5173
```

To see the production build, which includes the 3D scene chunk:

```bash
npm run build
npx vite preview     # http://localhost:4173
```

No API key is needed. Without one, testimony comes from the cached casebook and templates, and the header says "Séance unreachable: offline testimony".

### Live narration (optional)

Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY`. Live calls are off unless `NARRATE_LIVE=on`. They are rate-limited per client, capped per day, and fall back to offline testimony on any failure. The key is read only on the server, in `api/`. The build fails if anything that looks like a key reaches `dist/`.

| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | (empty) | Server-side only |
| `GEMINI_MODEL` | `gemini-3.6-flash` | Narrator model |
| `NARRATE_LIVE` | `off` | `on` allows live calls |
| `NARRATE_DAILY_CAP` | `8` | Live calls per instance per day |
| `NARRATE_CLIENT_MAX` / `NARRATE_CLIENT_WINDOW_S` | `4` / `3600` | Per-client rate limit |
| `NARRATE_ATTEMPT_TIMEOUT_MS` | `4000` | Per-attempt timeout |

`api/narrate.ts` is a serverless function adapter (Request in, Response out) for hosts such as Vercel. In local development, `NARRATE_DEV_ROUTE=on npm run dev` serves it from Vite.

## Checks

```bash
npm run typecheck
npm run lint
npm test               # unit and property-based tests (Vitest + fast-check)
npm run test:scenario  # replays the case and checks the ledger, verdicts and keyboard-only solves
npm run build          # also scans dist/ for keys and server-only code
npm run eval:grounding -- --provider=fake   # baited questions against the narrator; never calls Gemini
```

There are about 2,000 tests (1993 passing at the last run, in 186 files). The property tests cover the rules above, for example:

- no future evidence at any cursor, in the whole room screen as well as the scene;
- verdicts don't depend on the order you pin evidence;
- the 3D scene computed from a ledger cut at the cursor equals the scene computed from the full ledger;
- encoding then decoding any Modbus frame returns the original values;
- no more than three flashes in any second of scrubbing;
- playback always pauses on a manual cursor move.

## Built with Kiro

The whole project was built spec-first in Kiro. Everything Kiro used is committed under [`.kiro/`](.kiro/).

| Path | What it is |
|---|---|
| [`.kiro/steering/`](.kiro/steering/) | Product rules, tech stack, repo structure, register map, grounding rules, the case design and the skills guide. Loaded into Kiro sessions. |
| [`.kiro/specs/incident-sim/`](.kiro/specs/incident-sim/) | PLC simulation, historian, Modbus wire tap and evidence ledger |
| [`.kiro/specs/investigation-engine/`](.kiro/specs/investigation-engine/) | Causal checker, narrator, validator and the server endpoint |
| [`.kiro/specs/investigation-ui/`](.kiro/specs/investigation-ui/) | The 2D investigation layer |
| [`.kiro/specs/investigation-scene/`](.kiro/specs/investigation-scene/) | The PSX 3D scene |
| [`.kiro/specs/investigation-room/`](.kiro/specs/investigation-room/) | The room screen, replay deck, notebook, guided first case, glossary and hints |
| [`.kiro/hooks/`](.kiro/hooks/) | Seven agent hooks: scenario regression, grounding guard (fake provider only), scene tests, a no-future-knowledge review, a secret guard, a Kiro-log reminder and a manual pre-submit gate |
| [`.kiro/skills/`](.kiro/skills/) | Agent skills: ponytail, diagnosing-bugs, codebase-design, writing-for-agents, technical-writing, unslop and four principle-* skills. See [`.kiro/steering/skills.md`](.kiro/steering/skills.md). |

Each spec has `requirements.md` (EARS requirements), `design.md` (with numbered correctness properties) and `tasks.md`. Every property is implemented as a fast-check test. [`docs/kiro-log.md`](docs/kiro-log.md) records each Kiro session. Bugs that tests or the browser check caught:

- **Playback kept running.** A property test found that "Previous event" with no earlier event, and a forward event jump, left playback running. The reducer now pauses first.
- **A cause line read wrong.** A test on the accusation radios showed the accessibility tree reading "Expect:First this", because a trailing space inside a nested span is dropped. The space moved outside the span.
- **The room scrolled itself.** A browser check at 1280x720 found that visually hidden text, positioned against the room, added scroll height, so focusing Play scrolled the room. The fix removed the height cap on the deck slot and positioned the slot.
- **The witness list covered machine parts.** With the notebook open, the list wrapped to four rows and lay over the drive cabinet, stator and belt legs. It is now a single row under the canvas, and regression tests read the CSS.

<details>
<summary>Kiro session log highlights</summary>

| Date | What happened |
|---|---|
| 2026-11-21 | Two review rounds on the steering files fixed a wrong timestamp offset and a coroner's report that would have spoiled the case. |
| 2026-11-21 | The incident-sim design was hand-derived so every event time and band crossing clears the noise. The torque warning lands at scan 380.8 and the thermal trip at 605.5. |
| 2026-11-21 | The investigation-engine spec delivered the checker, the validator, the cache, the fake provider and the server endpoint, with a grounding eval of 20 baited questions. |
| 2026-11-22 | The investigation-ui and investigation-scene specs delivered the 2D layer and the PSX scene. A browser check confirmed the 3D transitions at 379/380, 604/605 and 339/340 against the ledger. |
| 2026-11-22 | Playtest feedback (too many cards, no onboarding) produced the investigation-room spec: 28 Must requirements and 5 Should requirements. |
| 2026-11-23 | The final gate for the room: typecheck, lint, 1993 tests, `test:scenario`, build with the bundle check, and `eval:grounding` with the fake provider. |

The full log is in [`docs/kiro-log.md`](docs/kiro-log.md).

</details>

<details>
<summary>How grounding works</summary>

The narrator never sees the case's ground truth. For each question it gets only the evidence visible at the cursor, and a reply has to pass the validator before it is shown:

- every claim cites evidence IDs that exist in the visible ledger;
- every number matches a value in the cited evidence;
- nothing refers to evidence later than the cursor;
- no root cause is named beyond what the checker's verdict already says.

A reply that fails is dropped, and the game falls back to cached testimony and then to templates. The coroner's report comes from the checker. The narrator may add one flavor sentence per step, citing the same evidence IDs.

`npm run eval:grounding -- --provider=fake` runs a suite of baited questions against this pipeline and fails on any violation. It never calls Gemini. See [`.kiro/steering/grounding.md`](.kiro/steering/grounding.md) for the full rules.

</details>

<details>
<summary>How to solve Case 1 (spoilers)</summary>

1. Dismiss the cold open and follow the foreman, or skip the guide. Open the notebook's Accuse tab and accuse "Motor overheated". The checker says **contradicted** and lists the belt speed drop, the torque warning and the current rise that came first.
2. On the replay deck, go to 01:56:10 and pin the normal belt speed from The Belt's witness sheet. Step forward to 01:56:11 and pin the drop. At 01:56:20, pin the torque warning from the alarm log on the Clues page.
3. On the Accuse tab, choose "Conveyor jammed", attach your pins and file the report. The verdict is **supported**, and the coroner's report walks the causal chain with your pins marked.

</details>

## Layout

```
src/sim/            PLC simulation, historian, Modbus encoding, evidence ledger (pure, deterministic)
src/engine/         causal checker, narrator, response validator, blocked terms
src/data/           Case 1: scenario, bands, notes, cached testimony
src/ui/             React app: state, panels, charts, wire tap, evidence board, verdict, audio
src/ui/room/        room screen, replay deck, 2D backdrop, top bar, menu
src/ui/notebook/    notebook shell and its two pages (Clues, Accuse)
src/ui/onboarding/  night foreman guide, glossary, hints
src/scene/          three.js + react-three-fiber PSX scene, loaded lazily
api/                serverless narrate endpoint and server-only Gemini provider
scripts/            testimony cache builder, grounding eval, bundle scanner
tests/contract/     tests that tie the UI request body to the server's request check
docs/               physics notes, the Kiro session log and the media used here
```

## Credits

The 3D models are generated by `art/blender/build_line3.py` with Blender 5.3 (headless, tools only, not needed to play) and committed as `public/models/line3.glb`. The sound is synthesized with Web Audio. The project uses no third-party art, audio or fonts; text uses system fonts. Libraries: React, Vite, three.js, @react-three/fiber, @google/genai, Vitest and fast-check, under their own licenses.

Development-only agent skills in `.kiro/skills/` come from [ponytail](https://github.com/DietrichGebert/ponytail), [mattpocock/skills](https://github.com/mattpocock/skills) and [pstack](https://github.com/backnotprop/pstack), all MIT, each with its license file. They are not part of the game. See [`.kiro/steering/skills.md`](.kiro/steering/skills.md).

## License

[MIT](LICENSE)
