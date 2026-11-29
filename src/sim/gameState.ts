export type GamePhase =
  | "title"
  | "mundane"
  | "visitor"
  | "blackout"
  | "chase"
  | "survived"
  | "caught";

export const CHASE_CORRIDOR_CENTER_X = -30;
export const CHASE_CORRIDOR_HALF_W = 2.2;
export const CHASE_CORRIDOR_LENGTH = 68;

export type EndingId =
  | "survived_911"
  | "escaped_backdoor"
  | "hero_breaker"
  | "caught_stalker";

export type EndingReason =
  | "survived_911"
  | "escaped_backdoor"
  | "hero_breaker"
  | "caught_noise"
  | "caught_exposed"
  | "caught_unlocked";

export interface PhoneMessage {
  id: string;
  sender: string;
  time: string;
  text: string;
  unread: boolean;
}

export interface DialogueOption {
  id: string;
  label: string;
  nextNodeId: string | null;
  suspicionDelta: number;
  grantKey?: boolean;
}

export interface DialogueNode {
  id: string;
  npcId: "maya" | "oldman" | "stranger";
  speaker: string;
  text: string;
  options: DialogueOption[];
}

export interface ShiftTasks {
  talkedToMaya: boolean;
  fridgeRestocked: boolean;
  registerChecked: boolean;
  talkedToOldMan: boolean;
  backDoorLocked: boolean;
  frontDoorLocked: boolean;
  hasSpareKey: boolean;
  breakerRestored: boolean;
  called911: boolean;
}

export interface GameState {
  phase: GamePhase;
  clockSeconds: number; // starts at 01:45:00 -> 6300s
  tasks: ShiftTasks;
  fridgeOpen: boolean;
  flashlightOn: boolean;
  crouching: boolean;
  isHidden: boolean;
  micEnabled: boolean;
  noiseLevel: number; // 0..100
  stalkerAlert: number; // 0..100
  stalkerDistance: number; // meters from player
  blackoutSurvivalRemaining: number; // seconds until chase climax opens before True Ending
  stamina: number; // 0..100 for [Shift] sprint
  exhausted: boolean;
  chaseProgress: number; // 0..1 down the collapsing corridor
  chaseChaserGap: number; // meters between chaser & player
  strangerSuspicion: number;
  dialogueNodeId: string | null;
  phoneOpen: boolean;
  unreadCount: number;
  phoneMessages: PhoneMessage[];
  subtitle: string | null;
  endingId: EndingId | null;
  endingReason: EndingReason | null;
}

