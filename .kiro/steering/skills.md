---
inclusion: always
---

# Agent skills

Project skills live in `.kiro/skills/`, one folder per skill with a `SKILL.md` (Agent Skills format). The `ponytail` description is on one line because Kiro does not read a folded YAML (`>`) description.

## Precedence

Specs, steering and the current task's instructions decide **what** to build. Skills only shape **how**.

- A skill never drops, shrinks or defers a requirement or task in `.kiro/specs/`. `ponytail` trims extra code, not acceptance criteria.
- A skill never grants permission the task did not give: no git, no new dependency, no live Gemini call, no edit outside the spec's scope.
- Skills that ask the user questions run without blocking in non-interactive runs: state the assumption and continue.
- Where a skill conflicts with `tech.md` or `structure.md` (for example on code style or file layout), the steering file wins.

## Which skill when

| Skill | Use it for |
|---|---|
| `ponytail` | Any code change: the smallest complete change, reusing what the repo already has |
| `diagnosing-bugs` | A failing, flaky or slow test or behaviour: build a loop that goes red first |
| `principle-fix-root-causes` | Fixing at the first wrong decision, not where the symptom surfaced |
| `principle-test-behavior-not-implementation` | Writing or keeping a test |
| `principle-prove-it-works` | Before marking a task done: check the real artifact |
| `principle-experience-first` | UX and scope trade-offs in the room, notebook and guide |
| `codebase-design` | Module and interface shape, seams |
| `technical-writing`, `unslop` | README, docs, spec prose, commit messages |
| `writing-for-agents` | Editing steering files, skills or agent docs |

## Sources

All MIT-licensed. Each skill folder keeps its upstream `LICENSE.txt`.

- `ponytail`: github.com/DietrichGebert/ponytail
- `diagnosing-bugs`, `codebase-design`, `writing-for-agents`: github.com/mattpocock/skills
- `technical-writing`, `unslop`, `principle-*`: github.com/backnotprop/pstack (Lauren Tan's pstack)
