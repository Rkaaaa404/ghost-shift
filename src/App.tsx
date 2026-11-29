import { useCallback, useEffect, useRef, useState } from "react";
import { MicStealthSensor } from "./audio/micSensor";
import { soundEngine } from "./audio/soundEngine";
import { WorldCanvas, type InteractTarget } from "./scene/WorldCanvas";
import {
  allMundaneTasksDone,
  computeNoiseLevel,
  createInitialState,
  DIALOGUE_TREE,
  formatClock,
  getActiveObjective,
  stepBlackoutSurvival,
  stepChaseSequence,
  stepStamina,
  triggerEnding,
  type DialogueOption,
  type EndingId,
  type GameState,
} from "./sim/gameState";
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
    title: "BREAKER RESTORED & ALARM TRIGGERED",
    desc: "With the front glass locked, you flipped the breakroom breaker. Blinding canopy floodlights and the store siren drove the stalker back into the night.",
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
        clockSeconds: 2 * 3600,
        tasks: {
          ...base.tasks,
          talkedToMaya: true,
          fridgeRestocked: true,
          registerChecked: true,
          backDoorLocked: true,
        },
        subtitle: 'Stranger: "Quiet out here at Mile 47..."',
      };
    }
    if (mode === "blackout") {
      return {
        ...base,
        phase: "blackout",
        clockSeconds: 2 * 3600 + 15 * 60,
        flashlightOn: true,
        tasks: {
          ...base.tasks,
          talkedToMaya: true,
          fridgeRestocked: true,
          registerChecked: true,
          backDoorLocked: true,
        },
        phoneOpen:
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("phone") === "1",
        subtitle: "POWER CUT! Lock the Front Glass Door [E]!",
      };
    }
    if (mode === "chase") {
      return {
        ...base,
        phase: "chase",
        clockSeconds: 2 * 3600 + 18 * 60,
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
          frontDoorLocked: true,
          called911: true,
        },
        subtitle:
          "02:18 AM — POLICE AT THE SERVICE EXIT! HOLD [SHIFT] TO SPRINT DOWN THE COLLAPSING HALLWAY!",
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

  const micRef = useRef<MicStealthSensor | null>(null);
  const clockRef = useRef(state.clockSeconds);
  clockRef.current = state.clockSeconds;
  const motionRef = useRef({
    isMoving: false,
    isSprinting: false,
    wantsSprint: false,
    isHidden: false,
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

  const startShift = useCallback(() => {
    soundEngine.stopChaseBgm();
    soundEngine.startAmbientHum();
    soundEngine.playClick(320);
    setDirector(createDirectorState());
    setChecklistOpen(false);
    setState(() => ({
      ...createInitialState(),
      phase: "mundane",
      subtitle:
        "01:45 AM — Press [Tab] for Tonight's Mission list. Talk to Maya [E] first.",
    }));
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

        if (target === "spare_key" && !prev.tasks.hasSpareKey) {
          soundEngine.playClick(760);
          setTimeout(() => triggerJumpscareEvent("pickup_key"), 250);
          return {
            ...prev,
            tasks: { ...prev.tasks, hasSpareKey: true },
            subtitle: "Picked up Back Exit Spare Key from the breakroom table!",
          };
        }

        if (
          target === "breaker" &&
          prev.phase === "blackout" &&
          !prev.tasks.breakerRestored
        ) {
          if (!prev.tasks.frontDoorLocked) {
            soundEngine.playClick(160);
            return {
              ...prev,
              subtitle: "Too risky! Lock the Front Glass Door [E] first!",
            };
          }
          soundEngine.playSiren();
          return triggerEnding(
            {
              ...prev,
              tasks: { ...prev.tasks, breakerRestored: true },
            },
            "hero_breaker",
            "hero_breaker"
          );
        }

        if (target === "fridge") {
          const nextOpen = !prev.fridgeOpen;
          soundEngine.playDoorOpenClose();
          if (!nextOpen) {
            setTimeout(() => triggerJumpscareEvent("fridge_close"), 180);
          }
          return {
            ...prev,
            fridgeOpen: nextOpen,
            tasks: { ...prev.tasks, fridgeRestocked: true },
            subtitle: nextOpen
              ? "Drink fridge opened. Cold air hits your face..."
              : "Drink fridge restocked and shut.",
          };
        }

        if (target === "register") {
          soundEngine.playClick(620);
          setTimeout(() => triggerJumpscareEvent("register_checked"), 450);
          return {
            ...prev,
            tasks: { ...prev.tasks, registerChecked: true },
            subtitle: "POS Register balanced: $142.50 in drawer.",
          };
        }

        if (target === "back_door") {
          soundEngine.playDoorOpenClose();
          if (prev.phase === "blackout" && prev.tasks.hasSpareKey) {
            soundEngine.stopChaseBgm();
            return triggerEnding(prev, "escaped_backdoor", "escaped_backdoor");
          }
          if (prev.tasks.backDoorLocked) return prev;
          return {
            ...prev,
            tasks: { ...prev.tasks, backDoorLocked: true },
            subtitle: "Breakroom back exit deadbolt locked.",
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
                ? "Front door locked! Press [P] to Call 911, flip Breaker, or Escape w/ Key!"
                : "Front door locked.",
          };
        }

        return prev;
      });
    },
    [triggerJumpscareEvent]
  );

  const handleDialogueOption = useCallback((opt: DialogueOption) => {
    soundEngine.playClick(460);
    setState((prev) => {
      const node = prev.dialogueNodeId ? DIALOGUE_TREE[prev.dialogueNodeId] : null;
      const nextSuspicion = prev.strangerSuspicion + opt.suspicionDelta;

      if (opt.nextNodeId === null) {
        if (node?.npcId === "maya") {
          return {
            ...prev,
            dialogueNodeId: null,
            tasks: { ...prev.tasks, talkedToMaya: true },
            subtitle:
              "Maya headed out. Press [Tab] to review Tonight's Mission checklist.",
          };
        }
        if (node?.npcId === "oldman") {
          return {
            ...prev,
            dialogueNodeId: null,
            tasks: { ...prev.tasks, talkedToOldMan: true },
            subtitle: "Arthur warned you about the dark sedan and walked out.",
          };
        }
        return {
          ...prev,
          dialogueNodeId: null,
          strangerSuspicion: nextSuspicion,
          subtitle:
            "He walked out to his sedan... wait—why didn't the engine start?",
        };
      }

      return {
        ...prev,
        dialogueNodeId: opt.nextNodeId,
        strangerSuspicion: nextSuspicion,
      };
    });
  }, []);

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

  // Keyboard shortcuts: F (Flashlight), C (Crouch), Tab (Indie Paper Checklist), P (Phone)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "KeyF") {
        soundEngine.playClick(580);
        setState((prev) => ({ ...prev, flashlightOn: !prev.flashlightOn }));
      } else if (e.code === "KeyC") {
        setState((prev) => ({ ...prev, crouching: !prev.crouching }));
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
  }, []);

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
            clockSeconds: 2 * 3600,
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
              "Door chime rings... A man in a green striped sweater walks toward the counter.",
          };
        }

        if (
          prev.phase === "visitor" &&
          prev.dialogueNodeId === null &&
          prev.subtitle?.includes("didn't the engine start")
        ) {
          soundEngine.playPowerCut();
          soundEngine.startChaseBgm();
          return {
            ...prev,
            phase: "blackout",
            clockSeconds: 2 * 3600 + 15 * 60,
            flashlightOn: true,
            subtitle:
              "POWER CUT! Lock Front Glass Door [E], or escape via Breakroom!",
          };
        }

        const micDb =
          prev.micEnabled && micRef.current
            ? micRef.current.sampleNormalized()
            : 0;
        const noise = computeNoiseLevel({
          micDbNormalized: micDb,
          isMoving: motionRef.current.isMoving,
          isSprinting: motionRef.current.isSprinting,
          isCrouching: prev.crouching,
          micEnabled: prev.micEnabled,
        });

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

        if (baseWithStamina.phase === "blackout") {
          soundEngine.startChaseBgm();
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
          soundEngine.startChaseBgm();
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
    return () => {
      micRef.current?.stop();
      soundEngine.stopAmbientHum();
      soundEngine.stopChaseBgm();
    };
  }, []);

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
    checklistOpen ||
    currentDialogue !== null;

  const endingInfo = state.endingId ? ENDING_COPY[state.endingId] : null;

  const missionItems = [
    {
      id: "maya",
      text: "Check in with Maya at the counter",
      done: state.tasks.talkedToMaya,
    },
    {
      id: "fridge",
      text: "Open & restock the cold drinks fridge",
      done: state.tasks.fridgeRestocked,
    },
    {
      id: "register",
      text: "Verify POS Register drawer ($142.50)",
      done: state.tasks.registerChecked,
    },
    {
      id: "backdoor",
      text: "Lock the Breakroom Back Exit deadbolt",
      done: state.tasks.backDoorLocked,
    },
    {
      id: "sparekey",
      text: "Find Spare Key on Breakroom table (optional)",
      done: state.tasks.hasSpareKey,
    },
    {
      id: "frontdoor",
      text: "Lock Front Glass Door if power cuts",
      done: state.tasks.frontDoorLocked,
    },
    {
      id: "survive",
      text: "Call 911 [P], flip Breaker, or Escape alive",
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
        phase={state.phase}
        fridgeOpen={state.fridgeOpen}
        flashlightOn={state.flashlightOn}
        crouching={state.crouching}
        talkedToMaya={state.tasks.talkedToMaya}
        talkedToOldMan={state.tasks.talkedToOldMan}
        hasSpareKey={state.tasks.hasSpareKey}
        breakerRestored={state.tasks.breakerRestored}
        frontDoorLocked={state.tasks.frontDoorLocked}
        backDoorLocked={state.tasks.backDoorLocked}
        called911={state.tasks.called911}
        blackoutRemaining={state.blackoutSurvivalRemaining}
        activeJumpscare={director.activeJumpscare}
        staminaExhausted={state.exhausted}
        paused={isPaused}
        onTargetChange={handleTargetChange}
        onInteract={handleInteract}
        onZoneEvent={triggerJumpscareEvent}
        onChaseSample={handleChaseSample}
        onMotionSample={handleMotionSample}
      />

      {(state.phase === "chase" ||
        director.activeJumpscare?.id === "hallway_jumpsuit") && (
        <>
          <div className="chase-flashlight-tunnel" />
          <img
            src="/assets/pov_hand_left.png"
            alt=""
            className="pov-hand pov-hand-left"
          />
          <img
            src="/assets/pov_hand_right.png"
            alt=""
            className="pov-hand pov-hand-right"
          />
        </>
      )}

      <div className="vhs-scanlines" />
      <div className="vhs-vignette" />
      {director.activeJumpscare && (
        <>
          <div
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 23,
              pointerEvents: "none",
              background:
                "radial-gradient(circle, rgba(239,68,68,0.2) 15%, rgba(127,29,29,0.68) 100%)",
              mixBlendMode: "screen",
            }}
          />
          <img
            src={director.activeJumpscare.ghostImage}
            alt="Jumpscare Apparition"
            className="jumpscare-ghost-img"
          />
        </>
      )}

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
              <span style={{ color: "#a1a1aa" }}>CAM-01 • MILE 47</span>
              <span style={{ color: "#fde047", marginLeft: 8 }}>
                {formatClock(state.clockSeconds)}
              </span>
            </div>
            <div style={{ marginTop: 6, fontSize: 13, color: "#e4e4e7" }}>
              {getActiveObjective(state)}
            </div>
            <div style={{ marginTop: 4, fontSize: 11, color: "#94a3b8" }}>
              SCARE ENCOUNTERS: {director.triggeredIds.length} / 7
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
              {interactLabel}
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
            Click look • WASD Move • Shift Sprint • C Crouch • F Flashlight • E Interact • Tab Missions • P Phone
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
                marginTop: 18,
                fontSize: 17,
                color: "#991b1b",
              }}
            >
              * Don&apos;t open the door after 2 AM if the breaker trips.
            </div>
          </div>
        </div>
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
            KIROWEEN 2026 • 3D FIRST-PERSON VHS HORROR • 4 ENDINGS
          </div>
          <h1 style={{ fontSize: 44, fontWeight: 700, letterSpacing: 2, marginBottom: 12 }}>
            DEAD HOUR: MILE 47
          </h1>
          <p style={{ maxWidth: 540, fontSize: 14, color: "#d4d4d8", lineHeight: 1.6, marginBottom: 28 }}>
            Explore the Mile 47 diner, restroom hallway, and breakroom. Press [Tab] for your
            handwritten shift checklist, survive random jumpscares, and unlock 4 distinct endings.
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
            {endingInfo.badge}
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
