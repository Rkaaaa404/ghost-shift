<p align="center">
  <img src="docs/media/banner.svg" alt="Ghost Shift. Line 3 stopped at 2:00 AM. Nobody was watching. The only witnesses are the machines, and one of them is lying." width="100%">
</p>

<p align="center">
  <a href="https://ghostshift.rkaaaa.my.id"><img alt="Play it live" src="https://img.shields.io/badge/%E2%96%B6%20PLAY%20IT%20LIVE-ghostshift.rkaaaa.my.id-8fe3a3?style=for-the-badge&labelColor=07090a"></a>
  <a href="https://youtu.be/UDSacwuIbts"><img alt="Watch the demo" src="https://img.shields.io/badge/WATCH%20THE%20DEMO-2%3A36-ff7b72?style=for-the-badge&logo=youtube&logoColor=ff7b72&labelColor=07090a"></a>
</p>

<p align="center">
  <img alt="Tests: 2,288 passing" src="https://img.shields.io/badge/tests-2%2C288%20passing-8fe3a3?style=flat-square&labelColor=141c17">
  <img alt="Property suites: 52" src="https://img.shields.io/badge/fast--check-52%20property%20suites-8fe3a3?style=flat-square&labelColor=141c17">
  <img alt="Built with Kiro" src="https://img.shields.io/badge/built%20with-Kiro-8845f4?style=flat-square&labelColor=141c17">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&labelColor=141c17">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&labelColor=141c17">
  <img alt="three.js" src="https://img.shields.io/badge/three.js-PSX%20scene-b6f2c4?style=flat-square&labelColor=141c17">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-ffbf5e?style=flat-square&labelColor=141c17">
</p>

<p align="center">
  <a href="#what-it-is">What it is</a> ·
  <a href="#how-to-play">How to play</a> ·
  <a href="#how-it-is-built">How it is built</a> ·
  <a href="#built-with-kiro">Built with Kiro</a> ·
  <a href="#run-it">Run it</a> ·
  <a href="#checks">Checks</a>
</p>

<p align="center">
  <img src="docs/media/replay.gif" alt="The replay cursor stepping through the shed from 01:55:40 to 02:01:00. The beacon lights at 01:56:20, the motor glows, and the lights go out at the 02:00:05 overtemp trip." width="900">
</p>

<p align="center"><sub>Kiroween 2026 · Frankenstein category · every incident is simulated</sub></p>

## What it is

You stand in the shed at Line 3. The line has stopped. A simulated PLC ran it through a scripted fault, and the machines kept records. Each one is a witness.

<table>
  <tr>
    <td width="25%" align="center" valign="top"><h3>⏮</h3><b>Replay the night</b><br><sub>Scrub 15 minutes of telemetry forward and back. The 3D shed follows the cursor.</sub></td>
    <td width="25%" align="center" valign="top"><h3>❓</h3><b>Question the machines</b><br><sub>Click a machine. It answers in one tap, and every claim cites evidence IDs.</sub></td>
    <td width="25%" align="center" valign="top"><h3>📌</h3><b>Pin the proof</b><br><sub>Fill three proof slots: normal before, first change, resulting strain.</sub></td>
    <td width="25%" align="center" valign="top"><h3>⚖</h3><b>Accuse</b><br><sub>A deterministic checker rules: supported, contradicted or insufficient.</sub></td>
  </tr>
</table>

The lesson: **the loudest, latest alarm is rarely the cause.** Everyone blames the overtemp trip at 02:00:05. The case is solved by a quieter signal four minutes earlier.

<p align="center">
  <a href="https://youtu.be/UDSacwuIbts"><img src="docs/media/video-thumb.jpg" alt="Demo video thumbnail: Who stopped Line 3? A red stamp reads 02:00:05, not the cause. Click to watch on YouTube." width="640"></a><br>
  <sub>▶ The 2:36 demo on YouTube</sub>
</p>

> [!NOTE]
> Every incident in the game is simulated. Ghost Shift is a training toy, not a control, safety or diagnostic tool.

## How to play

