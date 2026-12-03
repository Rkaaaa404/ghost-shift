import { describe, expect, it } from "vitest";
import { soundEngine } from "../audio/soundEngine";
import {
  askScadaWitness,
  evaluateScadaHypothesis,
  getScadaSession,
  getVisibleEvidenceAtCursor,
  getWireTapAtCursor,
  probeLiveScadaEndpoint,
} from "./scadaBridge";

describe("Ghost Shift Line 3 SCADA Bridge inside Dead Hour", () => {
  it("contradicts H1 (motor thermal) and supports H3 (conveyor jammed) with ordered pins", () => {
    const session = getScadaSession();
    const h1 = evaluateScadaHypothesis({
      session,
      cursor: 660,
      hypothesis: "H1-motor-thermal",
      pins: [],
    });
    expect(h1?.verdict).toBe("contradicted");

    const h3Missing = evaluateScadaHypothesis({
      session,
      cursor: 660,
      hypothesis: "H3-jam",
      pins: ["EV-SPD-015610"],
    });
    expect(h3Missing?.verdict).toBe("insufficient");

    const h3Valid = evaluateScadaHypothesis({
      session,
      cursor: 660,
      hypothesis: "H3-jam",
      pins: ["EV-SPD-015610", "EV-SPD-015611", "EV-STS-015620-B1"],
    });
    expect(h3Valid?.verdict).toBe("supported");
    expect(h3Valid?.report).toBeDefined();
  });

  it("decodes Modbus FC03 bytes and enforces zero future knowledge on witnesses", async () => {
    const session = getScadaSession();
    const tap = getWireTapAtCursor(session.run, 371);
    expect(tap?.decoded).toContain("40003=");

    const visibleEarly = getVisibleEvidenceAtCursor(session.run, 365);
    expect(visibleEarly.every((e) => e.t <= 365)).toBe(true);

    const narration = await askScadaWitness({
      session,
      witness: "belt",
      cursor: 371,
      intent: "timeline",
      pins: [],
    });
    expect(narration).not.toBeNull();
    expect(narration!.kind).toBe("testimony");
    if (narration!.kind === "testimony") {
      expect(narration!.claims.length).toBeGreaterThan(0);
    }

    const freeText = await askScadaWitness({
      session,
      witness: "belt",
      cursor: 371,
      questionText: "When did the conveyor speed drop?",
      pins: [],
      seanceOnline: true,
    });
    expect(freeText?.kind).toBe("testimony");

    const probed = await probeLiveScadaEndpoint(50);
    expect(typeof probed).toBe("boolean");

    soundEngine.startCalmTheme();
    soundEngine.setMuted(true);
    expect(soundEngine.isMuted()).toBe(true);
    soundEngine.setMuted(false);
  });
});
