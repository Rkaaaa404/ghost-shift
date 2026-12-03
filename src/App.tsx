import { useCallback, useEffect, useRef, useState } from "react";
import { MicStealthSensor } from "./audio/micSensor";
import { soundEngine } from "./audio/soundEngine";
import { GHOST_IMAGE_SIZE, GHOST_IMAGE_URLS, preloadGhostImages } from "./scene/jumpscarePreload";
import { WorldCanvas, type InteractTarget } from "./scene/WorldCanvas";
import { GateKeypadModal } from "./ui/GateKeypadModal";
import { ScadaTerminalModal } from "./ui/ScadaTerminalModal";
import {
  appendGateCodeSms,
  evaluateGateKeypad,
  keypadNoiseFloor,
  KEYPAD_ERROR_TEXT,
  KEYPAD_INSPECT_TEXT,
  KEYPAD_NOISE_LEVEL,
  KEYPAD_NOISE_MS,
  KEYPAD_PHASES,
  type KeypadOutcome,
} from "./sim/gateKeypad";
import {
  allMundaneTasksDone,
  canFlipFactoryOverride,
  classifyShiftPace,
  computeNoiseLevel,
  createInitialState,
  DIALOGUE_TREE,
  formatClock,
  GATE_PADLOCK_CODE,
  getActiveObjective,
  getShiftProgress,
  stepBlackoutSurvival,
  stepChaseSequence,
  stepStamina,
  triggerEnding,
  type DialogueOption,
  type EndingId,
  type GameState,
} from "./sim/gameState";
import {
  bearingTo,
  classifyPrompt,
  formatGoalStrip,
  getObjectiveGuide,
  PROMPT_TAG_TEXT,
} from "./sim/objectiveGuide";
import {
  createDirectorState,
  JUMPSCARE_SCENARIOS,
  rollJumpscareForEvent,
  type DirectorState,
  type JumpscareTriggerEvent,
} from "./sim/jumpscareDirector";

const ENDING_COPY: Record<
  EndingId,
  { badge: string; title: string; desc: string }
> = {
  survived_911: {
    badge: "ENDING 1 / 4 • POLICE RESCUE",
    title: "YOU SURVIVED MILE 47",
    desc: "State troopers arrived at 02:18 AM. The sedan sped off down Highway 47, leaving only muddy boot prints outside the breakroom.",
  },
  escaped_backdoor: {
    badge: "ENDING 2 / 4 • INTO THE PINES",
    title: "ESCAPED THROUGH THE BACK EXIT",
    desc: "Using Maya's spare key from the breakroom table, you slipped out the rear exit into the pines and flagged down a passing semi-truck.",
  },
  hero_breaker: {
    badge: "ENDING 3 / 4 • FLOODLIGHTS ON",
    title: "LINE 3 OVERRIDE & ALARM TRIGGERED",
    desc: "With the front glass locked and Line 3 SCADA solved, you threw the Factory Floodlight Override Breaker. Canopy floodlights and the store siren drove the stalker back into the night.",
  },
  caught_stalker: {
    badge: "ENDING 4 / 4 • SIGNAL LOST",
    title: "HE FOUND YOU IN THE DARK",
    desc: "The VHS camcorder cuts to static. Footsteps stopped right beside your hiding spot.",
  },
};