**The shed.** The room is the main screen. A low-poly 3D scene shows Line 3 and replays only what the cursor has reached: the belt slows, the motor glows, the beacon turns when the torque warning latches, and the lights die at the trip. Seven witness markers float over the machines. Each one shows an empty diamond until you question that witness, and a check mark after. Without WebGL, a 2D backdrop of the same shed takes over, with the same seven keyboard-reachable hotspots.

**The witness sheet.** Click a machine to open its sheet: its reading in plain words, a sparkline, three quick questions (timeline, peak, cause), cited testimony and Pin buttons. The raw Modbus wire tap sits under "Under the hood".

**The replay deck** (bottom bar): Rewind, −1 s, Play/Pause, +1 s, a speed toggle (1x, 4x, 16x), the track with alarm ticks up to the cursor, and a big clock. Menu → Keys lists the shortcuts. Any manual move of the cursor pauses playback.

**The notebook** is a two-act detective board. It opens over the room, and beside it at 1280 px and wider.

| Tab | What is there |
|---|---|
| Clues | **Act 2: Show your proof.** Three proof slots, a list of supporting notes and alarms, and the alarm log and shift notes as printouts. |
| Accuse | **Act 1: Pick a suspect.** The causes, with the night shift's claim tagged. File a report and read the verdict and, when it is earned, the coroner's report. |

**The night foreman.** A first-time player gets four live leads, written as shift notes. A lead is skipped once you have already done it, in any order. The foreman is never a visible person and never evidence.

| Lead | What it asks |
|:---:|---|
| 1 | **Check the cover story.** The night shift blames the motor. Test their story first. |
| 2 | **Rewind before the warning.** Find the reading that left normal first. |
| 3 | **Fill the three proof slots.** Click a machine, read it, and pin what matters. |
| 4 | **File the report.** Name the cause your pins support. Wrong is allowed. |

**Menu.** Hint (three tiers: a nudge, a direction, the answer), Glossary, Keys, Replay the guide, About, and the settings: Séance offline, sound, reduce effects, 3D view and stop at alarms.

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

## Screenshots

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/cold-open.png" alt="The alarm cold open: a dark factory and the message that Line 3 stopped at 02:00:05, with an Open the case file button." width="100%"><br>
      <sub><b>Cold open.</b> The alarm sounds and the case file opens.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/guide.png" alt="The night foreman's first lead, Check the cover story, shown under the shed with the Notebook button highlighted." width="100%"><br>
      <sub><b>The night foreman.</b> Lead 1 of 4. A guide note, not evidence.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/contradicted.png" alt="A CONTRADICTED verdict for Motor overheated, listing the belt speed drop, the torque warning bit and the drive current as contradicting evidence." width="100%"><br>
      <sub><b>Act 1.</b> The night shift's story is contradicted, with the evidence that came first.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/witness.png" alt="The Belt's witness sheet at 01:56:10: 1,197 rpm, normal, a sparkline and cited testimony with Pin buttons." width="100%"><br>
      <sub><b>Witness sheet.</b> The Belt answers, and every claim cites evidence IDs.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/clues.png" alt="The proof board with three filled slots: normal belt speed, the first speed drop and the torque warning bit." width="100%"><br>
      <sub><b>Act 2.</b> Three proof slots filled: normal before, first change, resulting strain.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/verdict.png" alt="A SUPPORTED verdict for Conveyor jammed, with the coroner's report steps below it." width="100%"><br>
      <sub><b>Verdict.</b> Supported. The coroner's report walks the causal chain.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/wire-tap.png" alt="Under the hood: the Modbus FC03 response bytes and the decoded registers 40001 to 40005." width="100%"><br>
      <sub><b>Under the hood.</b> Raw Modbus FC03 bytes and the decoded registers.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/backdrop.png" alt="The 2D backdrop of the shed with seven witness markers, used when WebGL is unavailable or the 3D view is off." width="100%"><br>
      <sub><b>2D backdrop.</b> The same case without WebGL.</sub>
    </td>
  </tr>
