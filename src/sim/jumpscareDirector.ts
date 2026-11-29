export type JumpscareId =
  | "fridge_reflection"
  | "window_tap"
  | "restroom_peek"
  | "trucker_turn"
  | "hallway_shadow"
  | "blackout_ambush"
  | "hallway_jumpsuit";

export type JumpscareTriggerEvent =
  | "fridge_close"
  | "register_checked"
  | "enter_hallway"
  | "near_booth"
  | "pickup_key"
  | "blackout_sweep"
  | "chase_lunge";

export interface JumpscareScenario {
  id: JumpscareId;
  trigger: JumpscareTriggerEvent;
  probability: number; // 0..1
  durationMs: number;
  cooldownSec: number;
  caption: string;
  soundKind: "stinger" | "knock" | "creak" | "shriek";
  apparitionPos: "front_face" | "window" | "hallway_door" | "booth" | "back_door";
  ghostImage:
    | "/assets/ghost_cracked.png"
    | "/assets/ghost_void.png"
    | "/assets/ghost_stalker.png"
    | "/assets/ghost_jumpsuit.png"
    | "/assets/ghost_jumpsuit_face.png";
}

export const JUMPSCARE_SCENARIOS: Record<JumpscareId, JumpscareScenario> = {
  fridge_reflection: {
    id: "fridge_reflection",
    trigger: "fridge_close",
    probability: 0.55,
    durationMs: 1150,
    cooldownSec: 16,
    caption: "...Did someone just stand behind the fridge glass?",
    soundKind: "stinger",
    apparitionPos: "front_face",
    ghostImage: "/assets/ghost_stalker.png",
  },
  window_tap: {
    id: "window_tap",
    trigger: "register_checked",
    probability: 0.5,
    durationMs: 1400,
    cooldownSec: 18,
    caption: "*THUD THUD THUD* — Something tapped the front window!",
    soundKind: "knock",
    apparitionPos: "window",
    ghostImage: "/assets/ghost_void.png",
  },
  restroom_peek: {
    id: "restroom_peek",
    trigger: "enter_hallway",
    probability: 0.6,
    durationMs: 1300,
    cooldownSec: 18,
    caption: "A pale figure peeks out of the restroom doorway and slams it shut!",
    soundKind: "creak",
    apparitionPos: "hallway_door",
    ghostImage: "/assets/ghost_cracked.png",
  },
  trucker_turn: {
    id: "trucker_turn",
    trigger: "near_booth",
    probability: 0.45,
    durationMs: 1200,
    cooldownSec: 20,
    caption: "The diner light flickers — his eyes locked right onto yours!",
    soundKind: "stinger",
    apparitionPos: "booth",
    ghostImage: "/assets/ghost_cracked.png",
  },
  hallway_shadow: {
    id: "hallway_shadow",
    trigger: "pickup_key",
    probability: 0.65,
    durationMs: 1250,
    cooldownSec: 15,
    caption: "A shadow bolts past the breakroom back door!",
    soundKind: "creak",
    apparitionPos: "back_door",
    ghostImage: "/assets/ghost_void.png",
  },
  blackout_ambush: {
    id: "blackout_ambush",
    trigger: "blackout_sweep",
    probability: 0.5,
    durationMs: 1100,
    cooldownSec: 22,
    caption: "HE LUNGE-CHECKED YOUR AISLE! STAY STILL!",
    soundKind: "shriek",
    apparitionPos: "front_face",
    ghostImage: "/assets/ghost_cracked.png",
  },
  hallway_jumpsuit: {
    id: "hallway_jumpsuit",
    trigger: "chase_lunge",
    probability: 0.85,
    durationMs: 1150,
    cooldownSec: 8,
    caption: "SHE'S RIGHT BEHIND YOU — HOLD [SHIFT] AND DON'T LOOK BACK!",
    soundKind: "shriek",
    apparitionPos: "front_face",
    ghostImage: "/assets/ghost_jumpsuit.png",
  },
};

export interface DirectorState {
  lastJumpscareAtSec: number;
  triggeredIds: JumpscareId[];
  activeJumpscare: JumpscareScenario | null;
  activeUntilMs: number;
}

export function createDirectorState(): DirectorState {
  return {
    lastJumpscareAtSec: -999,
    triggeredIds: [],
    activeJumpscare: null,
    activeUntilMs: 0,
  };
}

/**
 * Evaluates whether a sudden NPC jumpscare scenario triggers on a gameplay event,
 * respecting per-scenario probability, cooldown, and one-shot / repeat guard.
 */
export function rollJumpscareForEvent(
  director: DirectorState,
  event: JumpscareTriggerEvent,
  nowSec: number,
  nowMs: number,
  rng: () => number = Math.random
): DirectorState {
  if (director.activeJumpscare && nowMs < director.activeUntilMs) {
    return director;
  }

  const candidate = Object.values(JUMPSCARE_SCENARIOS).find(
    (s) => s.trigger === event && !director.triggeredIds.includes(s.id)
  );
  if (!candidate) return director;

  if (nowSec - director.lastJumpscareAtSec < candidate.cooldownSec) {
    return director;
  }

  if (rng() > candidate.probability) {
    return director;
  }

  return {
    lastJumpscareAtSec: nowSec,
    triggeredIds: [...director.triggeredIds, candidate.id],
    activeJumpscare: candidate,
    activeUntilMs: nowMs + candidate.durationMs,
  };
}
