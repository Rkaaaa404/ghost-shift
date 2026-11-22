# Ghost Shift

> Line 3 stopped at 2:00 AM. Nobody was watching. The only witnesses are the machines, and one of them is lying.

Ghost Shift is a browser incident-investigation game, built for **Kiroween 2026 (Frankenstein category)**. A simulated PLC runs a conveyor through a scripted fault. You replay the night on a timeline, question the machines as witnesses, pin evidence, and accuse a root cause. A deterministic checker rules on your accusation. A language model gives each witness a voice, and every claim it makes must cite evidence.

It teaches one thing: **the loudest, latest alarm is rarely the cause.** The overtemp trip at 02:00:05 is what everyone blames. The case is solved by the quieter signal four minutes earlier.

*Every incident in the game is simulated. Ghost Shift is a training toy, not a control, safety or diagnostic tool.*

## The Frankenstein stitch

Three parts that don't usually meet:

| Part | What it does |
|---|---|
| **Industrial telemetry** | A PLC simulation publishes its state as Modbus holding registers. A wire tap shows the raw request and response bytes, and a historian samples the signals the way real plants do. |
| **A rules engine** | A deterministic causal checker decides each verdict: *supported*, *contradicted* or *insufficient*, with the evidence you missed. |
| **A generative narrator** | Gemini speaks for each witness. Each reply is validated against the evidence ledger before it is shown: every claim needs evidence IDs, nothing later than the cursor, and no verdict the checker hasn't given. |

The scene on top is a **low-poly PSX-style 3D booth**. It is rendered at about 320×240, upscaled with hard pixels, vertex snapping and ordered dithering. It replays the same evidence: the belt slows, the motor glows, the beacon turns when the torque warning latches, and the lights die at the trip.

## Rules the game never breaks

- **The checker decides; the model only narrates.** Verdicts come only from the checker.
- **No future knowledge.** At scrub time *t*, nothing in the UI, the 3D scene or the testimony reveals evidence later than *t*. Pins, verdicts and reports from later times are hidden, not deleted.
- **Every claim is cited.** Testimony without valid evidence IDs is rejected, never shown.
- **Fully playable offline.** With "Séance offline" on, or with no API key, the case is solvable from cached testimony and templates.
- **The 3D scene is never required.** The case can be solved from the 2D panels with only a keyboard, with reduced motion, or without WebGL. If the scene fails, it turns itself off quietly and focus returns to the 2D witness list.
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

## How to solve Case 1 (spoilers)

<details>
<summary>Show the solution</summary>

1. Open the case file. Accuse "Motor overheated". The checker says **contradicted** and lists the belt speed drop, the torque warning and the current rise that came first.
2. Scrub to 01:56:10 and pin the normal belt speed. Step to 01:56:11 and pin the drop. At 01:56:20, pin the torque warning from the alarm log.
3. Accuse "Conveyor jammed". The verdict is **supported**, and the coroner's report walks the causal chain with your pins marked.

</details>

## Checks

```bash
npm run typecheck
npm run lint
npm test               # unit and property-based tests (Vitest + fast-check)
npm run test:scenario  # replays the case and checks the ledger, verdicts and a keyboard-only solve
npm run build          # also scans dist/ for keys and server-only code
npm run eval:grounding -- --provider=fake   # baited questions against the narrator; never calls Gemini
```

There are about 1,400 tests. The property tests cover the rules above, for example:
- no future evidence at any cursor;
- verdicts don't depend on the order you pin evidence;
- the 3D scene computed from a ledger cut at the cursor equals the scene computed from the full ledger;
- no more than three flashes in any second of scrubbing.

## Built with Kiro

The whole project was built spec-first in Kiro. Everything Kiro used is committed under [`.kiro/`](.kiro/):

| Path | What it is |
|---|---|
| [`.kiro/steering/`](.kiro/steering/) | Product rules, tech stack, repo structure, grounding rules and the case design. Loaded into every Kiro session. |
| [`.kiro/specs/incident-sim/`](.kiro/specs/incident-sim/) | PLC simulation, historian, Modbus wire tap and evidence ledger |
| [`.kiro/specs/investigation-engine/`](.kiro/specs/investigation-engine/) | Causal checker, narrator, validator and the server endpoint |
| [`.kiro/specs/investigation-ui/`](.kiro/specs/investigation-ui/) | The 2D investigation layer |
| [`.kiro/specs/investigation-scene/`](.kiro/specs/investigation-scene/) | The PSX 3D scene |
| [`.kiro/hooks/`](.kiro/hooks/) | Agent hooks: scenario regression, a grounding guard, scene tests, a no-future-knowledge review, a secret guard and a pre-submit gate |

Each spec has `requirements.md` (EARS requirements), `design.md` (with numbered correctness properties) and `tasks.md`. Every property is implemented as a fast-check test. [`docs/kiro-log.md`](docs/kiro-log.md) records each Kiro session: what was built, and the real bugs its tests caught. Examples:
- the status word read one poll late;
- a screen-reader region that leaked future testimony;
- a 3D scene that would never have loaded because of a wrong import path.

## Layout

```
src/sim/       PLC simulation, historian, Modbus encoding, evidence ledger (pure, deterministic)
src/engine/    causal checker, narrator, response validator, blocked terms
src/data/      Case 1: scenario, bands, cached testimony
src/ui/        React investigation layer (timeline, charts, wire tap, witnesses, board, verdict)
src/scene/     three.js + react-three-fiber PSX scene, loaded lazily
api/           serverless narrate endpoint and server-only Gemini provider
scripts/       testimony cache builder, grounding eval, bundle scanner
docs/          physics notes and the Kiro session log
```

## Credits

All 3D geometry is built from code primitives, and the sound is synthesized with Web Audio. The project uses no third-party art, audio or fonts; text uses system fonts. Libraries: React, Vite, three.js, @react-three/fiber, @google/genai, Vitest and fast-check, under their own licenses.

Development-only agent skills in `.kiro/skills/` come from [ponytail](https://github.com/DietrichGebert/ponytail), [mattpocock/skills](https://github.com/mattpocock/skills) and [pstack](https://github.com/backnotprop/pstack), all MIT, each with its license file. They are not part of the game. See [`.kiro/steering/skills.md`](.kiro/steering/skills.md).

## License

[MIT](LICENSE)