export function App() {
  const [state, setState] = useState<GameState>(() => {
    const base = createInitialState();
    const mode =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("autostart")
        : null;
    if (mode === "1" || mode === "mundane") {
      return { ...base, phase: "mundane", flashlightOn: false };
    }
    if (mode === "visitor") {
      return {
        ...base,
        phase: "visitor",
        clockSeconds: 26 * 3600, // 02:00:00 AM
        tasks: {
          ...base.tasks,
          talkedToMaya: true,
          fridgeRestocked: true,
          registerChecked: true,
          backDoorLocked: true,
          talkedToForeman: true,
        },
        subtitle: 'Stranger: "Line 3 out back sounds ready to tear itself apart..."',
      };
    }
    if (mode === "blackout") {
      return {
        ...base,
        phase: "blackout",
        clockSeconds: 26 * 3600 + 5 * 60, // 02:05:00 AM
        flashlightOn: true,
        tasks: {
          ...base.tasks,
          talkedToMaya: true,
          fridgeRestocked: true,
          registerChecked: true,
          backDoorLocked: true,
          talkedToForeman: true,
        },
        phoneOpen:
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("phone") === "1",
        scadaOpen:
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("scada") === "1",
        subtitle: "02:05 AM LINE 3 TRIP & BLACKOUT! Lock Front Glass Store Door [E]!",
      };
    }
    if (mode === "chase") {
      return {
        ...base,
        phase: "chase",
        clockSeconds: 29 * 3600 + 45 * 60, // 05:45:00 AM
        flashlightOn: true,
        stamina: 100,
        exhausted: false,
        chaseProgress: 0,
        chaseChaserGap: 14.5,
        tasks: {
          ...base.tasks,
          talkedToMaya: true,
          fridgeRestocked: true,
          registerChecked: true,
          backDoorLocked: true,
          talkedToForeman: true,
          scadaSolved: true,
          frontDoorLocked: true,
          called911: true,
        },
        subtitle:
          "05:45 AM — POLICE AT THE SERVICE EXIT! HOLD [SHIFT] TO SPRINT DOWN THE COLLAPSING CORRIDOR!",
      };
    }
    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("phone") === "1"
    ) {
      return { ...base, phase: "mundane", phoneOpen: true };
    }
    return base;
  });

  const [checklistOpen, setChecklistOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("checklist") === "1";
  });
  const [interactTarget, setInteractTarget] = useState<InteractTarget>(null);
  const [interactLabel, setInteractLabel] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [director, setDirector] = useState<DirectorState>(() => {
    const base = createDirectorState();
    if (typeof window !== "undefined") {
      const jsParam = new URLSearchParams(window.location.search).get("jumpscare");
      if (jsParam) {
        const scenario =
          jsParam === "jumpsuit"
            ? JUMPSCARE_SCENARIOS.hallway_jumpsuit
            : jsParam === "void"
            ? JUMPSCARE_SCENARIOS.window_tap
            : jsParam === "stalker"
            ? JUMPSCARE_SCENARIOS.fridge_reflection
            : JUMPSCARE_SCENARIOS.blackout_ambush;
        return {
          lastJumpscareAtSec: 0,
          triggeredIds: [scenario.id],
          activeJumpscare: scenario,
          activeUntilMs: Date.now() + 3_600_000,
        };
      }
    }
    return base;
  });

  const cctvFeedRef = useRef(0);
  const scareTimersRef = useRef<number[]>([]);
  const micRef = useRef<MicStealthSensor | null>(null);
  const [gateKeypadOpen, setGateKeypadOpen] = useState(false);
  const gateKeypadOpenRef = useRef(false);
  const keypadNoiseUntilRef = useRef(0);
  const phaseRef = useRef(state.phase);
  useEffect(() => {
    gateKeypadOpenRef.current = gateKeypadOpen;
  }, [gateKeypadOpen]);
  useEffect(() => {
    phaseRef.current = state.phase;
    if (!KEYPAD_PHASES.includes(state.phase)) setGateKeypadOpen(false);
  }, [state.phase]);
  const clockRef = useRef(state.clockSeconds);
  clockRef.current = state.clockSeconds;
  const motionRef = useRef({
    isMoving: false,
    isSprinting: false,
    wantsSprint: false,
    isHidden: false,
  } as {
    isMoving: boolean;
    isSprinting: boolean;
    wantsSprint: boolean;
    isHidden: boolean;
    x?: number;
    z?: number;
    yaw?: number;
  });
  const chaseRef = useRef({ playerZ: -0.5, chaserZ: 14.0 });

  const triggerJumpscareEvent = useCallback((ev: JumpscareTriggerEvent) => {
    const nowMs = Date.now();
    setDirector((prev) => {
      const next = rollJumpscareForEvent(prev, ev, clockRef.current, nowMs);
      if (next.activeJumpscare && next !== prev) {
        soundEngine.playJumpscare(next.activeJumpscare.soundKind);
        setState((s) => ({
          ...s,
          subtitle: next.activeJumpscare?.caption ?? s.subtitle,
        }));
      }
      return next;
    });
  }, []);

  const scheduleJumpscare = useCallback(
    (ev: JumpscareTriggerEvent, delayMs: number) => {
      if (typeof window === "undefined") return;
      const id = window.setTimeout(() => {
        scareTimersRef.current = scareTimersRef.current.filter((t) => t !== id);
        triggerJumpscareEvent(ev);
      }, delayMs);
      scareTimersRef.current.push(id);
    },
    [triggerJumpscareEvent]
  );

  const clearScheduledJumpscares = useCallback(() => {
    if (typeof window === "undefined") return;
    for (const id of scareTimersRef.current) {
      window.clearTimeout(id);
    }
    scareTimersRef.current = [];
  }, []);

  const startShift = useCallback(() => {
    clearScheduledJumpscares();
    soundEngine.unlockFromGesture();
    soundEngine.stopChaseBgm();
    soundEngine.startAmbientHum();
    soundEngine.startCalmTheme();
    soundEngine.playClick(320);
    setDirector(createDirectorState());
    setChecklistOpen(false);
    setState(() => ({
      ...createInitialState(),
      phase: "mundane",
      subtitle:
        "10:00 PM (Hour 1/8) — Press [Tab] for Shift Checklist & 4-Ending Tree. Talk to Maya [E] first.",
    }));
  }, [clearScheduledJumpscares]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const toggleMic = useCallback(async () => {
    if (!micRef.current) {
      micRef.current = new MicStealthSensor();
    }
    if (state.micEnabled) {
      micRef.current.stop();
      setState((prev) => ({ ...prev, micEnabled: false }));
    } else {
      const ok = await micRef.current.start();
      setState((prev) => ({
        ...prev,
        micEnabled: ok,
        subtitle: ok
          ? "Microphone Stealth Sensor ACTIVE — stay quiet when hiding!"
          : "Microphone permission unavailable — using movement noise fallback.",
      }));
    }
  }, [state.micEnabled]);

  const handleTargetChange = useCallback(
    (target: InteractTarget, label: string | null) => {
      setInteractTarget(target);
      setInteractLabel(label);
    },
    []
  );

  const handleMotionSample = useCallback(
    (sample: {
      isMoving: boolean;
      isSprinting: boolean;
      wantsSprint: boolean;
      isHidden: boolean;
      x?: number;
      z?: number;
      yaw?: number;
    }) => {
      motionRef.current = sample;
    },
    []
  );

  const handleChaseSample = useCallback(
    (sample: { playerZ: number; chaserZ: number; dt: number }) => {
      chaseRef.current = { playerZ: sample.playerZ, chaserZ: sample.chaserZ };
    },
    []
  );

  const handleInteract = useCallback(
    (target: InteractTarget) => {
      if (!target) return;
      if (target === "back_gate") {
        if (!KEYPAD_PHASES.includes(phaseRef.current)) return;
        soundEngine.playClick(300);
        document.exitPointerLock?.();
        setGateKeypadOpen(true);
        return;
      }
      setState((prev) => {
        if (
          prev.phase === "title" ||
          prev.phase === "survived" ||
          prev.phase === "caught"
        ) {
          return prev;
        }

        if (target === "maya" && !prev.tasks.talkedToMaya && !prev.dialogueNodeId) {
          soundEngine.playClick(460);
          document.exitPointerLock?.();
          return { ...prev, dialogueNodeId: "maya_intro" };
        }

        if (
          target === "foreman" &&
          !prev.tasks.talkedToForeman &&
          !prev.dialogueNodeId
        ) {
          soundEngine.playClick(430);
          document.exitPointerLock?.();
          return { ...prev, dialogueNodeId: "foreman_intro" };
        }

        if (
          target === "oldman" &&
          !prev.tasks.talkedToOldMan &&
          !prev.dialogueNodeId
        ) {
          soundEngine.playClick(420);
          document.exitPointerLock?.();
          return { ...prev, dialogueNodeId: "oldman_intro" };
        }

        if (
          target === "stranger" &&
          prev.phase === "visitor" &&
          !prev.dialogueNodeId
        ) {
          soundEngine.playClick(440);
          document.exitPointerLock?.();
          return { ...prev, dialogueNodeId: "stranger_intro" };
        }

        if (target === "scada") {
          soundEngine.playPhonePing();
          document.exitPointerLock?.();
          return { ...prev, scadaOpen: true, phoneOpen: false };
        }

        if (target === "spare_key" && !prev.tasks.hasSpareKey) {
          soundEngine.playClick(760);
          scheduleJumpscare("pickup_key", 250);
          return {
            ...prev,
            tasks: { ...prev.tasks, hasSpareKey: true },
            subtitle:
              "Picked up Rear Gate Spare Key! Learn the 4-digit padlock code from Arthur or Ray.",
          };
        }

        if (
          target === "factory_override" &&
          prev.phase === "blackout" &&
          !prev.tasks.breakerRestored
        ) {
          if (!canFlipFactoryOverride(prev.tasks)) {
            soundEngine.playClick(160);
            return {
              ...prev,
              subtitle: !prev.tasks.frontDoorLocked
                ? "Lock the Front Glass Store Door [E] first!"
                : "Interlock Locked! Prove Line 3 root cause on the SCADA Terminal [E] first!",
            };
          }
          soundEngine.playSiren();
          soundEngine.stopChaseBgm();
          return triggerEnding(
            {
              ...prev,
              clockSeconds: Math.max(prev.clockSeconds, 28 * 3600 + 30 * 60),
              tasks: { ...prev.tasks, breakerRestored: true },
            },
            "hero_breaker",
            "hero_breaker"
          );
        }

        if (target === "breaker") {
          soundEngine.playClick(180);
          return {
            ...prev,
            subtitle:
              "Sub-panel dead. Diagnose Line 3 SCADA & flip Factory Override in the Factory Shed!",
          };
        }

        if (target === "fridge") {
          const nextOpen = !prev.fridgeOpen;
          soundEngine.playDoorOpenClose();
          if (!nextOpen) {
            scheduleJumpscare("fridge_close", 180);
          }
          return {
            ...prev,
            fridgeOpen: nextOpen,
            clockSeconds: prev.clockSeconds + 1800,
            tasks: { ...prev.tasks, fridgeRestocked: true },
            subtitle: nextOpen
              ? "Drink fridge opened. Cold air hits your face..."
              : "Drink fridge restocked and shut.",
          };
        }

        if (target === "register") {
          soundEngine.playClick(620);
          scheduleJumpscare("register_checked", 450);
          return {
            ...prev,
            clockSeconds: prev.clockSeconds + 1800,
            tasks: { ...prev.tasks, registerChecked: true },
            subtitle: "POS Register balanced: $142.50 in drawer.",
          };
        }

        if (target === "back_door") {
          soundEngine.playDoorOpenClose();
          if (prev.tasks.backDoorLocked) return prev;
          return {
            ...prev,
            clockSeconds: prev.clockSeconds + 1800,
            tasks: { ...prev.tasks, backDoorLocked: true },
            subtitle: "Breakroom back exit deadbolt locked. Enter Factory Line 3 through the west door!",
          };
        }

        if (target === "front_door") {
          soundEngine.playDoorOpenClose();
          if (prev.tasks.frontDoorLocked) return prev;
          return {
            ...prev,
            tasks: { ...prev.tasks, frontDoorLocked: true },
            subtitle:
              prev.phase === "blackout"
                ? "Front glass door deadbolted! Now choose: Factory SCADA [E], Call 911 [P], or Loading Gate [E]."
                : "Front door locked.",
          };
        }

        // --- RICH WORLD PROP & AMBIENT NPC INTERACTIONS ---
        if (
          (target === "trucker" ||
            target === "booth_guest" ||
            target === "patron" ||
            target === "cook" ||
            target === "shopper" ||
            target === "pump_attendant") &&
          !prev.dialogueNodeId
        ) {
          soundEngine.playClick(450);
          document.exitPointerLock?.();
          return { ...prev, dialogueNodeId: `${target}_intro` };
        }

        if (target === "cctv") {
          soundEngine.playClick(540);
          cctvFeedRef.current = (cctvFeedRef.current + 1) % 3;
          const feeds = [
            "CCTV CAM-01 (STOREFRONT): Fluorescent flicker normal. Front entrance clear.",
            "CCTV CAM-02 (PINE TREE LINE): Wait... is someone standing near the loading gate?",
            "CCTV CAM-03 (LINE 3 FACTORY): Conveyor belt vibration elevated near guide rail!",
          ];
          if (cctvFeedRef.current === 1 && prev.phase !== "mundane") {
            scheduleJumpscare("register_checked", 350);
          }
          return { ...prev, subtitle: feeds[cctvFeedRef.current] };
        }

        if (target === "radio") {
          const on = soundEngine.toggleRadioStatic();
          return {
            ...prev,
            subtitle: on
              ? "Boombox crackles: '...advisory on Highway 47 near Mile 47, keep doors locked...'"
              : "Counter radio switched off.",
          };
        }

        if (target === "coffee") {
          soundEngine.playCoffeePour();
          return {
            ...prev,
            stamina: 100,
            exhausted: false,
            subtitle: "Poured hot black coffee — hands steady (+100% Sprint Stamina).",
          };
        }

        if (target === "clipboard") {
          soundEngine.playClick(610);
          return {
            ...prev,
            tasks: { ...prev.tasks, hasGateCode: true },
            subtitle:
              "Foreman Clipboard: 'Belt rattle near guide rail — check 40003 RPM. Rear Loading Gate Code: 4703.'",
          };
        }

        if (target === "jammed_crate") {
          soundEngine.playCrashThud();
          return {
            ...prev,
            subtitle:
              "Wooden crate & scrap bar wedged hard against the Line 3 guide rail! Matches 01:56:10 jam.",
          };
        }

        if (target === "motor_housing") {
          soundEngine.playClick(260);
          return {
            ...prev,
            subtitle:
              "Drive Motor casing is scalding hot (118°C)! It stalled AFTER the conveyor jammed—not root cause.",
          };
        }

        if (target === "mirror") {
          soundEngine.playClick(300);
          scheduleJumpscare("enter_hallway", 220);
          return {
            ...prev,
            subtitle:
              "You stare into the cracked restroom mirror... something shifted behind your shoulder!",
          };
        }

        if (target === "snack_aisle") {
          soundEngine.playClick(490);
          return {
            ...prev,
            subtitle:
              "Straightened the chips rack. Wait—there's a coarse green sweater thread snagged on the shelf.",
          };
        }

        if (target === "sedan") {
          soundEngine.playClick(240);
          return {
            ...prev,
            subtitle:
              "Dark sedan hood is still warm... driver seat is empty, glovebox pried open.",
          };
        }

        if (target === "fuel_pump") {
          soundEngine.playClick(410);
          return {
            ...prev,
            subtitle:
              "Highway Fuel Pump #1 meter idle ($0.00). Pine trees rustle just beyond the canopy.",
          };
        }

        return prev;
      });
    },
    [scheduleJumpscare]
  );

  const playKeypadDigit = useCallback(() => soundEngine.playKeypadBeep("digit"), []);

  const handleGateKeypadSubmit = useCallback(
    (entry: string): KeypadOutcome => {
      const outcome = evaluateGateKeypad(entry, state.tasks, state.phase);
      if (outcome.kind === "unlock") {
        soundEngine.playKeypadBeep("ok");
        soundEngine.playDoorOpenClose();
        soundEngine.stopChaseBgm();
        setGateKeypadOpen(false);
        setState((prev) =>
          evaluateGateKeypad(entry, prev.tasks, prev.phase).kind === "unlock"
            ? triggerEnding(
                { ...prev, clockSeconds: Math.max(prev.clockSeconds, 25 * 3600) },
                "escaped_backdoor",
                "escaped_backdoor"
              )
            : prev
        );
      } else if (outcome.kind === "not_emergency") {
        soundEngine.playKeypadBeep("ok");
        setState((prev) => ({ ...prev, subtitle: KEYPAD_INSPECT_TEXT }));
      } else if (outcome.kind === "rejected") {
        soundEngine.playKeypadBeep("err");
        keypadNoiseUntilRef.current = Date.now() + KEYPAD_NOISE_MS;
        setState((prev) => ({
          ...prev,
          noiseLevel: Math.max(prev.noiseLevel, KEYPAD_NOISE_LEVEL),
          subtitle: KEYPAD_ERROR_TEXT,
        }));
      }
      return outcome;
    },
    [state.tasks, state.phase]
  );

  const handleDialogueOption = useCallback((opt: DialogueOption) => {
    soundEngine.playClick(460);
    const resolve = (prev: GameState): GameState => {
      const node = prev.dialogueNodeId ? DIALOGUE_TREE[prev.dialogueNodeId] : null;
      const nextSuspicion = prev.strangerSuspicion + opt.suspicionDelta;

      const grantCode = opt.grantGateCode ? true : prev.tasks.hasGateCode;

      if (opt.nextNodeId === null) {
        if (node?.npcId === "maya") {
          return {
            ...prev,
            dialogueNodeId: null,
            clockSeconds: prev.clockSeconds + 1800,
            tasks: { ...prev.tasks, talkedToMaya: true, hasGateCode: grantCode },
            subtitle:
              "Maya headed out. Finish store chores & inspect Line 3 Factory Foreman out back [Tab].",
          };
        }
        if (node?.npcId === "foreman") {
          return {
            ...prev,
            dialogueNodeId: null,
            clockSeconds: prev.clockSeconds + 2400,
            tasks: { ...prev.tasks, talkedToForeman: true, hasGateCode: grantCode },
            subtitle: grantCode
              ? "Ray shared Gate Code 4703 and warned about Line 3 SCADA! Head back to counter."
              : "Ray briefed you on Line 3 PLC Modbus registers and headed out.",
          };
        }
        if (node?.npcId === "oldman") {
          return {
            ...prev,
            dialogueNodeId: null,
            tasks: { ...prev.tasks, talkedToOldMan: true, hasGateCode: grantCode },
            subtitle: "Arthur warned you about the dark sedan and shared Loading Gate Code 4703.",
          };
        }
        if (node?.npcId === "stranger") {
          return {
            ...prev,
            dialogueNodeId: null,
            strangerSuspicion: nextSuspicion,
            subtitle:
              "He walked out toward his sedan... wait—Line 3 motor relay is screaming!",
          };
        }
        return {
          ...prev,
          dialogueNodeId: null,
          tasks: { ...prev.tasks, hasGateCode: grantCode },
          strangerSuspicion: nextSuspicion,
        };
      }

      return {
        ...prev,
        dialogueNodeId: opt.nextNodeId,
        tasks: { ...prev.tasks, hasGateCode: grantCode },
        strangerSuspicion: nextSuspicion,
      };
    };
    const learnsCode = Boolean(opt.grantGateCode) && !state.tasks.hasGateCode;
    setState((prev) => {
      const node = prev.dialogueNodeId ? DIALOGUE_TREE[prev.dialogueNodeId] : null;
      return appendGateCodeSms(prev, resolve(prev), node?.npcId ?? null);
    });
    if (learnsCode) soundEngine.playPhonePing();
  }, [state.tasks.hasGateCode]);

  const handleCall911 = useCallback(() => {
    soundEngine.playPhonePing();
    setState((prev) => {
      if (prev.tasks.called911) return prev;
      return {
        ...prev,
        phoneOpen: false,
        tasks: { ...prev.tasks, called911: true },
        phoneMessages: [
          ...prev.phoneMessages,
          {
            id: "msg-911",
            sender: "911 Dispatch",
            time: formatClock(prev.clockSeconds),
            text: "Unit 14 is en route to Mile 47 (ETA 25s). Stay out of sight and DO NOT MAKE A SOUND.",
            unread: false,
          },
        ],
        subtitle:
          "911 Dispatched! Crouch [C] behind the counter or snack rack and stay SILENT!",
      };
    });
  }, []);

  // Keyboard shortcuts: F (Flashlight), C (Crouch), M (Mute), Tab (Checklist), P (Phone)
  useEffect(() => {
    void preloadGhostImages();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        if (e.code === "Escape") {
          target.blur();
          setState((prev) => ({ ...prev, scadaOpen: false }));
        }
        return;
      }

      if (gateKeypadOpenRef.current && e.code !== "Escape" && e.code !== "KeyM") return;

      if (e.code === "KeyF") {
        soundEngine.playClick(580);
        setState((prev) => ({ ...prev, flashlightOn: !prev.flashlightOn }));
      } else if (e.code === "KeyC") {
        setState((prev) => ({ ...prev, crouching: !prev.crouching }));
      } else if (e.code === "KeyM") {
        toggleMute();
      } else if (e.code === "Escape") {
        setGateKeypadOpen(false);
        setChecklistOpen(false);
        setState((prev) => ({
          ...prev,
          phoneOpen: false,
          scadaOpen: false,
          dialogueNodeId:
            prev.dialogueNodeId && !prev.dialogueNodeId.startsWith("stranger")
              ? null
              : prev.dialogueNodeId,
        }));
      } else if (e.code === "Tab") {
        e.preventDefault();
        soundEngine.playClick(380);
        setChecklistOpen((open) => {
          const next = !open;
          if (next) document.exitPointerLock?.();
          return next;
        });
      } else if (e.code === "KeyP") {
        e.preventDefault();
        soundEngine.playPhonePing();
        setChecklistOpen(false);
        setState((prev) => {
          const opening = !prev.phoneOpen;
          if (opening) document.exitPointerLock?.();
          return {
            ...prev,
            phoneOpen: opening,
            unreadCount: opening ? 0 : prev.unreadCount,
            phoneMessages: opening
              ? prev.phoneMessages.map((m) => ({ ...m, unread: false }))
              : prev.phoneMessages,
          };
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleMute]);

  useEffect(() => {
    const interval = setInterval(() => {
      const nowMs = Date.now();
      setDirector((d) =>
        d.activeJumpscare && nowMs >= d.activeUntilMs
          ? { ...d, activeJumpscare: null }
          : d
      );
      setState((prev) => {
        if (
          prev.phase === "title" ||
          prev.phase === "survived" ||
          prev.phase === "caught"
        ) {
          return prev;
        }

        if (prev.phase === "mundane" && allMundaneTasksDone(prev.tasks)) {
          soundEngine.playDoorChime();
          soundEngine.playDoorOpenClose();
          soundEngine.playPhonePing();
          return {
            ...prev,
            phase: "visitor",
            clockSeconds: 26 * 3600, // 02:00:00 AM (Hour 5/8)
            unreadCount: prev.unreadCount + 1,
            phoneMessages: [
              ...prev.phoneMessages,
              {
                id: "msg-maya-1",
                sender: "Maya",
                time: "02:00 AM",
                text: "Hey u okay?? Police scanner just mentioned a guy in a green striped sweater prowling Hwy 47 rest stops.",
                unread: true,
              },
            ],
            subtitle:
              "02:00 AM — Door chime rings... A man in a green striped sweater walks toward the counter.",
          };
        }

        if (
          prev.phase === "visitor" &&
          prev.dialogueNodeId === null &&
          prev.subtitle?.includes("motor relay is screaming")
        ) {
          soundEngine.playPowerCut();
          soundEngine.startChaseBgm();
          return {
            ...prev,
            phase: "blackout",
            clockSeconds: 26 * 3600 + 5 * 60, // 02:05:00 AM
            flashlightOn: true,
            subtitle:
              "02:05 AM LINE 3 TRIP & BLACKOUT! Lock Front Door [E], then inspect SCADA [E] in Factory!",
          };
        }

        const micDb =
          prev.micEnabled && micRef.current
            ? micRef.current.sampleNormalized()
            : 0;
        const noise = Math.max(computeNoiseLevel({
          micDbNormalized: micDb,
          isMoving: motionRef.current.isMoving,
          isSprinting: motionRef.current.isSprinting,
          isCrouching: prev.crouching,
          micEnabled: prev.micEnabled,
        }), keypadNoiseFloor(nowMs, keypadNoiseUntilRef.current));

        const stam = stepStamina({
          stamina: prev.stamina,
          exhausted: prev.exhausted,
          wantsSprint: motionRef.current.wantsSprint,
          isMoving: motionRef.current.isMoving,
          dt: 0.1,
        });

        const baseWithStamina: GameState = {
          ...prev,
          stamina: stam.stamina,
          exhausted: stam.exhausted,
        };

        const modalPaused =
          baseWithStamina.phoneOpen ||
          baseWithStamina.scadaOpen ||
          baseWithStamina.dialogueNodeId !== null;

        if (baseWithStamina.phase === "blackout") {
          if (modalPaused) {
            return baseWithStamina;
          }
          if (Math.random() < 0.025) {
            triggerJumpscareEvent("blackout_sweep");
          }
          const next = stepBlackoutSurvival(
            { ...baseWithStamina, isHidden: motionRef.current.isHidden },
            0.1,
            noise
          );
          if (next.phase === "chase") {
            soundEngine.playJumpscare("shriek");
          } else if (next.phase === "survived") {
            soundEngine.playSiren();
          } else if (next.phase === "caught") {
            soundEngine.playJumpscare("shriek");
          }
          return next;
        }

        if (baseWithStamina.phase === "chase") {
          const next = stepChaseSequence(baseWithStamina, {
            playerZ: chaseRef.current.playerZ,
            chaserZ: chaseRef.current.chaserZ,
            dt: 0.1,
          });
          if (next.phase === "survived") {
            soundEngine.playSiren();
          } else if (next.phase === "caught") {
            soundEngine.playJumpscare("shriek");
          }
          return next;
        }

        return {
          ...baseWithStamina,
          noiseLevel: noise,
          isHidden: motionRef.current.isHidden,
          clockSeconds: prev.clockSeconds + 0.1,
        };
      });
    }, 100);

    return () => clearInterval(interval);
  }, [triggerJumpscareEvent]);

  useEffect(() => {
    if (muted) {
      soundEngine.stopAll();
      return;
    }
    if (state.phase === "mundane" || state.phase === "visitor") {
      soundEngine.stopChaseBgm();
      soundEngine.startAmbientHum();
      soundEngine.startCalmTheme();
    } else if (state.phase === "blackout" || state.phase === "chase") {
      soundEngine.startChaseBgm();
    } else {
      soundEngine.stopAll();
    }
  }, [state.phase, muted]);

  useEffect(() => {
    return () => {
      clearScheduledJumpscares();
      micRef.current?.stop();
      soundEngine.stopAll();
    };
  }, [clearScheduledJumpscares]);

  const currentDialogue = state.dialogueNodeId
    ? DIALOGUE_TREE[state.dialogueNodeId]
    : null;

  const [typedChars, setTypedChars] = useState(0);
  useEffect(() => {
    if (!currentDialogue) {
      setTypedChars(0);
      return;
    }
    setTypedChars(0);
    const fullLen = currentDialogue.text.length;
    const timer = setInterval(() => {
      setTypedChars((prev) => {
        if (prev >= fullLen) {
          clearInterval(timer);
          return prev;
        }
        if (prev % 3 === 0) soundEngine.playClick(680);
        return prev + 1;
      });
    }, 22);
    return () => clearInterval(timer);
  }, [currentDialogue?.id]);

  const isPaused =
    state.phase === "title" ||
    state.phase === "survived" ||
    state.phase === "caught" ||
    state.phoneOpen ||
    state.scadaOpen ||
    gateKeypadOpen ||
    checklistOpen ||
    currentDialogue !== null;

  const endingInfo = state.endingId ? ENDING_COPY[state.endingId] : null;
  const shiftProgress = getShiftProgress(state.clockSeconds);
  const guide = getObjectiveGuide(
    state,
    motionRef.current.x !== undefined
      ? { x: motionRef.current.x, z: motionRef.current.z ?? 0 }
      : undefined
  );
  const pose =
    motionRef.current.x !== undefined
      ? {
          x: motionRef.current.x,
          z: motionRef.current.z ?? 0,
          yaw: motionRef.current.yaw ?? 0,
        }
      : null;
  const promptInfo = classifyPrompt(interactLabel, interactTarget, guide);

  const missionItems = [
    {
      id: "maya",
      text: "Talk to Maya at the Store Counter [E]",
      done: state.tasks.talkedToMaya,
    },
    {
      id: "fridge",
      text: "Open & restock the cold drinks fridge [E]",
      done: state.tasks.fridgeRestocked,
    },
    {
      id: "register",
      text: "Verify POS Register drawer ($142.50) [E]",
      done: state.tasks.registerChecked,
    },
    {
      id: "backdoor",
      text: "Lock the Breakroom Back Exit deadbolt [E]",
      done: state.tasks.backDoorLocked,
    },
    {
      id: "foreman",
      text: "Inspect Factory Line 3 out back & talk to Ray [E]",
      done: state.tasks.talkedToForeman,
    },
    {
      id: "scada",
      text: "Diagnose Line 3 Modbus fault on SCADA Terminal [E]",
      done: state.tasks.scadaSolved,
    },
    {
      id: "frontdoor",
      text: "Deadbolt Front Glass Store Door if power cuts [E]",
      done: state.tasks.frontDoorLocked,
    },
    {
      id: "survive",
      text: `Survive till Dawn (911 + Chase / Override / ${state.tasks.hasGateCode ? `Gate ${GATE_PADLOCK_CODE}` : "Gate PIN"})`,
      done: state.tasks.called911 || state.tasks.breakerRestored || state.phase === "survived",
    },
  ];

  return (
    <div
      style={{
        position: "relative",
        width: "100vw",
        height: "100vh",
        overflow: "hidden",
      }}
    >
      <WorldCanvas
        goalMarker={
          guide.primary?.worldPos
            ? {
                pos: guide.primary.worldPos,
                urgent: guide.primary.urgent,
                followNpc: guide.primary.followNpc,
              }
            : null
        }
        phase={state.phase}
        fridgeOpen={state.fridgeOpen}
        flashlightOn={state.flashlightOn}
        crouching={state.crouching}
        talkedToMaya={state.tasks.talkedToMaya}
        talkedToOldMan={state.tasks.talkedToOldMan}
        talkedToForeman={state.tasks.talkedToForeman}
        hasSpareKey={state.tasks.hasSpareKey}
        hasGateCode={state.tasks.hasGateCode}
        scadaSolved={state.tasks.scadaSolved}
        breakerRestored={state.tasks.breakerRestored}
        frontDoorLocked={state.tasks.frontDoorLocked}
        backDoorLocked={state.tasks.backDoorLocked}
        called911={state.tasks.called911}
        blackoutRemaining={state.blackoutSurvivalRemaining}
        activeJumpscare={director.activeJumpscare}
        staminaExhausted={state.exhausted}
        paused={isPaused}
        activeDialogueNpc={currentDialogue?.npcId ?? null}
        onRenderError={setRenderError}
        onTargetChange={handleTargetChange}
        onInteract={handleInteract}
        onZoneEvent={triggerJumpscareEvent}
        onChaseSample={handleChaseSample}
        onMotionSample={handleMotionSample}
      />

      {state.phase === "chase" && <div className="chase-flashlight-tunnel" />}

      <div className="vhs-scanlines" />
      <div className="vhs-vignette" />
      {renderError && (
        <div
          style={{
            position: "fixed",
            top: 72,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 60,
            background: "rgba(127,29,29,0.92)",
            border: "1px solid #fca5a5",
            color: "#fef2f2",
            padding: "10px 16px",
            borderRadius: 6,
            fontSize: 12,
          }}
        >
          {renderError}
        </div>
      )}
      <div className="jumpscare-layer" aria-hidden="true">
        <div className={`jumpscare-tint${director.activeJumpscare ? " is-active" : ""}`} />
        <div className={`jumpscare-glow${director.activeJumpscare ? " is-active" : ""}`} />
        {GHOST_IMAGE_URLS.map((url) => (
          <img
            key={url}
            src={url}
            width={GHOST_IMAGE_SIZE[url].w}
            height={GHOST_IMAGE_SIZE[url].h}
            alt=""
            loading="eager"
            decoding="async"
            className={`jumpscare-ghost-img${director.activeJumpscare?.ghostImage === url ? " is-active" : ""}`}
          />
        ))}
      </div>

      {state.phase !== "title" && (
        <div
          style={{
            position: "fixed",
            top: 18,
            left: 22,
            right: 22,
            zIndex: 30,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              background: "rgba(0,0,0,0.68)",
              border: "1px solid rgba(255,255,255,0.16)",
              padding: "10px 14px",
              borderRadius: 6,
              maxWidth: 520,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <span className="rec-dot" />
              <span style={{ color: "#f87171", fontWeight: 700 }}>REC</span>
              <span style={{ color: "#a1a1aa" }}>MILE 47 + LINE 3</span>
              <span style={{ color: "#fde047", marginLeft: 8 }}>
                {formatClock(state.clockSeconds)}
              </span>
              <span style={{ color: "#6ad8ff", marginLeft: 6, fontSize: 11 }}>
                ({shiftProgress.label})
              </span>
            </div>
            <div style={{ marginTop: 6, fontSize: 13, color: "#e4e4e7" }}>
              {getActiveObjective(state)}
            </div>
            {guide.primary && (
              <div
                className="goal-strip"
                style={{
                  marginTop: 4,
                  fontSize: 12,
                  color: guide.primary.urgent ? "#f87171" : "#fde047",
                  letterSpacing: "0.04em",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {formatGoalStrip(
                  guide.primary,
                  guide.primary.worldPos && pose ? bearingTo(pose, guide.primary.worldPos) : null
                )}
              </div>
            )}
            <div style={{ marginTop: 4, fontSize: 11, color: "#94a3b8" }}>
              SCARES: {director.triggeredIds.length}/7 • SCADA:{" "}
              <span style={{ color: state.tasks.scadaSolved ? "#34d399" : "#fbbf24" }}>
                {state.tasks.scadaSolved ? "VERIFIED" : "PENDING"}
              </span>{" "}
              • GATE CODE:{" "}
              <span style={{ color: state.tasks.hasGateCode ? "#34d399" : "#94a3b8" }}>
                {state.tasks.hasGateCode ? "4703" : "UNKNOWN"}
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: 8,
              pointerEvents: "auto",
            }}
          >
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={toggleMute}
                style={{
                  background: muted ? "#7f1d1d" : "rgba(0,0,0,0.7)",
                  color: "#f4f4f5",
                  border: "1px solid rgba(255,255,255,0.22)",
                  padding: "6px 10px",
                  borderRadius: 6,
                  fontSize: 12,
                }}
              >
                {muted ? "MUTED [M]" : "AUDIO [M]"}
              </button>
              <button
                onClick={() => setChecklistOpen((o) => !o)}
                style={{
                  background: checklistOpen ? "#b45309" : "rgba(0,0,0,0.7)",
                  color: "#fef3c7",
                  border: "1px solid rgba(254,243,199,0.3)",
                  padding: "6px 10px",
                  borderRadius: 6,
                  fontSize: 12,
                }}
              >
                MISSIONS [Tab]
              </button>
              <button
                onClick={() => void toggleMic()}
                style={{
                  background: state.micEnabled ? "#065f46" : "rgba(0,0,0,0.7)",
                  color: "#fff",
                  border: "1px solid rgba(255,255,255,0.22)",
                  padding: "6px 10px",
                  borderRadius: 6,
                  fontSize: 12,
                }}
              >
                {state.micEnabled ? "MIC: ON" : "MIC: OFF"}
              </button>
              <button
                onClick={() =>
                  setState((prev) => ({
                    ...prev,
                    phoneOpen: !prev.phoneOpen,
                    unreadCount: 0,
                  }))
                }
                style={{
                  background: "rgba(0,0,0,0.7)",
                  color: "#fff",
                  border: "1px solid rgba(255,255,255,0.22)",
                  padding: "6px 10px",
                  borderRadius: 6,
                  fontSize: 12,
                }}
              >
                PHONE [P] {state.unreadCount > 0 ? `(${state.unreadCount})` : ""}
              </button>
            </div>

            <div
              style={{
                background: "rgba(0,0,0,0.7)",
                border: "1px solid rgba(255,255,255,0.16)",
                padding: "8px 12px",
                borderRadius: 6,
                width: 210,
                fontSize: 11,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span>NOISE LEVEL</span>
                <span style={{ color: state.noiseLevel > 52 ? "#f87171" : "#34d399" }}>
                  {state.noiseLevel}%
                </span>
              </div>
              <div style={{ height: 6, background: "#27272a", borderRadius: 3, overflow: "hidden" }}>
                <div
                  style={{
                    width: `${state.noiseLevel}%`,
                    height: "100%",
                    background: state.noiseLevel > 52 ? "#ef4444" : "#10b981",
                    transition: "width 80ms linear",
                  }}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginTop: 8,
                  marginBottom: 4,
                }}
              >
                <span>STAMINA [SHIFT]</span>
                <span
                  style={{
                    color: state.exhausted
                      ? "#f87171"
                      : state.stamina < 30
                      ? "#fbbf24"
                      : "#93c5fd",
                  }}
                >
                  {state.exhausted ? "EXHAUSTED" : `${Math.round(state.stamina)}%`}
                </span>
              </div>
              <div style={{ height: 6, background: "#27272a", borderRadius: 3, overflow: "hidden" }}>
                <div
                  style={{
                    width: `${state.stamina}%`,
                    height: "100%",
                    background: state.exhausted
                      ? "#ef4444"
                      : state.stamina < 30
                      ? "#f59e0b"
                      : "#38bdf8",
                    transition: "width 80ms linear",
                  }}
                />
              </div>

              {state.phase === "chase" && (
                <div style={{ marginTop: 6, color: "#f87171", fontWeight: 700 }}>
                  ENTITY DISTANCE: {state.chaseChaserGap.toFixed(1)}m
                </div>
              )}

              {state.phase === "blackout" && (
                <div
                  style={{
                    marginTop: 6,
                    color: state.isHidden && state.crouching ? "#34d399" : "#fbbf24",
                  }}
                >
                  {state.isHidden && state.crouching
                    ? "HIDDEN & CROUCHING"
                    : "EXPOSED! HIDE & CROUCH [C]"}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!isPaused && (
        <div
          style={{
            position: "fixed",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 25,
            pointerEvents: "none",
            textAlign: "center",
          }}
        >
          <div
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: interactTarget ? "#fde047" : "rgba(255,255,255,0.6)",
              margin: "0 auto",
            }}
          />
          {interactLabel && (
            <div
              style={{
                marginTop: 12,
                background: "rgba(0,0,0,0.8)",
                border: "1px solid rgba(253,224,71,0.5)",
                color: "#fde047",
                padding: "4px 10px",
                borderRadius: 4,
                fontSize: 12,
              }}
            >
              {promptInfo.tag && (
                <span
                  style={{
                    marginRight: 6,
                    padding: "0 4px",
                    borderRadius: 2,
                    fontSize: 10,
                    ...(promptInfo.tag === "main"
                      ? { color: "#18181b", background: "#fde047" }
                      : promptInfo.tag === "branch"
                        ? { color: "#082f49", background: "#67e8f9" }
                        : { color: "#a1a1aa", background: "transparent" }),
                  }}
                >
                  {PROMPT_TAG_TEXT[promptInfo.tag]}
                </span>
              )}
              {promptInfo.text}
            </div>
          )}
        </div>
      )}

      {state.phase !== "title" && !currentDialogue && (
        <div
          style={{
            position: "fixed",
            bottom: 18,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 30,
            textAlign: "center",
            pointerEvents: "none",
            width: "90%",
            maxWidth: 740,
          }}
        >
          {state.subtitle && (
            <div
              style={{
                fontSize: 15,
                fontWeight: 600,
                color: "#fafafa",
                textShadow: "2px 2px 0 #000, -1px -1px 0 #000",
                marginBottom: 8,
              }}
            >
              {state.subtitle}
            </div>
          )}
          <div style={{ fontSize: 11, color: "#a1a1aa", textShadow: "1px 1px 0 #000" }}>
            Click look • WASD Move • Shift Sprint • C Crouch • F Flashlight • E Interact • Tab Missions • P Phone • M Audio
          </div>
        </div>
      )}

      {/* Indie Paper Mission Checklist on [Tab] */}
      {checklistOpen && (
        <div
          onClick={() => setChecklistOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.58)",
            zIndex: 46,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div className="indie-paper" onClick={(e) => e.stopPropagation()}>
            <div className="indie-tape" />
            <div
              className="handwritten"
              style={{
                fontSize: 28,
                fontWeight: 700,
                color: "#1c1917",
                lineHeight: 1.1,
                marginBottom: 4,
              }}
            >
              Tonight&apos;s Mission — Mile 47
            </div>
            <div
              style={{
                fontSize: 11,
                color: "#78716c",
                marginBottom: 16,
                letterSpacing: 0.6,
              }}
            >
              SHIFT NOTE • {formatClock(state.clockSeconds)} • PRESS [TAB] TO CLOSE
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {missionItems.map((m) => (
                <div
                  key={m.id}
                  className="handwritten"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    fontSize: 21,
                    lineHeight: 1.25,
                    color: m.done ? "#57534e" : "#1c1917",
                    textDecoration: m.done ? "line-through" : "none",
                  }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: 20,
                      height: 20,
                      border: "1.5px solid #44403c",
                      borderRadius: 2,
                      fontSize: 16,
                      fontWeight: 700,
                      color: m.done ? "#b91c1c" : "transparent",
                      flexShrink: 0,
                    }}
                  >
                    ✓
                  </span>
                  <span>{m.text}</span>
                </div>
              ))}
            </div>

            <div
              className="handwritten"
              style={{
                marginTop: 14,
                paddingTop: 10,
                borderTop: "1px dashed rgba(68,64,60,0.45)",
                fontSize: 16,
                color: "#292524",
                lineHeight: 1.35,
              }}
            >
              <strong style={{ color: "#991b1b" }}>4-ENDING BRANCH TREE (10 PM – 6 AM):</strong>
              <div>1. True Rescue: Solve SCADA + Lock Door + Call 911 [P] + Outrun Corridor</div>
              <div>2. Factory Override: Solve Line 3 SCADA + Flip Factory Override Breaker</div>
              <div>
                3. Speedrun Escape (~3h): Get Spare Key +{" "}
                {state.tasks.hasGateCode ? `Code (${GATE_PADLOCK_CODE})` : "Code (ask Arthur or Ray)"} + Rear Loading Gate Keypad
              </div>
              <div>4. Signal Lost: Misdiagnose SCADA twice, make noise, or get caught</div>
            </div>
          </div>
        </div>
      )}

      {gateKeypadOpen && (
        <GateKeypadModal
          tasks={state.tasks}
          emergency={state.phase === "blackout"}
          onSubmit={handleGateKeypadSubmit}
          onDigitSound={playKeypadDigit}
          onClose={() => setGateKeypadOpen(false)}
        />
      )}

      {state.scadaOpen && (
        <ScadaTerminalModal
          solved={state.tasks.scadaSolved}
          muted={muted}
          onSolve={() => {
            soundEngine.playPhonePing();
            setState((prev) => ({
              ...prev,
              tasks: { ...prev.tasks, scadaSolved: true },
              subtitle:
                "LINE 3 CONVEYOR JAM VERIFIED! Factory Floodlight Override & Dawn Rescue unlocked!",
            }));
          }}
          onWrongVerdict={() => {
            soundEngine.playJumpscare("shriek");
            setState((prev) => {
              const wrongCount = prev.tasks.scadaWrongCount + 1;
              if (wrongCount >= 2 && prev.phase === "blackout") {
                return triggerEnding(
                  {
                    ...prev,
                    scadaOpen: false,
                    tasks: { ...prev.tasks, scadaWrongCount: wrongCount },
                  },
                  "caught_stalker",
                  "caught_misdiagnosed"
                );
              }
              return {
                ...prev,
                stalkerAlert: Math.min(95, prev.stalkerAlert + 35),
                tasks: { ...prev.tasks, scadaWrongCount: wrongCount },
                subtitle:
                  "CONTRADICTED! False alarm klaxon drew the entity closer — rewind to 01:56:10!",
              };
            });
          }}
          onClose={() => setState((prev) => ({ ...prev, scadaOpen: false }))}
        />
      )}

      {/* Boxless Typewriter Dialogue */}
      {currentDialogue && (
        <div
          onClick={() => {
            if (typedChars < currentDialogue.text.length) {
              setTypedChars(currentDialogue.text.length);
            }
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 40,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "flex-end",
            paddingBottom: 68,
            paddingLeft: 24,
            paddingRight: 24,
            background:
              "linear-gradient(to top, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.18) 38%, rgba(0,0,0,0) 65%)",
          }}
        >
          <div style={{ width: "100%", maxWidth: 720, textAlign: "left" }}>
            <div
              style={{
                fontSize: 12,
                letterSpacing: 1.5,
                color: "#d4d4d8",
                textShadow: "2px 2px 0 #000, -1px -1px 0 #000",
                marginBottom: 4,
                textTransform: "uppercase",
              }}
            >
              {currentDialogue.speaker}
            </div>
            <div
              style={{
                fontSize: 20,
                fontWeight: 700,
                lineHeight: 1.4,
                color: "#ffffff",
                textShadow:
                  "2px 2px 0 #000, -1px -1px 0 #000, 0 0 8px rgba(0,0,0,0.9)",
                marginBottom: 14,
                minHeight: 56,
              }}
            >
              {currentDialogue.text.slice(0, typedChars)}
            </div>
            {typedChars >= currentDialogue.text.length && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  alignItems: "flex-start",
                }}
              >
                {currentDialogue.options.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDialogueOption(opt);
                    }}
                    style={{
                      background: "transparent",
                      border: "none",
                      padding: "3px 0",
                      color: "#fbbf24",
                      fontSize: 15,
                      fontWeight: 600,
                      letterSpacing: 0.4,
                      textTransform: "uppercase",
                      textShadow: "2px 2px 0 #000, -1px -1px 0 #000",
                      textAlign: "left",
                    }}
                  >
                    ■ {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Realistic Indie Handheld Smartphone Overlay [P] */}
      {state.phoneOpen && (
        <div
          onClick={() => setState((prev) => ({ ...prev, phoneOpen: false }))}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.62)",
            zIndex: 45,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "flex-end",
            padding: "28px 42px",
          }}
        >
          <div
            className="indie-phone-chassis"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="indie-phone-speaker" />
            <div className="indie-phone-screen">
              {/* Status Bar */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: 10,
                  color: state.phase === "blackout" ? "#ef4444" : "#94a3b8",
                  borderBottom: "1px solid #1e293b",
                  paddingBottom: 6,
                  marginBottom: 8,
                }}
              >
                <span>
                  {state.phase === "blackout" ? "▲ NO SERVICE" : "▂▄▆ HWY-NET"}
                </span>
                <span style={{ color: "#e2e8f0" }}>
                  {formatClock(state.clockSeconds)}
                </span>
                <span style={{ color: "#f87171" }}>14% ▮</span>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 10,
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 700, color: "#f8fafc" }}>
                  Messages
                </span>
                <span style={{ fontSize: 10, color: "#64748b" }}>[P] Close</span>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  maxHeight: 260,
                  overflowY: "auto",
                  marginBottom: 12,
                }}
              >
                {state.phoneMessages.map((msg) => (
                  <div
                    key={msg.id}
                    style={{
                      background:
                        msg.sender === "911 Dispatch" ? "#450a0a" : "#1e293b",
                      border: "1px solid rgba(255,255,255,0.08)",
                      borderRadius: "10px 10px 10px 2px",
                      padding: "8px 10px",
                      fontSize: 11,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        color:
                          msg.sender === "911 Dispatch" ? "#fca5a5" : "#38bdf8",
                        marginBottom: 3,
                      }}
                    >
                      <strong>{msg.sender}</strong>
                      <span style={{ color: "#94a3b8", fontSize: 10 }}>
                        {msg.time}
                      </span>
                    </div>
                    <div style={{ color: "#e2e8f0", lineHeight: 1.38 }}>
                      {msg.text}
                    </div>
                  </div>
                ))}
              </div>

              {state.phase === "blackout" && !state.tasks.called911 ? (
                <button
                  onClick={handleCall911}
                  style={{
                    width: "100%",
                    background: "linear-gradient(180deg, #ef4444, #991b1b)",
                    color: "#fff",
                    border: "1px solid #fca5a5",
                    padding: "11px",
                    borderRadius: 10,
                    fontWeight: 700,
                    fontSize: 13,
                    letterSpacing: 1,
                  }}
                >
                  ☎ DIAL 911 EMERGENCY
                </button>
              ) : (
                <div
                  style={{
                    fontSize: 10,
                    color: "#64748b",
                    textAlign: "center",
                    padding: "6px 0 2px",
                    borderTop: "1px solid #1e293b",
                  }}
                >
                  Emergency Dialer Locked Until Breaker Cut
                </div>
              )}
            </div>
            <button
              aria-label="Close Phone"
              className="indie-phone-homebtn"
              onClick={() => setState((prev) => ({ ...prev, phoneOpen: false }))}
            />
          </div>
        </div>
      )}

      {state.phase === "title" && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            backgroundImage: `linear-gradient(to top, rgba(3,4,7,0.95), rgba(3,4,7,0.45)), url(/assets/title_cover.jpg)`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 12, color: "#f87171", letterSpacing: 3, marginBottom: 8 }}>
            KIROWEEN 2026 (FRANKENSTEIN) • STORE + FACTORY LINE 3 • 8-HOUR SHIFT
          </div>
          <h1 style={{ fontSize: 44, fontWeight: 700, letterSpacing: 2, marginBottom: 12 }}>
            DEAD HOUR: MILE 47
          </h1>
          <p style={{ maxWidth: 560, fontSize: 14, color: "#d4d4d8", lineHeight: 1.6, marginBottom: 28 }}>
            Survive the 8-hour graveyard shift (10 PM–6 AM) across the Mile 47 store and connected
            Line 3 factory shed. Diagnose real Modbus PLC telemetry, hide with live mic stealth,
            and unlock 4 branching endings.
          </p>
          <div style={{ display: "flex", gap: 12 }}>
            <button
              onClick={startShift}
              style={{
                background: "#dc2626",
                color: "#fff",
                border: "none",
                padding: "12px 26px",
                borderRadius: 6,
                fontSize: 15,
                fontWeight: 700,
              }}
            >
              START NIGHT SHIFT
            </button>
            <button
              onClick={() => void toggleMic()}
              style={{
                background: "rgba(0,0,0,0.75)",
                color: state.micEnabled ? "#34d399" : "#e4e4e7",
                border: "1px solid #52525b",
                padding: "12px 18px",
                borderRadius: 6,
                fontSize: 13,
              }}
            >
              {state.micEnabled ? "MIC STEALTH READY" : "ENABLE MIC STEALTH (OPTIONAL)"}
            </button>
          </div>
        </div>
      )}

      {(state.phase === "survived" || state.phase === "caught") && endingInfo && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 55,
            background: "rgba(3,4,7,0.92)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            textAlign: "center",
          }}
        >
          <div
            style={{
              fontSize: 13,
              color: state.phase === "survived" ? "#34d399" : "#ef4444",
              letterSpacing: 3,
              marginBottom: 10,
            }}
          >
            {endingInfo.badge} • {classifyShiftPace(state.clockSeconds)} ({formatClock(state.clockSeconds)})
          </div>
          <h2 style={{ fontSize: 36, fontWeight: 700, marginBottom: 12 }}>
            {endingInfo.title}
          </h2>
          <p style={{ maxWidth: 500, fontSize: 14, color: "#a1a1aa", marginBottom: 24 }}>
            {endingInfo.desc}
          </p>
          <button
            onClick={startShift}
            style={{
              background: "#e4e4e7",
              color: "#09090b",
              border: "none",
              padding: "10px 22px",
              borderRadius: 6,
              fontWeight: 700,
              fontSize: 14,
            }}
          >
            REPLAY SHIFT (TRY ANOTHER ENDING)
          </button>
        </div>
      )}
    </div>
  );
}
