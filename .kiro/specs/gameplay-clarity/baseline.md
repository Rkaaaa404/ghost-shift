# Baseline: gameplay-clarity (task 1.3, recorded 2026-11-28)

No source file was edited for this record. The steering edits of tasks 1.1 and 1.2 are the only changes in the tree.

## Gates

| Gate | Command | Exit | Result |
|---|---|---|---|
| typecheck | `npm run typecheck` | 0 | `tsc` clean for the app, sim and server configs |
| lint | `npm run lint` | 0 | `eslint .` clean |
| unit | `npm test` | 0 | 206 files, 2205 tests pass (396 s) |
| scenario | `npm run test:scenario` | 0 | 4 files, 15 tests pass |
| build | `npm run build` | 0 | `check-bundle`: "dist/ is clean." Entry `index-CvyuQjhB.js` 121.49 kB gzip. Scene chunk `scene-BRTVN5za.js` 264.48 kB gzip. `dist/` deleted afterwards |
| grounding | `npm run eval:grounding -- --provider=fake` | 0 | Provider `fake`, 20 provider calls (limit 40), 0 citation violations |

## Counts

- `PBT_BASELINE` = 50 property files (`*.pbt.test.ts(x)` under `src`, `scripts`, `tests`, `api`, `server`). Task 6.1 requires at least 53.
- `BORDER_BASELINE` = 29 border lines in `src/ui/theme/app.css`. The limit stays 30.

## Grounding eval, baited questions

The run prints five baited questions (Q16 and four others). Each one sets `unsupported: true` and serves only cited observations. The criterion "at most 1 unsupported claim across the 5 baited questions" needs a human reader, as the eval report says.

## Design A2: camera pose

`applyFrame` in `src/scene/resources.ts` sets `camera.fov = pose.fov` (line 344). The pose is `frame.camera`, built in `cameraPose` (`src/scene/animation.ts`) from `CAMERA_PRESETS[preset]`. During a camera move the fov is interpolated between two preset values. No other code in `src/scene` sets `fov` or `zoom`. The cold-open drift changes only the position x, and only for the `cold-open` preset (`mapping.ts`: `driftM` is `DRIFT_M` only for that preset). A2 holds.

One related fact for task 3.3: `applyFrame` also shifts the view by whole internal pixels for the shake (`SHAKE_MAX_PX` = 2 in `src/scene/constants.ts`). The projected badges use the static pose, so they do not follow the shake.

## Affected files (45)

These files name what this spec removes or changes (the grep of task 1.3). Tasks 2 to 5 rewrite the tests among them.

```
src/ui/App.shell.test.tsx
src/ui/App.test.tsx
src/ui/case-1.guide.scenario.test.tsx
src/ui/case-1.solve.scenario.test.tsx
src/ui/components/PanelBoundary.test.tsx
src/ui/components/PanelBoundary.tsx
src/ui/components/SimulatedLabel.tsx
src/ui/constants.ts
src/ui/copy-length.test.ts
src/ui/copy.ts
src/ui/notebook/AccusePage.test.tsx
src/ui/notebook/AccusePage.tsx
src/ui/notebook/Notebook.test.tsx
src/ui/onboarding/ForemanNote.tsx
src/ui/onboarding/guide.pbt.test.ts
src/ui/onboarding/guide.test.tsx
src/ui/onboarding/guide.ts
src/ui/panels/CoronerView.test.tsx
src/ui/panels/SeanceSwitch.test.tsx
src/ui/panels/TestimonyView.tsx
src/ui/panels/VerdictPanel.test.tsx
src/ui/panels/VerdictPanel.tsx
src/ui/room/KeysDialog.tsx
src/ui/room/Menu.test.tsx
src/ui/room/ObjectiveTracker.test.tsx
src/ui/room/ReplayDeck.test.tsx
src/ui/room/ReplayDeck.tsx
src/ui/room/RoomScreen.online.test.tsx
src/ui/room/RoomScreen.test.tsx
src/ui/room/RoomScreen.tsx
src/ui/room/TopBar.test.tsx
src/ui/room/TopBar.tsx
src/ui/room/objective.test.ts
src/ui/room/objective.ts
src/ui/room/primary-action.test.tsx
src/ui/room/privacy.pbt.test.tsx
src/ui/room/witness/AskBox.tsx
src/ui/screens/ColdOpen.test.tsx
src/ui/screens/ColdOpen.tsx
src/ui/screens/LoadingScreen.tsx
src/ui/state/reducer.test.ts
src/ui/state/reducer.ts
src/ui/state/state.ts
src/ui/test-support/dom-tokens.ts
src/ui/test-support/room.ts
```
