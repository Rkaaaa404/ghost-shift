export type GamePhase =
  | "title"
  | "mundane"
  | "visitor"
  | "blackout"
  | "chase"
  | "survived"
  | "caught";

export const SHIFT_START_SECONDS = 22 * 3600; // 10:00:00 PM
export const SHIFT_END_SECONDS = 30 * 3600; // 06:00:00 AM (8-hour shift)
export const GATE_PADLOCK_CODE = "4703";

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
  | "caught_unlocked"
  | "caught_misdiagnosed";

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
  grantGateCode?: boolean;
}

export interface DialogueNode {
  id: string;
  npcId:
    | "maya"
    | "oldman"
    | "foreman"
    | "stranger"
    | "trucker"
    | "booth_guest"
    | "patron"
    | "cook"
    | "shopper"
    | "pump_attendant";
  speaker: string;
  text: string;
  options: DialogueOption[];
}

export interface ShiftTasks {
  talkedToMaya: boolean;
  fridgeRestocked: boolean;
  registerChecked: boolean;
  backDoorLocked: boolean;
  talkedToForeman: boolean;
  talkedToOldMan: boolean;
  hasSpareKey: boolean;
  hasGateCode: boolean;
  frontDoorLocked: boolean;
  scadaSolved: boolean;
  scadaWrongCount: number;
  breakerRestored: boolean;
  called911: boolean;
}

export interface GameState {
  phase: GamePhase;
  clockSeconds: number; // starts at 22:00:00 (10:00 PM) -> 30:00:00 (06:00 AM)
  tasks: ShiftTasks;
  fridgeOpen: boolean;
  flashlightOn: boolean;
  crouching: boolean;
  isHidden: boolean;
  micEnabled: boolean;
  noiseLevel: number; // 0..100
  stalkerAlert: number; // 0..100
  stalkerDistance: number; // meters from player
  blackoutSurvivalRemaining: number; // seconds until Long Way chase climax opens
  stamina: number; // 0..100 for [Shift] sprint
  exhausted: boolean;
  chaseProgress: number; // 0..1 down the collapsing corridor
  chaseChaserGap: number; // meters between chaser & player
  strangerSuspicion: number;
  dialogueNodeId: string | null;
  phoneOpen: boolean;
  scadaOpen: boolean;
  unreadCount: number;
  phoneMessages: PhoneMessage[];
  subtitle: string | null;
  endingId: EndingId | null;
  endingReason: EndingReason | null;
}