export const DIALOGUE_TREE: Record<string, DialogueNode> = {
  // --- NPC 1: MAYA (Coworker in Yellow Shirt) ---
  maya_intro: {
    id: "maya_intro",
    npcId: "maya",
    speaker: "Maya (Evening Shift)",
    text: "Finally! Hey, I'm heading out. Restock the drink fridge, check the POS drawer, and lock the back exit in the breakroom hallway.",
    options: [
      {
        id: "maya_ask_weird",
        label: "\"Anything weird tonight before you leave?\"",
        nextNodeId: "maya_warn",
        suspicionDelta: 0,
      },
      {
        id: "maya_quick",
        label: "\"Got it, drive safe Maya.\"",
        nextNodeId: "maya_bye",
        suspicionDelta: 0,
      },
    ],
  },
  maya_warn: {
    id: "maya_warn",
    npcId: "maya",
    speaker: "Maya (Evening Shift)",
    text: "Actually yeah—an older guy wandered in earlier, and there's a dark sedan idling near the pines. Oh, I left the Back Exit Spare Key on the breakroom table just in case.",
    options: [
      {
        id: "maya_thanks_key",
        label: "\"Good to know. I'll grab the spare key from the breakroom.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
  maya_bye: {
    id: "maya_bye",
    npcId: "maya",
    speaker: "Maya (Evening Shift)",
    text: "Text me if anything feels off. Also, the breaker box is in the breakroom hallway if the old lights trip.",
    options: [
      {
        id: "maya_done",
        label: "\"See you tomorrow.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },

  // --- NPC 2: OLD MAN (Lost Traveler in Blue Shirt) ---
  oldman_intro: {
    id: "oldman_intro",
    npcId: "oldman",
    speaker: "Arthur (Highway Traveler)",
    text: "Evening, son. My radiator's steaming on Mile 47... mind if I use your restroom down the tiled hall?",
    options: [
      {
        id: "oldman_allow",
        label: "\"Sure, down the left hallway. Watch the wet floor.\"",
        nextNodeId: "oldman_restroom",
        suspicionDelta: 0,
      },
      {
        id: "oldman_ask_sedan",
        label: "\"Did you see a dark sedan parked by the pines?\"",
        nextNodeId: "oldman_warn",
        suspicionDelta: 0,
      },
    ],
  },
  oldman_restroom: {
    id: "oldman_restroom",
    npcId: "oldman",
    speaker: "Arthur (Highway Traveler)",
    text: "Appreciate it. By the way, a man in a green striped sweater was staring at your back door from the trees. Lock up tight.",
    options: [
      {
        id: "oldman_bye",
        label: "\"Thanks for the heads up, sir.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
  oldman_warn: {
    id: "oldman_warn",
    npcId: "oldman",
    speaker: "Arthur (Highway Traveler)",
    text: "Yeah... engine off, headlights off, driver just sitting there watching the counter. Don't open the front glass once I leave.",
    options: [
      {
        id: "oldman_bye2",
        label: "\"I'll lock up right away.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },

  // --- NPC 3: THE STRANGER (Green Striped Sweater) ---
  stranger_intro: {
    id: "stranger_intro",
    npcId: "stranger",
    speaker: "Stranger (Green Sweater)",
    text: "...Working the graveyard shift alone? Quiet out here at Mile 47.",
    options: [
      {
        id: "polite",
        label: "\"Just covering till 6 AM. Need anything?\"",
        nextNodeId: "stranger_chips",
        suspicionDelta: 0,
      },
      {
        id: "guarded",
        label: "\"Cameras are recording. What do you want?\"",
        nextNodeId: "stranger_cameras",
        suspicionDelta: 1,
      },
    ],
  },
  stranger_chips: {
    id: "stranger_chips",
    npcId: "stranger",
    speaker: "Stranger (Green Sweater)",
    text: "Just these chips. Funny... your breakroom back door by the pines looked unlocked when I drove past.",
    options: [
      {
        id: "check_later",
        label: "\"It's locked now. That'll be $3.50.\"",
        nextNodeId: "stranger_depart",
        suspicionDelta: 0,
      },
      {
        id: "ask_car",
        label: "\"Why were you driving behind the store?\"",
        nextNodeId: "stranger_depart_cold",
        suspicionDelta: 1,
      },
    ],
  },
  stranger_cameras: {
    id: "stranger_cameras",
    npcId: "stranger",
    speaker: "Stranger (Green Sweater)",
    text: "Relax, clerk. Those old VHS cams don't work when the breaker trips anyway. Keep the change.",
    options: [
      {
        id: "finish_guarded",
        label: "\"Leave. Store's closing for restock.\"",
        nextNodeId: "stranger_depart_cold",
        suspicionDelta: 1,
      },
    ],
  },
  stranger_depart: {
    id: "stranger_depart",
    npcId: "stranger",
    speaker: "Stranger (Green Sweater)",
    text: "Stay safe in the dark, clerk. Don't forget where the breaker is.",
    options: [
      {
        id: "end_talk",
        label: "[Watch him walk out]",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
  stranger_depart_cold: {
    id: "stranger_depart_cold",
    npcId: "stranger",
    speaker: "Stranger (Green Sweater)",
    text: "I'll be right outside if you change your mind about company.",
    options: [
      {
        id: "end_talk_cold",
        label: "[Step back from counter]",
        nextNodeId: null,
        suspicionDelta: 1,
      },
    ],
  },
};

export function createInitialState(): GameState {
  return {
    phase: "title",
    clockSeconds: 1 * 3600 + 45 * 60, // 01:45:00
    tasks: {
      talkedToMaya: false,
      fridgeRestocked: false,
      registerChecked: false,
      talkedToOldMan: false,
      backDoorLocked: false,
      frontDoorLocked: false,
      hasSpareKey: false,
      breakerRestored: false,
      called911: false,
    },
    fridgeOpen: false,
    flashlightOn: false,
    crouching: false,
    isHidden: false,
    micEnabled: false,
    noiseLevel: 0,
    stalkerAlert: 0,
    stalkerDistance: 25,
    blackoutSurvivalRemaining: 25,
    stamina: 100,
    exhausted: false,
    chaseProgress: 0,
    chaseChaserGap: 14.5,
    strangerSuspicion: 0,
    dialogueNodeId: null,
    phoneOpen: false,
    unreadCount: 1,
    phoneMessages: [
      {
        id: "msg-boss-1",
        sender: "Mgr. Miller",
        time: "01:44 AM",
        text: "Talk to Maya before she leaves, restock the fridge, check the POS register, and lock the Breakroom Back Door.",
        unread: true,
      },
    ],
    subtitle: null,
    endingId: null,
    endingReason: null,
  };
}

export function formatClock(totalSeconds: number): string {
  const s = Math.floor(totalSeconds) % 86400;
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hh)}:${pad(mm)}:${pad(ss)} AM`;
}

export function getActiveObjective(state: GameState): string {
  switch (state.phase) {
    case "title":
      return "Begin Night Shift at Mile 47";
    case "mundane": {
      if (!state.tasks.talkedToMaya) return "Talk to Maya at the counter [E]";
      const pending: string[] = [];
      if (!state.tasks.fridgeRestocked) pending.push("Restock Drinks Fridge [E]");
      if (!state.tasks.registerChecked) pending.push("Check POS Register [E]");
      if (!state.tasks.backDoorLocked) pending.push("Lock Breakroom Back Door [E]");
      return pending.length > 0
        ? `Checklist: ${pending[0]} (or grab Spare Key in Breakroom)`
        : "Headlights outside... return to the main counter.";
    }
    case "visitor":
      return state.dialogueNodeId
        ? "Speak with the visitor at the counter"
        : "Speak with the Stranger in green at the counter [E]";
    case "blackout": {
      if (!state.tasks.frontDoorLocked) {
        return "POWER CUT! Lock Front Glass Door [E] — or escape via Breakroom!";
      }
      if (state.tasks.called911) {
        return !state.isHidden || !state.crouching
          ? `HIDE & CROUCH [C]! Police ETA ${Math.ceil(state.blackoutSurvivalRemaining)}s`
          : `STAY SILENT! Police arriving in ${Math.ceil(state.blackoutSurvivalRemaining)}s`;
      }
      return "Choose survival path: Call 911 [Tab] | Restore Breaker in Hallway [E] | Escape Back Door w/ Spare Key [E]";
    }
    case "chase":
      return state.exhausted
        ? `EXHAUSTED — KEEP WEAVING UNTIL STAMINA RECOVERS! (${Math.round(state.chaseProgress * 100)}%)`
        : `HOLD [SHIFT] & SPRINT THROUGH THE COLLAPSING HALLWAY! (${Math.round(state.chaseProgress * 100)}%)`;
    case "survived":
      return "Shift Survived — Tape Recovered.";
    case "caught":
      return "SIGNAL LOST — VHS TAPE CORRUPTED";
  }
}

export function allMundaneTasksDone(tasks: ShiftTasks): boolean {
  return (
    tasks.talkedToMaya &&
    tasks.fridgeRestocked &&
    tasks.registerChecked &&
    tasks.backDoorLocked
  );
}

export function computeNoiseLevel(params: {
  micDbNormalized: number; // 0..100
  isMoving: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  micEnabled: boolean;
}): number {
  let movementNoise = 0;
  if (params.isMoving) {
    movementNoise = params.isSprinting ? 78 : params.isCrouching ? 12 : 34;
  }
  const micNoise = params.micEnabled ? params.micDbNormalized : 0;
  return Math.min(100, Math.max(0, Math.round(Math.max(movementNoise, micNoise))));
}

export function triggerEnding(
  state: GameState,
  endingId: EndingId,
  reason: EndingReason
): GameState {
  const isCaught = endingId === "caught_stalker";
  return {
    ...state,
    phase: isCaught ? "caught" : "survived",
    endingId,
    endingReason: reason,
    dialogueNodeId: null,
    phoneOpen: false,
  };
}

export function stepBlackoutSurvival(
  state: GameState,
  dt: number,
  noiseLevel: number
): GameState {
  if (state.phase !== "blackout") return state;

  let nextAlert = state.stalkerAlert;
  const exposed = !state.isHidden || !state.crouching;

  if (noiseLevel > 52) {
    nextAlert += (noiseLevel - 45) * 0.85 * dt;
  } else if (exposed && state.tasks.called911 && state.stalkerDistance < 10) {
    nextAlert += 26 * dt;
  } else {
    nextAlert = Math.max(0, nextAlert - 14 * dt);
  }

  if (nextAlert >= 100) {
    return triggerEnding(
      { ...state, noiseLevel, stalkerAlert: 100 },
      "caught_stalker",
      noiseLevel > 52 ? "caught_noise" : "caught_exposed"
    );
  }

  let remaining = state.blackoutSurvivalRemaining;
  if (state.tasks.called911) {
    remaining = Math.max(0, remaining - dt);
    if (remaining <= 0) {
      // Launch Long Way Corridor Chase right before the True Ending!
      return {
        ...state,
        phase: "chase",
        flashlightOn: true,
        crouching: false,
        dialogueNodeId: null,
        phoneOpen: false,
        noiseLevel,
        stalkerAlert: nextAlert,
        blackoutSurvivalRemaining: 0,
        stamina: 100,
        exhausted: false,
        chaseProgress: 0,
        chaseChaserGap: 14.5,
        subtitle:
          "02:18 AM — SERVICE CORRIDOR UNLOCKED! HOLD [SHIFT] & RUN FROM THE ENTITY!",
      };
    }
  }

  return {
    ...state,
    noiseLevel,
    stalkerAlert: Math.min(100, nextAlert),
    blackoutSurvivalRemaining: remaining,
    clockSeconds: state.clockSeconds + dt,
  };
}

export interface StaminaStepResult {
  stamina: number;
  exhausted: boolean;
  sprinting: boolean;
}

/** Updates Shift sprint stamina [0..100] with fatigue lockout recovery >= 25. */
export function stepStamina(params: {
  stamina: number;
  exhausted: boolean;
  wantsSprint: boolean;
  isMoving: boolean;
  dt: number;
}): StaminaStepResult {
  const safeDt = Math.max(0, params.dt);
  const sprinting =
    params.wantsSprint &&
    params.isMoving &&
    !params.exhausted &&
    params.stamina > 0;

  if (sprinting) {
    const next = Math.max(0, params.stamina - 24 * safeDt);
    return {
      stamina: next,
      exhausted: next <= 0,
      sprinting: true,
    };
  }

  const regenRate = params.isMoving ? 12 : 19;
  const next = Math.min(100, params.stamina + regenRate * safeDt);
  const exhausted = params.exhausted ? next < 25 : false;
  return {
    stamina: next,
    exhausted,
    sprinting: false,
  };
}

export type ChaseFurnitureKind = "cabinet" | "locker" | "table" | "crates";

export interface ChaseObstacleSpec {
  offsetX: number; // local X offset relative to corridor center
  halfW: number;
  halfD: number;
  kind: ChaseFurnitureKind;
}

const OBSTACLE_PATTERNS: ChaseObstacleSpec[] = [
  { offsetX: -0.95, halfW: 0.72, halfD: 0.55, kind: "cabinet" },
  { offsetX: 0.92, halfW: 0.72, halfD: 0.55, kind: "locker" },
  { offsetX: 0.0, halfW: 0.78, halfD: 0.52, kind: "table" },
  { offsetX: -0.78, halfW: 0.82, halfD: 0.58, kind: "crates" },
  { offsetX: 0.78, halfW: 0.82, halfD: 0.58, kind: "cabinet" },
];

/** Plans a weaveable falling furniture obstacle inside the Long Way corridor. */
export function planFallingFurniture(index: number): ChaseObstacleSpec {
  const safeIdx = ((Math.floor(index) % OBSTACLE_PATTERNS.length) + OBSTACLE_PATTERNS.length) % OBSTACLE_PATTERNS.length;
  return OBSTACLE_PATTERNS[safeIdx];
}

/** Updates progress down the collapsing corridor before unlocking True Ending (survived_911). */
export function stepChaseSequence(
  state: GameState,
  params: { playerZ: number; chaserZ: number; dt: number }
): GameState {
  if (state.phase !== "chase") return state;
  const exitDist = CHASE_CORRIDOR_LENGTH - 3;
  const progress = Math.min(1, Math.max(0, -params.playerZ / exitDist));
  const gap = Math.max(0, params.chaserZ - params.playerZ);

  if (progress >= 1) {
    return triggerEnding(
      { ...state, chaseProgress: 1, chaseChaserGap: gap },
      "survived_911",
      "survived_911"
    );
  }
  if (gap <= 0.85) {
    return triggerEnding(
      { ...state, chaseProgress: progress, chaseChaserGap: 0 },
      "caught_stalker",
      "caught_exposed"
    );
  }

  return {
    ...state,
    chaseProgress: progress,
    chaseChaserGap: gap,
    clockSeconds: state.clockSeconds + Math.max(0, params.dt),
  };
}
