# Kiro CLI Model Routing, Flags & Prompt Templates

## 1. CLI Invocation Reference

Verify installed model IDs dynamically on the target machine before pinning:

```bash
kiro-cli chat --list-models
```

Common non-interactive flags used by `scripts/invoke-kiro.ps1`:
- `--no-interactive`: Runs a single prompt cleanly and prints output to `STDOUT`, then exits.
- `--model <id>`: Pins a specific model tier (overrides agent/session default).
- `--trust-all-tools`: Permits file edits and build/test checks inside headless runs without hanging on TTY confirmation prompts.
- `--resume`: Continues the most recent directory-scoped conversation when iterative follow-up is needed.
- `--agent <name>`: Optional specialized Kiro custom agent name.

---

## 2. Three-Tier Routing Matrix

| Tier | Resolved Live Model ID (`kiro-cli chat --list-models`) | Primary Role | Credit Cost Profile | Example Tasks in This Repo |
|---|---|---|---|---|
| **Opus** | `claude-opus-5.5` (`2.00x credits`) | **Kiro Advisor / Architect** | High — reserve for design & hard root-cause diagnosis | Auditing Three.js lighting/shader pipeline; writing `.kiro/specs/asset-enhancement/*`; resolving recurring `Sonnet` bugs |
| **Sonnet** | `claude-sonnet-5.5` (`1.30x credits`) | **Core Builder & Escalation** | Medium — default for 3D code, shaders & fixes | Adding PSX Bayer dithering; swapping box props for `public/models/*.glb`; Web Audio synthesis; fixing `Haiku` build failures |
| **Haiku** | `claude-haiku-5.5` (`0.06x credits`) | **Batch / Repetitive Worker** | Ultra-Low — high throughput for small scoped edits | Generating PSX warning/signage canvas textures; adding `DIALOGUE_TREE` variants; adding unit tests; formatting `docs/kiro-log.md` |

---

## 3. Escalation Protocol

```text
Task assigned to Haiku
  ├─ Passes AGY checks ──► Done (log to docs/kiro-log.md)
  └─ Fails tsc/test once ──► Escalate to Sonnet with exact stderr + git diff

Task assigned to Sonnet
  ├─ Passes AGY checks ──► Done (log to docs/kiro-log.md)
  └─ Fails twice / design conflict ──► Escalate to Opus Advisor (analyze & spec fix) -> Sonnet applies
```

---

## 4. Scoped Prompt Templates (Passed by AGY Proxy)

### Template A — Opus Advisor (Read-Only Spec / Diagnosis)
```text
Read .kiro/steering/game-design.md and inspect [TARGET_FILES].
Act as Kiro Technical Advisor. Do NOT rewrite unrelated files.
Deliver a concrete EARS spec or root-cause fix plan in [OUTPUT_SPEC_FILE] covering:
1. Exact files and symbols to modify
2. Visual/audio/gameplay impact and edge-case guards
3. Deterministic verification test cases
Constraints: keep 100% offline playability and strict TypeScript (no any).
```

### Template B — Sonnet Implementer / Escalation
```text
Follow [SPEC_OR_TASK_SUMMARY].
Edit only [TARGET_FILES].
Ensure strict TypeScript (`npm run build`) passes and existing tests remain green.
If fixing an escalated error, address ONLY the root cause below:
[EXACT_ERROR_OUTPUT]
```

### Template C — Haiku Repetitive / Batch Task
```text
Perform this bounded repetitive update in [TARGET_FILE]:
[EXPLICIT_BULLET_LIST_OR_TABLE]
Do not change unrelated logic or interfaces. Run [TARGETED_CHECK] and stop.
```
