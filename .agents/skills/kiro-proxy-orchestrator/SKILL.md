---
name: kiro-proxy-orchestrator
description: >-
  Orchestrates tasks with Antigravity (AGY) acting as technical advisor, prompt
  proxy, and QA gatekeeper while delegating execution to Kiro CLI using tiered
  model routing (Opus for advisor/architecture, Sonnet for core implementation
  and escalation, Haiku for small repetitive tasks). Use when the user asks AGY
  to coordinate Kiro CLI, utilize Kiro hackathon credits, run multi-tier Kiro
  workflows, or enhance game assets/code through Kiro CLI.
---

# Kiro Proxy Orchestrator

Antigravity (**AGY**) acts as the user's **Advisor & Proxy**: AGY analyzes context, designs focused tasks, routes each task to the optimal **Kiro CLI** model tier, verifies Kiro's actual edits against builds/tests/browser checks, and reports clearly back to the user.

---

## Core Role Split

| Actor | Role | Model / Tool | Responsibilities |
|---|---|---|---|
| **User** | Project Owner | Natural prompt / approvals | Sets priorities, owns Kiro CLI login & 4,000 credit budget |
| **AGY** | Advisor, Proxy & QA Gate | Antigravity | Reads codebase & `.kiro/steering/`, splits work, drafts scoped prompts, runs `scripts/invoke-kiro.ps1`, verifies `tsc`/`vitest`/`vite build`/Chrome, escalates failures, logs evidence |
| **Kiro CLI** | Tiered Executor | `kiro-cli chat --no-interactive` | Executes advisor specs (`Opus`), code/asset builds (`Sonnet`), and repetitive batch edits (`Haiku`) |

---

## Model Routing & Escalation Policy

Read [references/model-routing.md](./references/model-routing.md) for full prompt templates and CLI flags. Summary:

1. **`opus` (Kiro Advisor & Architect):**
   - Author/update EARS specs (`.kiro/specs/*/requirements.md`, `design.md`).
   - Audit complex Three.js shaders, GLB rigging, or architectural trade-offs.
   - Break deadlocks when `sonnet` fails verification twice.
2. **`sonnet` (Primary Implementer & Escalation):**
   - Implement 3D/PSX shaders, GLB prop swaps, particle effects, TypeScript features, and Web Audio synthesis.
   - Escalation target whenever a `haiku` task fails `typecheck` or tests.
3. **`haiku` (Small Repetitive / Batch Worker):**
   - Generate canvas decals/textures, expand `DIALOGUE_TREE` lines, add repetitive test cases, or format `docs/kiro-log.md` / `ATTRIBUTIONS.md`.

Never burn `Opus` credits on boilerplate edits, and never keep `Haiku` retrying a failing multi-file bug more than once—escalate immediately.

---

## Workflow Steps

### Step 0: Resolve Kiro CLI & Available Models (Once per Session)
Check availability and list live model IDs in the user's authenticated Kiro CLI environment:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\.agents\skills\kiro-proxy-orchestrator\scripts\invoke-kiro.ps1 -ListModels
```

If `kiro-cli` is missing or unauthenticated, stop and guide the user cleanly:
- **Install (WSL Ubuntu or Git Bash / macOS / Linux):** `curl -fsSL https://cli.kiro.dev/install | bash`
- **Verify & Sign In:** `kiro-cli login` then `kiro-cli chat --list-models`
- Do **not** fabricate Kiro CLI execution when `kiro-cli` is absent; offer `-DryRun` preview or wait for login.

### Step 1: AGY Advisor Analysis & Task Breakdown
1. Read relevant `.kiro/steering/` rules (`game-design.md`, `product.md`) and active backlog in [references/asset-enhancement-backlog.md](./references/asset-enhancement-backlog.md).
2. Break the user goal into atomic, single-concern tasks with explicit:
   - **Target files** (narrow scope to protect credits and prevent drift)
   - **Constraints** (preserve `.kiro/`, MIT `LICENSE`, offline playability, zero TypeScript regressions)
   - **Acceptance command** (`npm run typecheck`, `vitest run <file>`, or `npm run build`)
3. Pick the lowest sufficient tier (`haiku` → `sonnet` → `opus`).

### Step 2: Command Kiro CLI via Proxy Script
Dispatch the prompt cleanly using [`scripts/invoke-kiro.ps1`](./scripts/invoke-kiro.ps1):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\.agents\skills\kiro-proxy-orchestrator\scripts\invoke-kiro.ps1 `
  -Tier sonnet `
  -RepoPath "c:\Users\LOQ\Downloads\dead-hour-mile-47" `
  -Prompt "Tighten RightHand flashlight finger grip in src/scene/gltfLoader.ts lines 655-700 without altering other bones. Run npm run typecheck after editing."
```

* Use `-Resume` only when continuing the immediately prior Kiro CLI session in the same directory and tier.
* Logs from every dispatch are saved under `.kiro/logs/proxy-*.log` for auditability.

### Step 3: AGY Verification Gate & Escalation Ladder
After Kiro CLI exits:
1. Inspect `git status` and `git diff` directly—never rely solely on Kiro's stdout claims.
2. Run the project's actual checks (`npm run build`, targeted `npx vitest run ...`, or live Chrome WebGL check for 3D visual changes).
3. If verification **fails**:
   - `haiku` failed once → retry with **`-Tier sonnet`** passing the exact failing diff + compiler/test error.
   - `sonnet` failed twice or hit architectural ambiguity → escalate to **`-Tier opus`** as Advisor to diagnose root cause and emit a revised fix spec, then execute cleanly.

### Step 4: Log Kiroween Evidence & Sync
Once verified:
1. Append a short row to `docs/kiro-log.md` noting date, task, Kiro CLI tier (`Opus`/`Sonnet`/`Haiku`), modified files, and observed verification output.
2. Sync approved changes between `dead-hour-mile-47` and `kiroween-2026` (`feat/ghost-shift-mile47`) without overwriting `LICENSE`.
3. Report results concisely to the user in their language, acting transparently as proxy.
