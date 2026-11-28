---
inclusion: always
---

# Tech

## Stack

- **Frontend:** React + TypeScript (`strict: true`) on Vite. Static build.
- **Tests:** Vitest; **fast-check** for property-based tests; React Testing Library for UI behavior.
- **Lint/format:** ESLint + Prettier.
- **Charts:** plain SVG components driven by the shared scrub cursor. Adding a chart library requires a justification in the spec's `design.md`.
- **3D scene:** `three` with `@react-three/fiber` (and `@react-three/drei` only for helpers actually used), loaded as a **lazy chunk** so the 2D game works before or without it. PSX look via a low-resolution render target upscaled with nearest-neighbor filtering, vertex snapping, and ordered dithering in shaders. Geometry is built in code from primitives or taken from **CC0** asset packs only (for example Kenney or Quaternius), credited in the README. Target 60 fps on an integrated-GPU laptop; fall back to the 2D layer if WebGL is unavailable or the scene fails to load. The shed geometry is authored by `art/blender/build_line3.py` (headless Blender), committed as `public/models/line3.glb`, and loaded with `GLTFLoader` from `three/addons` inside the lazy chunk. Blender is needed only to regenerate that file; the tests never run Blender.
- **State:** React state, `useReducer`, and context. No global state library unless a spec's design justifies it.
- **PLC/Modbus simulation:** runs in a Web Worker; communicates with the main thread through Modbus TCP frames (see `register-map.md`).
- **LLM:** Google Gemini via the Google AI Studio API (pay-as-you-go), called **only** from the server-side narrate handler. Use the `@google/genai` SDK with structured JSON output (`responseMimeType: "application/json"` plus a response schema).
- **Hosting:** static frontend served by Caddy over HTTPS from one Oracle Cloud Always Free ARM VM, plus one Node process (`server/`) that wraps `api/narrate.ts` and serves `/api/narrate` behind Caddy; deployed with `deploy/deploy.ps1`. The handler stays a thin adapter around the host-independent `narrate()` function.

## Determinism

- The simulation is **fully deterministic from a seed**. Never use `Math.random()`, `Date.now()`, or wall-clock time in `src/sim/` or `src/engine/`. Use the project's seeded PRNG and the simulated clock.
- The full incident is precomputed at load time. The same seed must always produce a byte-identical evidence ledger, so cached testimony stays valid.
- Represent register values as integers with the scaling defined in `register-map.md`. Convert to engineering units only at display time or in evidence summaries.

## LLM budget and safety

The budget is about **US$10** and must last through judging (until **Jan 29, 2027**).

- **Cache first.** Serve cached testimony whenever a (witness, time bucket, question intent) match exists. Call the live model only for unmatched questions.
- **Server-side limits:** a global daily request cap, a per-client rate limit, a low `maxOutputTokens`, and low temperature. When a limit is hit, fall back silently to cached or template testimony.
- Read the model name from `GEMINI_MODEL` (default to a Flash-tier model) and the key from `GEMINI_API_KEY`. **Never** ship the key to the client, commit it, log it, or put it in `.kiro/` files.
- Set a billing budget alert on the Google account.
- Narrator behavior rules are in `grounding.md`.

## npm scripts (hooks depend on these names)

| Script | Purpose |
|---|---|
| `dev` | Vite dev server |
| `build` | Production build |
| `typecheck` | `tsc --noEmit` |
| `lint` | ESLint |
| `test` | All Vitest tests (unit + property-based) |
| `test:scenario` | Scenario regression: replays each case and checks the ledger and verdicts |
| `eval:grounding` | Runs the baited-question suite against the narrator and fails on any violation |
| `cache:testimony` | Regenerates `testimony-cache.json` offline (live Gemini by default, `--provider=fake` for no key) |

## Code conventions

- ESM, named exports, no default exports except React route/page components if needed.
- `src/sim/` and `src/engine/` are pure TypeScript: no React, no DOM, no network. They must run in Vitest and in a Web Worker.
- Shared types (evidence entries, verdicts, narrator schema) live in one module per concept. Never duplicate them between the client and the narrate server.
- Property-based tests live next to the code as `*.pbt.test.ts`. Print the failing seed so failures can be replayed.
- Prefer small pure functions with explicit inputs over classes with hidden state.
- No new runtime dependency without a one-line reason in the spec's `design.md`.
