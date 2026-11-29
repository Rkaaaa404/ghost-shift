export type GamePhase =
  | "title"
  | "mundane"
  | "visitor"
  | "blackout"
  | "survived"
  | "caught";

export type EndingReason =
  | "survived_911"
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
}

export interface DialogueNode {
  id: string;
  speaker: string;
  text: string;
  options: DialogueOption[];
}

export interface ShiftTasks {
  fridgeRestocked: boolean;
  registerChecked: boolean;
  backDoorLocked: boolean;
  frontDoorLocked: boolean;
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
  blackoutSurvivalRemaining: number; // seconds until police arrive once 911 called
  strangerSuspicion: number;
  dialogueNodeId: string | null;
  phoneOpen: boolean;
  unreadCount: number;
  phoneMessages: PhoneMessage[];
  subtitle: string | null;
  endingReason: EndingReason | null;
}

export const DIALOGUE_TREE: Record<string, DialogueNode> = {
  intro: {
    id: "intro",
    speaker: "Stranger (Green Sweater)",
    text: "...You're working the graveyard shift alone? Quiet out here at Mile 47.",
    options: [
      {
        id: "polite",
        label: "\"Just covering till 6 AM. Need anything?\"",
        nextNodeId: "chips",
        suspicionDelta: 0,
      },
      {
        id: "guarded",
        label: "\"Cameras are recording. What do you want?\"",
        nextNodeId: "cameras",
        suspicionDelta: 1,
      },
    ],
  },
  chips: {
    id: "chips",
    speaker: "Stranger (Green Sweater)",
    text: "Just these chips. Funny... your back door by the pines was slightly cracked open when I drove past.",
    options: [
      {
        id: "check_later",
        label: "\"Thanks, I'll lock it up. That'll be $3.50.\"",
        nextNodeId: "depart",
        suspicionDelta: 0,
      },
      {
        id: "ask_car",
        label: "\"Why were you driving behind the store?\"",
        nextNodeId: "depart_cold",
        suspicionDelta: 1,
      },
    ],
  },
  cameras: {
    id: "cameras",
    speaker: "Stranger (Green Sweater)",
    text: "Relax, kid. Those old VHS cams don't work when the breaker trips anyway. Keep the change.",
    options: [
      {
        id: "finish_guarded",
        label: "\"Have a good night.\"",
        nextNodeId: "depart_cold",
        suspicionDelta: 1,
      },
    ],
  },
  depart: {
    id: "depart",
    speaker: "Stranger (Green Sweater)",
    text: "Stay safe in the dark, clerk. Don't forget to lock up.",
    options: [
      {
        id: "end_talk",
        label: "[Watch him leave]",
        nextNodeId: null,
        suspicionDelta: 0,
      },
    ],
  },
  depart_cold: {
    id: "depart_cold",
    speaker: "Stranger (Green Sweater)",
    text: "I'll be parked right outside if you change your mind about company.",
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
      fridgeRestocked: false,
      registerChecked: false,
      backDoorLocked: false,
      frontDoorLocked: false,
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
    blackoutSurvivalRemaining: 28,
    strangerSuspicion: 0,
    dialogueNodeId: null,
    phoneOpen: false,
    unreadCount: 1,
    phoneMessages: [
      {
        id: "msg-boss-1",
        sender: "Mgr. Miller",
        time: "01:44 AM",
        text: "Hey, thanks for covering Mile 47 tonight. Restock the drink fridge, count the register, and LOCK the back door. Weirdos out on Hwy 47 lately.",
        unread: true,
      },
    ],
    subtitle: null,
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
      const pending: string[] = [];
      if (!state.tasks.fridgeRestocked) pending.push("Restock Drinks Fridge [E]");
      if (!state.tasks.registerChecked) pending.push("Check POS Register [E]");
      if (!state.tasks.backDoorLocked) pending.push("Lock Back Storage Door [E]");
      return pending.length > 0
        ? `Shift Checklist: ${pending[0]}`
        : "Headlights outside... return to the counter.";
    }
    case "visitor":
      return state.dialogueNodeId
        ? "Speak with the customer at the counter"
        : "Check on the stranger at the counter [E]";
    case "blackout":
      if (!state.tasks.frontDoorLocked) {
        return "POWER CUT! Lock the Front Glass Door [E]!";
      }
      if (!state.tasks.called911) {
        return "Open Phone [Tab] and CALL 911 — stay quiet!";
      }
      if (!state.isHidden || !state.crouching) {
        return `HIDE behind counter/rack & CROUCH [C]! Police in ${Math.ceil(state.blackoutSurvivalRemaining)}s`;
      }
      return `DON'T MAKE A SOUND! Police arriving in ${Math.ceil(state.blackoutSurvivalRemaining)}s`;
    case "survived":
      return "You survived the Dead Hour at Mile 47.";
    case "caught":
      return "SIGNAL LOST — VHS TAPE CORRUPTED";
  }
}

export function allMundaneTasksDone(tasks: ShiftTasks): boolean {
  return tasks.fridgeRestocked && tasks.registerChecked && tasks.backDoorLocked;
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

export function stepBlackoutSurvival(
  state: GameState,
  dt: number,
  noiseLevel: number
): GameState {
  if (state.phase !== "blackout") return state;

  let nextAlert = state.stalkerAlert;
  const exposed = !state.isHidden || !state.crouching;

  // Noise above threshold or being exposed while stalker is sweeping raises alert
  if (noiseLevel > 52) {
    nextAlert += (noiseLevel - 45) * 0.85 * dt;
  } else if (exposed && state.tasks.called911 && state.stalkerDistance < 10) {
    nextAlert += 26 * dt;
  } else {
    nextAlert = Math.max(0, nextAlert - 14 * dt);
  }

  if (nextAlert >= 100) {
    return {
      ...state,
      noiseLevel,
      stalkerAlert: 100,
      phase: "caught",
      endingReason: noiseLevel > 52 ? "caught_noise" : "caught_exposed",
    };
  }

  let remaining = state.blackoutSurvivalRemaining;
  if (state.tasks.called911) {
    remaining = Math.max(0, remaining - dt);
    if (remaining <= 0) {
      return {
        ...state,
        noiseLevel,
        stalkerAlert: nextAlert,
        blackoutSurvivalRemaining: 0,
        phase: "survived",
        endingReason: "survived_911",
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
