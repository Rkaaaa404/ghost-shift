import {
  canFlipFactoryOverride,
  canUnlockBackGate,
  CHASE_CORRIDOR_CENTER_X,
  CHASE_CORRIDOR_LENGTH,
  type GameState,
  type ShiftTasks,
} from "./gameState";

export type Vec3 = readonly [number, number, number];
export type GoalId =
  | "talk_maya"
  | "restock_fridge"
  | "check_register"
  | "lock_back_door"
  | "talk_foreman"
  | "await_visitor"
  | "talk_stranger"
  | "lock_front_door"
  | "hide"
  | "diagnose_scada"
  | "flip_override"
  | "call_911"
  | "escape_gate"
  | "chase_exit"
  | "talk_arthur"
  | "spare_key";
/** Subset of WorldCanvas InteractTarget (string-compatible, no scene import). */
export type GoalInteract =
  | "maya"
  | "fridge"
  | "register"
  | "back_door"
  | "foreman"
  | "stranger"
  | "front_door"
  | "scada"
  | "factory_override"
  | "back_gate"
  | "oldman"
  | "spare_key";
export type GoalNpc = "maya" | "foreman" | "stranger" | "oldman";

export interface ObjectiveTarget {
  id: GoalId;
  stepText: string;
  title: string;
  room: string;
  worldPos: Vec3 | null;
  urgent: boolean;
  interact?: GoalInteract;
  followNpc?: GoalNpc;
  keyHint?: string;
}
export interface ObjectiveGuide {
  primary: ObjectiveTarget | null;
  branches: readonly ObjectiveTarget[];
  optional: readonly ObjectiveTarget[];
}

interface GoalDef {
  title: string;
  room: string;
  worldPos: Vec3 | null;
  urgent: boolean;
  interact?: GoalInteract;
  followNpc?: GoalNpc;
  keyHint?: string;
}

export const GOAL_POINTS: Readonly<Record<GoalId, GoalDef>> = {
  talk_maya: { title: "Talk to Maya", room: "Store Counter", worldPos: [-1.1, 2.25, -1.75], urgent: false, interact: "maya", followNpc: "maya" },
  restock_fridge: { title: "Restock the drinks fridge", room: "Drinks Fridge", worldPos: [4.5, 2.1, -2.5], urgent: false, interact: "fridge" },
  check_register: { title: "Check the POS register", room: "Store Counter", worldPos: [-2.0, 1.75, -3.1], urgent: false, interact: "register" },
  lock_back_door: { title: "Lock the breakroom back exit", room: "Breakroom", worldPos: [-8.8, 2.45, -5.2], urgent: false, interact: "back_door" },
  talk_foreman: { title: "Talk to Ray on Line 3", room: "Line 3 Factory Shed", worldPos: [-14.6, 2.35, -2.4], urgent: false, interact: "foreman", followNpc: "foreman" },
  await_visitor: { title: "Return to the counter", room: "Store Counter", worldPos: [-2.0, 1.75, -3.1], urgent: false, interact: "register" },
  talk_stranger: { title: "Speak with the Stranger", room: "Store Counter", worldPos: [-1.8, 2.4, -1.7], urgent: false, interact: "stranger", followNpc: "stranger" },
  lock_front_door: { title: "Lock the front glass door", room: "Front Glass Door", worldPos: [0, 2.3, 4.4], urgent: true, interact: "front_door" },
  hide: { title: "Hide and crouch [C] / Stay silent", room: "Behind the Counter", worldPos: [-2.95, 1.0, -4.45], urgent: true },
  diagnose_scada: { title: "Diagnose Line 3 SCADA", room: "Line 3 SCADA Desk", worldPos: [-14.0, 1.95, -3.5], urgent: false, interact: "scada" },
  flip_override: { title: "Flip the factory override", room: "Line 3 Override Panel", worldPos: [-15.8, 2.1, -5.0], urgent: true, interact: "factory_override" },
  call_911: { title: "Call 911 [P]", room: "Phone", worldPos: null, urgent: false, keyHint: "[P]" },
  escape_gate: { title: "Escape via the loading gate", room: "Loading Gate", worldPos: [-22.2, 2.2, 2.8], urgent: false, interact: "back_gate" },
  chase_exit: { title: "Sprint to the exit [Shift]", room: "Corridor Exit", worldPos: [CHASE_CORRIDOR_CENTER_X, 2.2, -(CHASE_CORRIDOR_LENGTH - 3)], urgent: true },
  talk_arthur: { title: "Talk to Arthur (gate code)", room: "Breakroom Doorway", worldPos: [-6.8, 2.3, -2.4], urgent: false, interact: "oldman", followNpc: "oldman" },
  spare_key: { title: "Pick up the spare key", room: "Breakroom", worldPos: [-8.6, 1.5, -1.0], urgent: false, interact: "spare_key" },
};

/** Keep in sync with `checkIsHidden` in WorldCanvas.tsx. */
export const HIDE_SPOTS: ReadonlyArray<{ name: string; pos: Vec3 }> = [
  { name: "Behind the Counter", pos: [-2.95, 1.0, -4.45] },
  { name: "Behind the Snack Rack", pos: [2.55, 1.0, -0.05] },
  { name: "Breakroom Corner", pos: [-9.8, 1.0, 2.6] },
  { name: "Behind the Pallets", pos: [-19.2, 1.0, 2.2] },
];