export const DIALOGUE_TREE: Record<string, DialogueNode> = {
  // --- NPC 1: MAYA (Evening Store Clerk) ---
  maya_intro: {
    id: "maya_intro",
    npcId: "maya",
    speaker: "Maya (Evening Shift)",
    text: "10 PM already—you're covering the 8-hour graveyard shift till 6 AM. Restock the fridge, balance the POS register, lock the breakroom exit, and check in with the Night Foreman inside Factory Line 3 out back.",
    options: [
      {
        id: "maya_ask_weird",
        label: "\"Anything weird tonight in the store or Line 3?\"",
        nextNodeId: "maya_warn",
        suspicionDelta: 0,
      },
      {
        id: "maya_quick",
        label: "\"Got it. I'll handle the store & Line 3.\"",
        nextNodeId: "maya_bye",
        suspicionDelta: 0,
      },
    ],
  },
  maya_warn: {
    id: "maya_warn",
    npcId: "maya",
    speaker: "Maya (Evening Shift)",
    text: "Two things: Line 3 conveyor's rattling near the guide rail, and a dark sedan is idling near the pines. Also, I left the Rear Gate Spare Key on the breakroom table—just make sure you learn the padlock code from Arthur or the foreman.",
    options: [
      {
        id: "maya_thanks_key",
        label: "\"Thanks Maya. I'll grab the spare key and check Line 3.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
  maya_bye: {
    id: "maya_bye",
    npcId: "maya",
    speaker: "Maya (Evening Shift)",
    text: "Text me on [P] if the breaker trips. Remember: you can't reset the Factory Override until the Line 3 SCADA terminal clears the trip fault!",
    options: [
      {
        id: "maya_done",
        label: "\"See you at 6 AM.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },

  // --- NPC 2: NIGHT FOREMAN (Line 3 Factory Shed) ---
  foreman_intro: {
    id: "foreman_intro",
    npcId: "foreman",
    speaker: "Ray (Line 3 Night Foreman)",
    text: "Hey kid. Line 3 conveyor's running hot and something rattled near the guide rail. Look at the SCADA desk—Modbus registers 40001–40005 are logging live.",
    options: [
      {
        id: "foreman_ask_plc",
        label: "\"What do I do if Line 3 trips during my shift?\"",
        nextNodeId: "foreman_plc",
        suspicionDelta: 0,
      },
      {
        id: "foreman_ask_gate",
        label: "\"Is the rear factory loading gate unlocked?\"",
        nextNodeId: "foreman_rattle",
        suspicionDelta: 0,
      },
    ],
  },
  foreman_plc: {
    id: "foreman_plc",
    npcId: "foreman",
    speaker: "Ray (Line 3 Night Foreman)",
    text: "Don't blindly blame the motor overheat alarm! Rewind the SCADA replay before the trip, question the Belt and Logbook, and pin the three proofs in order. Only then will the Floodlight Override unlock.",
    options: [
      {
        id: "foreman_done1",
        label: "\"Understood. I'll watch the SCADA terminal.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
  foreman_rattle: {
    id: "foreman_rattle",
    npcId: "foreman",
    speaker: "Ray (Line 3 Night Foreman)",
    text: "Padlocked from outside—code's 4703, same as the depot tag. You'll still need Maya's spare key from the breakroom table to pull the deadbolt if you ever need to bolt through the pines.",
    options: [
      {
        id: "foreman_done2",
        label: "\"4703 plus the spare key. Got it.\"",
        nextNodeId: null,
        suspicionDelta: 0,
        grantGateCode: true,
      },
    ],
  },

  // --- NPC 3: ARTHUR (Highway Traveler) ---
  oldman_intro: {
    id: "oldman_intro",
    npcId: "oldman",
    speaker: "Arthur (Highway Traveler)",
    text: "Evening, clerk. My radiator blew near Mile 47... mind if I use the restroom down the hall? Saw some factory lights flickering out back too.",
    options: [
      {
        id: "oldman_allow",
        label: "\"Sure, down the breakroom hall. Watch the wet floor.\"",
        nextNodeId: "oldman_restroom",
        suspicionDelta: 0,
      },
      {
        id: "oldman_ask_sedan",
        label: "\"Did you see a dark sedan or loading gate outside?\"",
        nextNodeId: "oldman_warn",
        suspicionDelta: 0,
      },
    ],
  },
  oldman_restroom: {
    id: "oldman_restroom",
    npcId: "oldman",
    speaker: "Arthur (Highway Traveler)",
    text: "Much obliged. Oh—a man in a green striped sweater was staring at your factory loading gate. Padlock tag outside read 4703 if you ever need out quick.",
    options: [
      {
        id: "oldman_bye",
        label: "\"Thanks Arthur. Drive safe.\"",
        nextNodeId: null,
        suspicionDelta: 0,
        grantGateCode: true,
      },
    ],
  },
  oldman_warn: {
    id: "oldman_warn",
    npcId: "oldman",
    speaker: "Arthur (Highway Traveler)",
    text: "Engine off, headlights dark, watching your front glass. Lock up tight when I step out—and remember loading gate code 4703.",
    options: [
      {
        id: "oldman_bye2",
        label: "\"I'll lock up right away.\"",
        nextNodeId: null,
        suspicionDelta: 0,
        grantGateCode: true,
      },
    ],
  },

  // --- NPC 4: THE STRANGER (Green Striped Sweater) ---
  stranger_intro: {
    id: "stranger_intro",
    npcId: "stranger",
    speaker: "Stranger (Green Sweater)",
    text: "...Working the 8-hour shift alone? Line 3 conveyor out back sounds like it's about to tear itself apart.",
    options: [
      {
        id: "polite",
        label: "\"Everything's under control till 6 AM. Need anything?\"",
        nextNodeId: "stranger_chips",
        suspicionDelta: 0,
      },
      {
        id: "guarded",
        label: "\"CCTV and PLC logs are recording. State your business.\"",
        nextNodeId: "stranger_cameras",
        suspicionDelta: 1,
      },
    ],
  },
  stranger_chips: {
    id: "stranger_chips",
    npcId: "stranger",
    speaker: "Stranger (Green Sweater)",
    text: "Just these chips. Funny... your breakroom door into the factory looked awfully dark when I walked around back.",
    options: [
      {
        id: "check_later",
        label: "\"Factory's restricted. That'll be $3.50.\"",
        nextNodeId: "stranger_depart",
        suspicionDelta: 0,
      },
      {
        id: "ask_car",
        label: "\"Why were you snooping behind the depot?\"",
        nextNodeId: "stranger_depart_cold",
        suspicionDelta: 1,
      },
    ],
  },
  stranger_cameras: {
    id: "stranger_cameras",
    npcId: "stranger",
    speaker: "Stranger (Green Sweater)",
    text: "Relax, clerk. Those old VHS cams and your motor relay won't last long once the thermal trip hits. Keep the change.",
    options: [
      {
        id: "finish_guarded",
        label: "\"Get out. Store is locked for factory audit.\"",
        nextNodeId: "stranger_depart_cold",
        suspicionDelta: 1,
      },
    ],
  },
  stranger_depart: {
    id: "stranger_depart",
    npcId: "stranger",
    speaker: "Stranger (Green Sweater)",
    text: "See what fails first in Line 3, clerk. Don't blame the wrong machine in the dark.",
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
    text: "I'll be right outside when the power cuts.",
    options: [
      {
        id: "end_talk_cold",
        label: "[Step back from counter]",
        nextNodeId: null,
        suspicionDelta: 1,
      },
    ],
  },

  // --- AMBIENT CUSTOMERS & CREW ---
  trucker_intro: {
    id: "trucker_intro",
    npcId: "trucker",
    speaker: "Big Hank (Trucker • Booth 1)",
    text: "CB radio's nothing but dead static past Mile 47 tonight. Thought I saw somebody in a green sweater pacing near your loading gate earlier.",
    options: [
      {
        id: "trucker_ask_gate",
        label: "\"Did you see which way he went?\"",
        nextNodeId: "trucker_more",
        suspicionDelta: 0,
      },
      {
        id: "trucker_done",
        label: "\"Appreciate the heads-up. Enjoy the pancakes.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
  trucker_more: {
    id: "trucker_more",
    npcId: "trucker",
    speaker: "Big Hank (Trucker • Booth 1)",
    text: "Slipped behind the Line 3 factory wall. Keep your spare key close and check the loading gate clipboard if the breaker drops.",
    options: [
      {
        id: "trucker_bye",
        label: "\"Will do, Hank.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
  booth_guest_intro: {
    id: "booth_guest_intro",
    npcId: "booth_guest",
    speaker: "Devon (Night Commuter • Booth 1)",
    text: "Fluorescents kept dimming every time that conveyor belt out back groaned. Coffee's still hot behind the counter though.",
    options: [
      {
        id: "booth_guest_bye",
        label: "\"I'll check the Line 3 load soon.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
  patron_intro: {
    id: "patron_intro",
    npcId: "patron",
    speaker: "Clara (Diner Patron • Booth 2)",
    text: "Every ten minutes I hear a loud metallic clunk from the Line 3 factory shed. Sounds like something jamming the guide rail.",
    options: [
      {
        id: "patron_bye",
        label: "\"Thanks, I'm heading back there to inspect it.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
  cook_intro: {
    id: "cook_intro",
    npcId: "cook",
    speaker: "Sal (Night Line Cook)",
    text: "Grill's clean for the night. Careful opening the drinks fridge—when Line 3 pulls heavy current, the whole north breaker panel buzzes.",
    options: [
      {
        id: "cook_bye",
        label: "\"Got it, Sal. Goodnight.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
  shopper_intro: {
    id: "shopper_intro",
    npcId: "shopper",
    speaker: "Marcus (Late Shopper)",
    text: "Just grabbing batteries before hitting Highway 47. Watch out—some dark sedan's sitting right past the fuel canopy with its engine off.",
    options: [
      {
        id: "shopper_bye",
        label: "\"Thanks for telling me. Drive safe.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
  pump_attendant_intro: {
    id: "pump_attendant_intro",
    npcId: "pump_attendant",
    speaker: "Elena (Canopy Attendant)",
    text: "Pump #2 sensor keeps glitching and the pines look way too dark tonight. Don't forget to deadbolt the front glass doors once everyone leaves!",
    options: [
      {
        id: "pump_bye",
        label: "\"I'll lock up tight after 2 AM.\"",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
};

export function createInitialState(): GameState {
  return {
    phase: "title",
    clockSeconds: SHIFT_START_SECONDS, // 10:00:00 PM (start of 8-hour shift -> 06:00 AM)
    tasks: {
      talkedToMaya: false,
      fridgeRestocked: false,
      registerChecked: false,
      backDoorLocked: false,
      talkedToForeman: false,
      talkedToOldMan: false,
      hasSpareKey: false,
      hasGateCode: false,
      frontDoorLocked: false,
      scadaSolved: false,
      scadaWrongCount: 0,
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
    blackoutSurvivalRemaining: 32,
    stamina: 100,
    exhausted: false,
    chaseProgress: 0,
    chaseChaserGap: 14.5,
    strangerSuspicion: 0,
    dialogueNodeId: null,
    phoneOpen: false,
    scadaOpen: false,
    unreadCount: 1,
    phoneMessages: [
      {
        id: "msg-boss-1",
        sender: "Mgr. Miller",
        time: "10:00 PM",
        text: "8-Hour Graveyard Shift (10 PM–6 AM). Talk to Maya, restock fridge, check POS, lock breakroom, and inspect Line 3 Factory Foreman out back.",
        unread: true,
      },
    ],
    subtitle: null,
    endingId: null,
    endingReason: null,
  };
}

/** Formats seconds-since-midnight (can exceed 86400 across midnight) as HH:MM:SS AM/PM. */
export function formatClock(totalSeconds: number): string {
  const s = ((Math.floor(totalSeconds) % 86400) + 86400) % 86400;
  const h24 = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h12)}:${pad(mm)}:${pad(ss)} ${ampm}`;
}

export function getShiftProgress(clockSeconds: number): {
  hourNumber: number;
  elapsedHours: number;
  label: string;
  percent: number;
} {
  const clamped = Math.max(SHIFT_START_SECONDS, Math.min(SHIFT_END_SECONDS, clockSeconds));
  const elapsedHours = (clamped - SHIFT_START_SECONDS) / 3600;
  const hourNumber = Math.min(8, Math.floor(elapsedHours) + 1);
  const percent = Math.round((elapsedHours / 8) * 100);
  return {
    hourNumber,
    elapsedHours,
    label: `SHIFT HR ${hourNumber}/8`,
    percent,
  };
}

export function classifyShiftPace(clockSeconds: number): "SPEEDRUN (~3h Shift)" | "FULL 8H NIGHT SHIFT" {
  const elapsedHours = Math.max(0, (clockSeconds - SHIFT_START_SECONDS) / 3600);
  return elapsedHours <= 4.5 ? "SPEEDRUN (~3h Shift)" : "FULL 8H NIGHT SHIFT";
}

export function canUnlockBackGate(tasks: ShiftTasks): boolean {
  return tasks.hasSpareKey && tasks.hasGateCode;
}

export function canFlipFactoryOverride(tasks: ShiftTasks): boolean {
  return tasks.frontDoorLocked && tasks.scadaSolved;
}

export function getActiveObjective(state: GameState): string {
  switch (state.phase) {
    case "title":
      return "Begin 8-Hour Night Shift (10 PM – 6 AM) at Mile 47";
    case "mundane": {
      if (!state.tasks.talkedToMaya) return "Talk to Maya at the counter [E]";
      const pending: string[] = [];
      if (!state.tasks.fridgeRestocked) pending.push("Restock Drinks Fridge [E]");
      if (!state.tasks.registerChecked) pending.push("Check POS Register [E]");
      if (!state.tasks.backDoorLocked) pending.push("Lock Breakroom Back Exit [E]");
      if (!state.tasks.talkedToForeman) pending.push("Inspect Factory Line 3 & Talk to Foreman [E]");
      return pending.length > 0
        ? `Shift Prep: ${pending[0]} (Press [Tab] for 4-Ending Guide)`
        : "02:00 AM — Headlights outside! Return to the Store Counter.";
    }
    case "visitor":
      return state.dialogueNodeId
        ? "Speak with the visitor at the counter"
        : "Speak with the Stranger in green at the counter [E]";
    case "blackout": {
      if (!state.tasks.frontDoorLocked) {
        return canUnlockBackGate(state.tasks)
          ? "02:05 AM TRIP & BLACKOUT! Lock Front Door [E] — or bolt out Factory Loading Gate [E]!"
          : "02:05 AM LINE 3 TRIP & BLACKOUT! Lock Front Glass Store Door [E]!";
      }
      if (state.tasks.called911) {
        return !state.isHidden || !state.crouching
          ? `HIDE & CROUCH [C]! Police ETA ${Math.ceil(state.blackoutSurvivalRemaining)}s`
          : `STAY SILENT! Police arriving in ${Math.ceil(state.blackoutSurvivalRemaining)}s`;
      }
      if (!state.tasks.scadaSolved) {
        return canUnlockBackGate(state.tasks)
          ? "Branch: Diagnose Line 3 SCADA [E] in Factory OR Call 911 [P] OR Escape Loading Gate [E]"
          : "Go to Factory Shed -> Inspect SCADA PLC Terminal [E] (or Call 911 [P])";
      }
      return "Line 3 Root Cause PROVEN! Flip Factory Override [E] OR Call 911 [P] for Dawn Rescue!";
    }
    case "chase":
      return state.exhausted
        ? `EXHAUSTED — KEEP WEAVING UNTIL STAMINA RECOVERS! (${Math.round(state.chaseProgress * 100)}%)`
        : `05:45 AM — HOLD [SHIFT] & SPRINT THROUGH THE COLLAPSING CORRIDOR! (${Math.round(state.chaseProgress * 100)}%)`;
    case "survived":
      return "06:00 AM — Shift Completed. Tape Recovered.";
    case "caught":
      return "SIGNAL LOST — VHS TAPE CORRUPTED";
  }
}

export function allMundaneTasksDone(tasks: ShiftTasks): boolean {
  return (
    tasks.talkedToMaya &&
    tasks.fridgeRestocked &&
    tasks.registerChecked &&
    tasks.backDoorLocked &&
    tasks.talkedToForeman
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
  const finalClock =
    endingId === "survived_911"
      ? Math.max(state.clockSeconds, SHIFT_END_SECONDS) // 06:00 AM Dawn
      : state.clockSeconds;
  return {
    ...state,
    phase: isCaught ? "caught" : "survived",
    clockSeconds: finalClock,
    endingId,
    endingReason: reason,
    dialogueNodeId: null,
    phoneOpen: false,
    scadaOpen: false,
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
      return {
        ...state,
        phase: "chase",
        clockSeconds: Math.max(state.clockSeconds, 29 * 3600 + 45 * 60), // 05:45 AM
        flashlightOn: true,
        crouching: false,
        dialogueNodeId: null,
        phoneOpen: false,
        scadaOpen: false,
        noiseLevel,
        stalkerAlert: nextAlert,
        blackoutSurvivalRemaining: 0,
        stamina: 100,
        exhausted: false,
        chaseProgress: 0,
        chaseChaserGap: 14.5,
        subtitle:
          "05:45 AM — SERVICE CORRIDOR UNLOCKED! HOLD [SHIFT] & OUTRUN THE ENTITY TO DAWN!",
      };
    }
  }

  return {
    ...state,
    noiseLevel,
    stalkerAlert: Math.min(100, nextAlert),
    blackoutSurvivalRemaining: remaining,
    clockSeconds: state.clockSeconds + dt * 45,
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
  const safeIdx =
    ((Math.floor(index) % OBSTACLE_PATTERNS.length) + OBSTACLE_PATTERNS.length) %
    OBSTACLE_PATTERNS.length;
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
    clockSeconds: state.clockSeconds + Math.max(0, params.dt) * 20,
  };
}
