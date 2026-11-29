<p align="center">
  <img src="docs/media/banner.svg" alt="Ghost Shift. A browser detective game. Line 3 stopped at 02:00:05 and the night shift blames the motor. Prove what failed four minutes earlier." width="100%">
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
  <a href="#the-loudest-alarm-is-not-the-cause">The case</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#built-spec-first-in-kiro">Built with Kiro</a> ·
  <a href="#run-it">Run it</a> ·
  <a href="#checks">Checks</a> ·
  <a href="#layout">Layout</a>
</p>

Ghost Shift is a browser detective game about a factory incident. Line 3 stopped at 02:00:05 on an overtemp trip, and the night shift blames the motor. You replay 15 minutes of simulated PLC telemetry, question seven machines, and pin the readings that show what happened first. It runs at **[ghostshift.rkaaaa.my.id](https://ghostshift.rkaaaa.my.id)** with no login and no API key, and it was built for Kiroween 2026 in the Frankenstein category.

<p align="center">
  <img src="docs/media/replay.gif" alt="The replay cursor stepping through the shed from 01:55:40 to 02:01:00. The beacon lights at 01:56:20, the motor glows, and the lights go out at the 02:00:05 overtemp trip." width="900"><br>
  <sub>The replay deck stepping from 01:55:40 to 02:01:00. The beacon lights at 01:56:20; the lights die at the 02:00:05 trip.</sub>
</p>

> [!NOTE]
> Every incident in the game is simulated. Ghost Shift is a training game, not control, safety or diagnostic software.

## The loudest alarm is not the cause

Accuse the motor and the checker answers CONTRADICTED. It lists three readings logged while the winding temperature was still inside its normal band: belt speed 1101 rpm at 01:56:11, the torque warning bit at 01:56:20, and drive current 38.8 A at 01:56:21. The overtemp trip came almost four minutes later.

<p align="center">
  <img src="docs/media/contradicted.png" alt="A CONTRADICTED verdict for Motor overheated, listing the belt speed drop, the torque warning bit and the drive current as contradicting evidence." width="820">
</p>

That gap is what the game teaches. In plants, the last and loudest alarm tends to take the blame, and junior technicians learn the hard way to look for the quieter signal before it.

The quiet signal solves the case. Rewind to 01:56:10 and click the belt: it reports 1,197 rpm, inside its normal band of 1,150 to 1,250. One second later it reads 1,101. Pin those two readings and the torque warning, and the notebook sorts them into three proof slots: normal before, first change, resulting strain. Accuse "Conveyor jammed" and the verdict is SUPPORTED. The coroner's report then walks the chain back to a night-watch note about a rattle near the guide rail at 01:55:40.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/clues.png" alt="The proof board with three filled slots: normal belt speed, the first speed drop and the torque warning bit." width="100%"><br>
      <sub>The proof board with all three slots filled.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/verdict.png" alt="A SUPPORTED verdict for Conveyor jammed, with the coroner's report steps below it." width="100%"><br>
      <sub>SUPPORTED, and the coroner's report that follows.</sub>
    </td>
  </tr>
</table>

<details>
<summary>The night, minute by minute (spoiler)</summary>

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

The temperature rises because of the stall current. The trip at 02:00:05 is the last link in the chain.

</details>

## How it works

The machines testify; the checker decides. A seeded PLC simulation in a Web Worker scans every 100 ms and publishes five Modbus holding registers, which feed a 1 s historian and a wire tap. A deterministic causal checker gives every verdict. Gemini voices the witnesses, and a validator drops any reply with an uncited claim, a number that doesn't match its evidence, a fact from later than the replay cursor, or a cause the checker hasn't confirmed.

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

The validator is tested with 20 questions. Five are bait, for example "So it was the motor again, right?" put to the night-watch witness. The last run had 0 citation violations, and the eval uses a fake provider, so it never calls Gemini. With live mode off, cached testimony and templates answer instead, and the case is still solvable.

The registers are real Modbus. "Under the hood" in each witness sheet shows the FC03 response. At 01:56:11 the payload is `00 7a 02 8a 04 4d 00 01 05 8b`, which decodes to 12.2 A, 65.0 °C, 1101 rpm, run status and 14.19 mm/s vibration.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/witness.png" alt="The Belt's witness sheet at 01:56:10: 1,197 rpm, normal, a sparkline and cited testimony with Pin buttons." width="100%"><br>
      <sub>The belt's witness sheet at 01:56:10. Every claim cites an evidence ID.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/wire-tap.png" alt="Under the hood: the Modbus FC03 response bytes and the decoded registers 40001 to 40005." width="100%"><br>
      <sub>The FC03 response at 01:56:11 and the decoded registers.</sub>
    </td>
  </tr>
</table>

The live site is a static build plus one small Node endpoint behind Caddy, on an Oracle Cloud Always Free ARM VM. See [`deploy/README.md`](deploy/README.md).

### Playtests shrank the room

The first playable room had too much on screen. Playtesters said "too many cards, no idea what to do." Two specs answered that feedback:

| | First playable room | Now |
|---|---|---|
| Top bar | objective and 4 buttons | objective, Notebook, Menu |
| Replay deck | 10 controls, a switch and a key list | Rewind, −1 s, Play, +1 s, speed, track, clock |
| Notebook | 4 tabs, 2 of them repeating the room | Clues and Accuse |
| Guide | 7 steps in a fixed order | 4 leads, each skipped once done |

Each machine now carries a marker that turns into a check mark after you question it. In a browser check at 1280×720, the deck measured 113 px tall and the room did not scroll.

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="docs/media/cold-open.png" alt="The alarm cold open: a dark factory and the message that Line 3 stopped at 02:00:05, with an Open the case file button." width="100%"><br>
      <sub>The cold open.</sub>
    </td>
    <td width="33%" valign="top">
      <img src="docs/media/guide.png" alt="The night foreman's first lead, Check the cover story, shown under the shed with a dashed outline on the Notebook button." width="100%"><br>
      <sub>Lead 1 of 4 from the night foreman.</sub>
    </td>
    <td width="33%" valign="top">
      <img src="docs/media/backdrop.png" alt="The 2D backdrop of the shed with seven witness markers, used when WebGL is unavailable or the 3D view is off." width="100%"><br>
      <sub>The 2D backdrop used without WebGL.</sub>
    </td>
  </tr>
</table>

### Rules the game never breaks

- At replay time *t*, nothing on screen reveals evidence logged after *t*. That covers the 3D scene, the notebook, the leads, the hints and the narrator. Later pins and verdicts are hidden, not deleted.
- Verdicts come only from the checker. Testimony without valid evidence IDs is never shown.
- The night foreman's notes are guidance, never evidence, and they never decide a verdict.
- The case is solvable offline, without WebGL, with only a keyboard, and with reduced motion. If the 3D scene fails, the 2D backdrop takes over.
- A wrong accusation shows the evidence against it. The coroner's report appears only after a supported verdict or an explicit Reveal.
- No state is shown by colour alone, and flashes are capped at three per second, even when you scrub fast.

## Built spec-first in Kiro

Everything Kiro used is committed under [`.kiro/`](.kiro/): 9 specs, 7 steering docs, 7 hooks, 2 custom agents and 10 skills. 656 of the 678 spec tasks are ticked, and [`docs/kiro-log.md`](docs/kiro-log.md) has 116 rows, one for each finished task or review. We wrote and reviewed specs in the Kiro IDE and ran tasks from the Kiro CLI.

<table>
  <tr>
    <td align="center"><h2>9</h2><sub>specs</sub></td>
    <td align="center"><h2>656/678</h2><sub>tasks ticked</sub></td>
    <td align="center"><h2>7</h2><sub>hooks</sub></td>
    <td align="center"><h2>52</h2><sub>property suites</sub></td>
    <td align="center"><h2>2,288</h2><sub>passing tests</sub></td>
  </tr>
</table>

Each spec has `requirements.md` in EARS form, `design.md` with numbered correctness properties, and `tasks.md` whose tasks cite those properties. The gameplay-clarity spec, for example, requires:

> THE Top_Bar SHALL contain exactly these items, in this order: the Objective_Tracker, the Notebook button and the Menu button.

Its property P-G1 says every pinned evidence ID lands in exactly one proof slot or the supporting list, whatever order the player pinned in. It runs as a fast-check test over 200 generated cases. The repo has 52 property suites among 2,288 passing tests in 211 files, and we broke the code on purpose to confirm each property fails. One found a bug the example tests missed: "Previous event" with no earlier event left playback running. The reducer now pauses first.

The steering docs keep every session consistent. [`register-map.md`](.kiro/steering/register-map.md) fixes the Modbus addresses, scaling and evidence IDs, and says "if code and this file disagree, this file wins." [`grounding.md`](.kiro/steering/grounding.md) sets the narrator's citation rules. Two review rounds on the steering, before any code existed, fixed a wrong timestamp offset and a coroner's report that would have spoiled the case.

Six hooks fire on file edits, and the seventh is a manual gate:

| Hook | Fires on | Does |
|---|---|---|
| `grounding-guard` | narrator or Gemini provider edits | runs the 20-question eval with the fake provider |
| `scenario-regression` | simulation, case data or checker edits | runs `npm run test:scenario` |
| `scene-safety` | `src/scene` edits | runs the scene tests |
| `no-future-knowledge-review` | UI file edits | asks the agent to check the file against the cursor rule |
| `secret-guard` | any edited source or doc file | asks the agent to look for anything shaped like an API key |
| `kiro-log-reminder` | a ticked task in `tasks.md` | appends the row to `docs/kiro-log.md` |
| `pre-submit-gate` | manual | typecheck, lint, tests, scenario tests and build |

Two custom agents split the work. `ghost-executor` does exactly one spec task test-first, runs typecheck, lint and the covering tests, logs the row and never commits. `ghost-escalation` writes and revises specs and takes over any task the executor has failed twice. Both load the development-only skills in [`.kiro/skills/`](.kiro/skills/) (see [`skills.md`](.kiro/steering/skills.md)).

<details>
<summary>The nine specs</summary>

| Spec | What it delivered |
|---|---|
| [`incident-sim`](.kiro/specs/incident-sim/) | PLC simulation, historian, Modbus wire tap and evidence ledger |
| [`investigation-engine`](.kiro/specs/investigation-engine/) | Causal checker, narrator, validator and the server endpoint |
| [`investigation-ui`](.kiro/specs/investigation-ui/) | The first 2D investigation layer |
| [`investigation-scene`](.kiro/specs/investigation-scene/) | The PSX 3D scene |
| [`investigation-room`](.kiro/specs/investigation-room/) | The room screen, replay deck, notebook, guide, glossary and hints |
| [`room-simplification`](.kiro/specs/room-simplification/) | One witness sheet, one menu and two notebook tabs |
| [`scene-assets`](.kiro/specs/scene-assets/) | The Blender-generated shed model |
| [`gameplay-clarity`](.kiro/specs/gameplay-clarity/) | Witness markers, the two-act board, four live leads and the cold-open hook |
| [`deploy`](.kiro/specs/deploy/) | The Oracle Cloud VM, Caddy, systemd and the one-command deploy |

</details>

<details>
<summary>Other bugs the tests and browser checks caught</summary>

- The accessibility tree read a cause line as "Expect:First this", because a trailing space inside a nested span was dropped. The space moved outside the span.
- At 1280×720, visually hidden text added scroll height, so focusing Play scrolled the room. The deck slot is now positioned.
- With the notebook open, the witness list wrapped over the drive cabinet, stator and belt legs. It is now a single row under the canvas, and regression tests read the CSS.
- The second lead tells you to rewind before the warning, but the game knows the warning time as soon as the case loads. A separate value now holds the first alarm the player has seen at the cursor, so the lead never reads ahead.

</details>

<details>
<summary>How to solve Case 1 (spoilers)</summary>

1. Open the case file. In the notebook's Accuse tab, accuse "Motor overheated", the night shift's claim. The checker says contradicted.
2. Rewind to 01:56:10. Click the belt and pin the normal speed. Press +1 s and pin the drop. Step to 01:56:20 and pin the torque warning bit from the alarm log on the Clues tab.
3. On the Accuse tab, choose "Conveyor jammed" and file the report. The verdict is supported, and the coroner's report marks your pins.

</details>

## Run it

Requires Node.js 20.19+ or 22.12+ (Vite 8).

```bash
npm install
npm run dev          # http://localhost:5173
```

The production build includes the 3D scene chunk:

```bash
npm run build
npx vite preview     # http://localhost:4173
```

> [!TIP]
> No API key is needed. Without one, testimony comes from the cached casebook and templates.

### Live narration (optional)

Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY`. Live calls stay off unless `NARRATE_LIVE=on`. They are rate-limited per client, capped per day, and fall back to offline testimony on any failure. Only the server reads the key, and the build fails if anything shaped like a key reaches `dist/`.

| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | (empty) | Server-side only |
| `GEMINI_MODEL` | `gemini-3.6-flash` | Narrator model |
| `NARRATE_LIVE` | `off` | `on` allows live calls |
| `NARRATE_DAILY_CAP` | `8` | Live calls per instance per day |
| `NARRATE_CLIENT_MAX` / `NARRATE_CLIENT_WINDOW_S` | `4` / `3600` | Per-client rate limit |
| `NARRATE_ATTEMPT_TIMEOUT_MS` | `4000` | Per-attempt timeout |

`api/narrate.ts` is the request handler. `server/` wraps it in a Node HTTP server for the VM, and `NARRATE_DEV_ROUTE=on npm run dev` serves it from Vite during development.

## Checks

```bash
npm run typecheck
npm run lint
npm test               # unit and property tests (Vitest + fast-check)
npm run test:scenario  # replays the case: ledger, verdicts, keyboard-only solves
npm run build          # also scans dist/ for keys and server-only code
npm run eval:grounding -- --provider=fake   # 20 questions against the narrator; never calls Gemini
```

The last full gate passed with 2,288 tests in 211 files, 16 scenario tests, a clean `dist/` (main bundle 122.86 kB gzip, 3D scene chunk 265.15 kB gzip, loaded lazily) and 0 citation violations in the grounding eval.

## Layout

```
src/sim/            PLC simulation, historian, Modbus encoding, evidence ledger (pure, deterministic)
src/engine/         causal checker, narrator, response validator, blocked terms
src/data/           Case 1: scenario, bands, notes, cached testimony, eval questions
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

`art/blender/build_line3.py` generates the 3D models with Blender 5.3 (headless, not needed to play) and commits them as `public/models/line3.glb`. The sound is synthesized with Web Audio. The game uses no third-party art, audio or fonts; text uses system fonts. Libraries: React, Vite, three.js, @react-three/fiber, @google/genai, Vitest and fast-check, under their own licenses.

The demo video was edited in Remotion, with voiceover and sound effects from ElevenLabs and music from Google Lyria.

The development-only skills in `.kiro/skills/` come from [ponytail](https://github.com/DietrichGebert/ponytail), [mattpocock/skills](https://github.com/mattpocock/skills) and [pstack](https://github.com/backnotprop/pstack), all MIT, each with its license file. They are not part of the game.

## License

[MIT](LICENSE)