const MUNDANE_ORDER: ReadonlyArray<readonly [GoalId, (t: ShiftTasks) => boolean]> = [
  ["talk_maya", (t) => t.talkedToMaya],
  ["restock_fridge", (t) => t.fridgeRestocked],
  ["check_register", (t) => t.registerChecked],
  ["lock_back_door", (t) => t.backDoorLocked],
  ["talk_foreman", (t) => t.talkedToForeman],
];

function goal(id: GoalId, stepText: string): ObjectiveTarget {
  const d = GOAL_POINTS[id];
  const t: ObjectiveTarget = {
    id,
    stepText,
    title: d.title,
    room: d.room,
    worldPos: d.worldPos,
    urgent: d.urgent,
  };
  if (d.interact !== undefined) t.interact = d.interact;
  if (d.followNpc !== undefined) t.followNpc = d.followNpc;
  if (d.keyHint !== undefined) t.keyHint = d.keyHint;
  return t;
}

function hideGoal(state: GameState, player?: { x: number; z: number }): ObjectiveTarget {
  let best = HIDE_SPOTS[0];
  if (player) {
    let bestD = Infinity;
    for (const s of HIDE_SPOTS) {
      const d = Math.hypot(s.pos[0] - player.x, s.pos[2] - player.z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
  }
  const secs = Math.max(0, Math.ceil(state.blackoutSurvivalRemaining));
  const base = goal("hide", "HIDE");
  return {
    ...base,
    title: `Hide and crouch [C] / Stay silent: police in ${secs}s`,
    room: best.name,
    worldPos: best.pos,
  };
}

export function getObjectiveGuide(state: GameState, player?: { x: number; z: number }): ObjectiveGuide {
  const t = state.tasks;
  let primary: ObjectiveTarget | null = null;
  const branches: ObjectiveTarget[] = [];
  const optional: ObjectiveTarget[] = [];

  switch (state.phase) {
    case "mundane": {
      const done = MUNDANE_ORDER.filter(([, d]) => d(t)).length;
      const next = MUNDANE_ORDER.find(([, d]) => !d(t));
      primary = next ? goal(next[0], `STEP ${done + 1}/5`) : goal("await_visitor", "STEP 5/5");
      break;
    }
    case "visitor":
      primary = goal("talk_stranger", "VISITOR");
      break;
    case "blackout":
      if (!t.frontDoorLocked) primary = goal("lock_front_door", "STEP 1/3");
      else if (t.called911) primary = hideGoal(state, player);
      else if (!t.scadaSolved) primary = goal("diagnose_scada", "STEP 2/3");
      else if (canFlipFactoryOverride(t) && !t.breakerRestored) primary = goal("flip_override", "STEP 3/3");
      else primary = null;
      if (!t.called911) branches.push(goal("call_911", "BRANCH"));
      if (canUnlockBackGate(t)) branches.push(goal("escape_gate", "BRANCH"));
      break;
    case "chase":
      primary = goal("chase_exit", "ESCAPE");
      break;
    default:
      primary = null;
  }

  if (state.phase === "mundane" || state.phase === "visitor" || state.phase === "blackout") {
    if (!t.talkedToOldMan && (state.phase === "mundane" || state.phase === "visitor")) {
      optional.push(goal("talk_arthur", "OPTIONAL"));
    }
    if (!t.hasSpareKey) optional.push(goal("spare_key", "OPTIONAL"));
  }

  return { primary, branches, optional };
}

export type Arrow = "↑" | "↗" | "→" | "↘" | "↓" | "↙" | "←" | "↖";
export interface Bearing {
  distance: number;
  relAngle: number;
  arrow: Arrow;
}
const ARROWS: readonly Arrow[] = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];

export function bearingTo(p: { x: number; z: number; yaw: number }, t: Vec3): Bearing {
  const dx = t[0] - p.x;
  const dz = t[2] - p.z;
  const fwd = -Math.sin(p.yaw) * dx + -Math.cos(p.yaw) * dz;
  const right = Math.cos(p.yaw) * dx + -Math.sin(p.yaw) * dz;
  const relAngle = Math.atan2(right, fwd);
  const idx = ((Math.round(relAngle / (Math.PI / 4)) % 8) + 8) % 8;
  return { distance: Math.hypot(dx, dz), relAngle, arrow: ARROWS[idx] };
}

export function formatGoalStrip(target: ObjectiveTarget, b: Bearing | null): string {
  const label = target.stepText.startsWith("STEP ") ? target.stepText.slice(5) : target.stepText;
  const where = b === null ? "" : b.distance < 1.8 ? " — here" : ` — ${Math.round(b.distance)}m ${b.arrow}`;
  return `GOAL [${label}] • ${target.room}${where}`;
}

export type PromptTag = "main" | "branch" | "optional" | null;
export const PROMPT_TAG_TEXT = { main: "[MAIN TASK]", branch: "[BRANCH]", optional: "(Optional)" } as const;

export function classifyPrompt(
  label: string | null,
  target: string | null,
  guide: ObjectiveGuide
): { tag: PromptTag; text: string | null } {
  if (!label) return { tag: null, text: label };
  if (!label.includes("[E]")) return { tag: null, text: label };
  if (target && guide.primary?.interact === target) return { tag: "main", text: label };
  if (target && guide.branches.some((b) => b.interact === target)) return { tag: "branch", text: label };
  return { tag: "optional", text: label };
}