</table>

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
        ROOM["Room, replay deck, notebook, leads"]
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
| ⚙ **Industrial telemetry** | A PLC simulation publishes its state as Modbus holding registers. A wire tap shows the raw request and response bytes, and a historian samples the signals the way real plants do. |
| ⚖ **A rules engine** | A deterministic causal checker decides each verdict, with the evidence you missed. |
| 👻 **A generative narrator** | Gemini speaks for each witness. Each reply is validated against the evidence ledger before it is shown: every claim needs evidence IDs, nothing later than the cursor, and no verdict the checker hasn't given. |

The live site is a static build plus one small Node endpoint behind Caddy, on an Oracle Cloud Always Free ARM VM. See [`deploy/README.md`](deploy/README.md).

## Rules the game never breaks

- **The checker decides; the model only narrates.** Verdicts come only from the checker.
- **No future knowledge.** At scrub time *t*, nothing in the UI, the 3D scene, the leads, the hints or the testimony reveals evidence later than *t*. Pins, verdicts and reports from later times are hidden, not deleted.
- **Every claim is cited.** Testimony without valid evidence IDs is rejected, never shown.
- **The guide is not evidence.** The night foreman speaks only in shift notes, never reveals evidence later than the cursor and never decides a verdict.
- **Fully playable offline.** With "Séance offline" on, or with no API key, the case is solvable from cached testimony and templates.
- **The 3D scene is never required.** The case can be solved from the 2D backdrop, the notebook and the replay deck with only a keyboard, with reduced motion, or without WebGL. If the scene fails, it turns itself off quietly and the backdrop takes over.
- **The player can be wrong.** A wrong accusation shows the contradicting evidence. The coroner's report appears only after a supported verdict or an explicit Reveal.
- **Accessible.** Keyboard scrubbing and pinning, no state shown by colour alone, and `prefers-reduced-motion` respected. Flashes are capped at three per second, even when you scrub fast.

## Built with Kiro

The whole project was built spec-first in Kiro: the Kiro IDE to write and review specs, and the Kiro CLI for task runs. Everything Kiro used is committed under [`.kiro/`](.kiro/).

<table>
  <tr>
    <td align="center"><h2>9</h2><sub>specs</sub></td>
    <td align="center"><h2>7</h2><sub>steering docs</sub></td>
    <td align="center"><h2>7</h2><sub>agent hooks</sub></td>
    <td align="center"><h2>2</h2><sub>custom agents</sub></td>
    <td align="center"><h2>52</h2><sub>property suites</sub></td>
    <td align="center"><h2>2,288</h2><sub>passing tests</sub></td>
  </tr>
</table>

| Path | What it is |
|---|---|
| [`.kiro/steering/`](.kiro/steering/) | Product rules, tech stack, repo structure, the register map ("if code and this file disagree, this file wins"), grounding rules, the case design and the skills guide. |
| [`.kiro/specs/`](.kiro/specs/) | Nine specs, each with `requirements.md` (EARS), `design.md` with numbered correctness properties, and `tasks.md` whose tasks cite those properties. |
| [`.kiro/hooks/`](.kiro/hooks/) | Seven hooks, six of them automatic: scenario regression, grounding guard (fake provider only), scene safety, a no-future-knowledge review, a secret guard, a Kiro-log reminder, and a manual pre-submit gate. |
| [`.kiro/agents/`](.kiro/agents/) | `ghost-executor` runs exactly one spec task test-first, runs typecheck, lint and tests, and logs it. `ghost-escalation` writes specs and takes over tasks the executor failed twice. |
| [`.kiro/skills/`](.kiro/skills/) | Development-only agent skills: ponytail, diagnosing-bugs, codebase-design, writing-for-agents, technical-writing, unslop and four principle-* skills. See [`.kiro/steering/skills.md`](.kiro/steering/skills.md). |

<details>
<summary><b>The nine specs</b></summary>

| Spec | What it delivered |
|---|---|
| [`incident-sim`](.kiro/specs/incident-sim/) | PLC simulation, historian, Modbus wire tap and evidence ledger |
| [`investigation-engine`](.kiro/specs/investigation-engine/) | Causal checker, narrator, validator and the server endpoint |
| [`investigation-ui`](.kiro/specs/investigation-ui/) | The first 2D investigation layer |
| [`investigation-scene`](.kiro/specs/investigation-scene/) | The PSX 3D scene |
| [`investigation-room`](.kiro/specs/investigation-room/) | The room screen, replay deck, notebook, guide, glossary and hints (28 Must and 5 Should requirements, from playtest feedback) |
| [`room-simplification`](.kiro/specs/room-simplification/) | A smaller room: one witness sheet, one menu, two notebook tabs |
| [`scene-assets`](.kiro/specs/scene-assets/) | The Blender-generated shed model |
| [`gameplay-clarity`](.kiro/specs/gameplay-clarity/) | Witness markers, the two-act detective board, four live leads and the graveyard-shift tone |
| [`deploy`](.kiro/specs/deploy/) | The Oracle Cloud VM, Caddy, systemd and the one-command deploy |

</details>

Every correctness property is a fast-check test. Each branch of each property is drawn from its own weighted generator and counted, and each property was checked to fail when the code is deliberately broken. [`docs/kiro-log.md`](docs/kiro-log.md) records each Kiro session. Bugs that tests or the browser check caught:

- **Playback kept running.** A property test found that "Previous event" with no earlier event, and a forward event jump, left playback running. The reducer now pauses first.
- **A cause line read wrong.** A test on the accusation radios showed the accessibility tree reading "Expect:First this", because a trailing space inside a nested span is dropped. The space moved outside the span.
- **The room scrolled itself.** A browser check at 1280x720 found that visually hidden text added scroll height, so focusing Play scrolled the room. The fix positioned the deck slot.
- **The witness list covered machine parts.** With the notebook open, the list wrapped over the drive cabinet, stator and belt legs. It is now a single row under the canvas, and regression tests read the CSS.

<details>
<summary><b>Kiro session log highlights</b></summary>

| Date | What happened |
|---|---|
| 2026-11-21 | Two review rounds on the steering files fixed a wrong timestamp offset and a coroner's report that would have spoiled the case. |
| 2026-11-21 | The incident-sim design was hand-derived so every event time and band crossing clears the noise. The torque warning lands at scan 380.8 and the thermal trip at 605.5. |
| 2026-11-21 | The investigation-engine spec delivered the checker, the validator, the cache, the fake provider and the server endpoint, with a grounding eval of 20 baited questions. |
| 2026-11-22 | The investigation-ui and investigation-scene specs delivered the 2D layer and the PSX scene. A browser check confirmed the 3D transitions at 379/380, 604/605 and 339/340 against the ledger. |
| 2026-11-22 | Playtest feedback (too many cards, no onboarding) produced the investigation-room spec. |
| 2026-11-28 | gameplay-clarity replaced the seven-step tutorial with four live leads and added witness markers and the proof board. |
| 2026-11-28 | Final gate: typecheck, lint, 2,288 tests in 211 files, 16 scenario tests, build with the bundle check, and the fake-provider grounding eval with 0 citation violations. |

The full log is in [`docs/kiro-log.md`](docs/kiro-log.md).

</details>

<details>
<summary><b>How grounding works</b></summary>

The narrator never sees the case's ground truth. For each question it gets only the evidence visible at the cursor, and a reply has to pass the validator before it is shown:

- every claim cites evidence IDs that exist in the visible ledger;
- every number matches a value in the cited evidence;
- nothing refers to evidence later than the cursor;
- no root cause is named beyond what the checker's verdict already says.

A reply that fails is dropped, and the game falls back to cached testimony and then to templates. The coroner's report comes from the checker. The narrator may add one flavor sentence per step, citing the same evidence IDs.

`npm run eval:grounding -- --provider=fake` runs a suite of baited questions against this pipeline and fails on any violation. It never calls Gemini. See [`.kiro/steering/grounding.md`](.kiro/steering/grounding.md) for the full rules.

</details>

<details>
<summary><b>How to solve Case 1 (spoilers)</b></summary>

1. Open the case file. In the notebook's Accuse tab, accuse "Motor overheated", the night shift's claim. The checker says **contradicted** and lists the belt speed drop, the torque warning and the current rise that came first.
2. Rewind to 01:56:10. Click The Belt and pin the normal belt speed. Press +1 s and pin the drop at 01:56:11. Step to 01:56:20 and pin the torque warning bit from the alarm log on the Clues tab.
3. On the Accuse tab, choose "Conveyor jammed" and file the report. The verdict is **supported**, and the coroner's report walks the causal chain with your pins marked.

</details>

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

> [!TIP]
> No API key is needed. Without one, testimony comes from the cached casebook and templates.

### Live narration (optional)

Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY`. Live calls are off unless `NARRATE_LIVE=on`. They are rate-limited per client, capped per day, and fall back to offline testimony on any failure. The key is read only on the server. The build fails if anything that looks like a key reaches `dist/`.

| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | (empty) | Server-side only |
| `GEMINI_MODEL` | `gemini-3.6-flash` | Narrator model |
| `NARRATE_LIVE` | `off` | `on` allows live calls |
| `NARRATE_DAILY_CAP` | `8` | Live calls per instance per day |
| `NARRATE_CLIENT_MAX` / `NARRATE_CLIENT_WINDOW_S` | `4` / `3600` | Per-client rate limit |
| `NARRATE_ATTEMPT_TIMEOUT_MS` | `4000` | Per-attempt timeout |

`api/narrate.ts` is the request handler (Request in, Response out). `server/` wraps it in a small Node HTTP server for the VM. In local development, `NARRATE_DEV_ROUTE=on npm run dev` serves it from Vite.

## Checks

```bash
npm run typecheck
npm run lint
npm test               # unit and property-based tests (Vitest + fast-check)
npm run test:scenario  # replays the case and checks the ledger, verdicts and keyboard-only solves
npm run build          # also scans dist/ for keys and server-only code
npm run eval:grounding -- --provider=fake   # baited questions against the narrator; never calls Gemini
```

At the last gate, 2,288 tests passed in 211 files, including 52 fast-check property suites. The property tests cover the rules above, for example:

- no future evidence at any cursor, in the whole room screen as well as the scene;
- verdicts don't depend on the order you pin evidence;
- the 3D scene computed from a ledger cut at the cursor equals the scene computed from the full ledger;
- encoding then decoding any Modbus frame returns the original values;
- no more than three flashes in any second of scrubbing;
- playback always pauses on a manual cursor move.

## Layout

```
src/sim/            PLC simulation, historian, Modbus encoding, evidence ledger (pure, deterministic)
src/engine/         causal checker, narrator, response validator, blocked terms
src/data/           Case 1: scenario, bands, notes, cached testimony
src/ui/             React app: state, panels, charts, wire tap, verdict, audio
src/ui/room/        room screen, replay deck, 2D backdrop, top bar, menu, witness sheet
src/ui/notebook/    notebook shell, the proof board and its two pages (Clues, Accuse)
src/ui/onboarding/  night foreman leads, glossary, hints
src/scene/          three.js + react-three-fiber PSX scene and witness markers, loaded lazily
api/                narrate request handler and server-only Gemini provider
server/             Node HTTP server for the VM
deploy/             Caddyfile, systemd unit, env template and the deploy script
art/blender/        headless Blender script that builds the shed model
scripts/            testimony cache builder, grounding eval, bundle scanner
tests/contract/     tests that tie the UI request body to the server's request check
docs/               physics notes, the Kiro session log and the media used here
```

## Credits

The 3D models are generated by `art/blender/build_line3.py` with Blender 5.3 (headless, tools only, not needed to play) and committed as `public/models/line3.glb`. The sound is synthesized with Web Audio. The game uses no third-party art, audio or fonts; text uses system fonts. Libraries: React, Vite, three.js, @react-three/fiber, @google/genai, Vitest and fast-check, under their own licenses.

The demo video was edited in Remotion. Its voiceover and sound effects come from ElevenLabs and its music from Google Lyria.

Development-only agent skills in `.kiro/skills/` come from [ponytail](https://github.com/DietrichGebert/ponytail), [mattpocock/skills](https://github.com/mattpocock/skills) and [pstack](https://github.com/backnotprop/pstack), all MIT, each with its license file. They are not part of the game. See [`.kiro/steering/skills.md`](.kiro/steering/skills.md).

## License

[MIT](LICENSE)
