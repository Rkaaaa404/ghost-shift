import { useEffect, useMemo, useState } from "react";
import type { CheckerResult, HypothesisId } from "../ghost/engine/checker/types";
import type { Narration, QuestionIntent } from "../ghost/engine/narrator/types";
import type { Witness } from "../ghost/sim";
import {
  askScadaWitness,
  evaluateScadaHypothesis,
  getScadaSession,
  getVisibleEvidenceAtCursor,
  getWireTapAtCursor,
  wallClock,
  WITNESSES,
  WITNESS_NAMES,
} from "../sim/scadaBridge";

interface ScadaTerminalModalProps {
  solved: boolean;
  onSolve: () => void;
  onWrongVerdict: () => void;
  onClose: () => void;
}

const HYPOTHESIS_OPTIONS: Array<{ id: HypothesisId; label: string; tag: string }> = [
  { id: "H1-motor-thermal", label: "H1: Motor thermal failure", tag: "Night shift's blame" },
  { id: "H2-bearing", label: "H2: Bearing seizure", tag: "Mechanical wear decoy" },
  { id: "H3-jam", label: "H3: Conveyor jammed", tag: "Speed collapse -> strain" },
];

const QUICK_INTENTS: Array<{ intent: QuestionIntent; label: string }> = [
  { intent: "observe", label: "What did you observe?" },
  { intent: "timeline", label: "When did things change?" },
  { intent: "accuse", label: "Was the motor to blame?" },
];

export function ScadaTerminalModal({
  solved,
  onSolve,
  onWrongVerdict,
  onClose,
}: ScadaTerminalModalProps) {
  const session = useMemo(() => getScadaSession(), []);
  // Start at 02:01:00 (t = 660s) right after the 02:00:05 thermal trip
  const [cursor, setCursor] = useState<number>(660);
  const [witness, setWitness] = useState<Witness>("belt");
  const [pins, setPins] = useState<string[]>([]);
  const [hypothesis, setHypothesis] = useState<HypothesisId>("H1-motor-thermal");
  const [narration, setNarration] = useState<Narration | null>(null);
  const [verdict, setVerdict] = useState<CheckerResult | null>(null);

  const wireTap = useMemo(
    () => getWireTapAtCursor(session.run, cursor),
    [session, cursor]
  );
  const visibleEvidence = useMemo(
    () => getVisibleEvidenceAtCursor(session.run, cursor, witness),
    [session, cursor, witness]
  );

  useEffect(() => {
    let active = true;
    void askScadaWitness({
      session,
      witness,
      cursor,
      intent: "observe",
      pins,
    }).then((res) => {
      if (active) setNarration(res);
    });
    return () => {
      active = false;
    };
  }, [session, witness, cursor, pins]);

  const togglePin = (id: string) => {
    setPins((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const askIntent = async (intent: QuestionIntent) => {
    const res = await askScadaWitness({
      session,
      witness,
      cursor,
      intent,
      pins,
    });
    if (res) setNarration(res);
  };

  const runAccusation = () => {
    const res = evaluateScadaHypothesis({
      session,
      cursor,
      hypothesis,
      pins,
    });
    setVerdict(res);
    if (!res) return;
    if (res.verdict === "supported" && hypothesis === "H3-jam") {
      onSolve();
    } else if (res.verdict === "contradicted") {
      onWrongVerdict();
    }
  };

  const testimony = narration?.kind === "testimony" ? narration : null;

  return (
    <div className="scada-overlay" onClick={(e) => e.stopPropagation()}>
      <div className="scada-terminal">
        <div className="scada-header">
          <div>
            <span className="scada-badge">SIMULATED INCIDENT • GHOST SHIFT PLC</span>
            <h2 className="scada-title">
              LINE 3 SCADA &amp; MODBUS FC03 TERMINAL
              {solved ? " [ROOT CAUSE VERIFIED]" : ""}
            </h2>
          </div>
          <button className="scada-close" onClick={onClose}>
            [ESC / CLOSE]
          </button>
        </div>

        <div className="scada-replay">
          <div className="scada-clock">
            REPLAY CURSOR: <strong>{wallClock(cursor)}</strong> (t={cursor}s)
          </div>
          <div className="scada-replay-btns">
            <button onClick={() => setCursor(370)}>Jump 01:56:10 (Normal)</button>
            <button onClick={() => setCursor((c) => Math.max(0, c - 1))}>-1 s</button>
            <button onClick={() => setCursor((c) => Math.min(900, c + 1))}>+1 s</button>
            <button onClick={() => setCursor(380)}>Jump 01:56:20 (Torque)</button>
            <button onClick={() => setCursor(605)}>02:00:05 (Trip)</button>
          </div>
          <input
            type="range"
            min={0}
            max={900}
            value={cursor}
            onChange={(e) => setCursor(Number(e.target.value))}
            style={{ width: "100%", accentColor: "#6ad8ff" }}
          />
          {wireTap && (
            <div className="scada-wiretap">
              <span>MODBUS FC03 WIRE TAP:</span>{" "}
              <code>{wireTap.hex}</code> → <span>{wireTap.decoded}</span>
            </div>
          )}
        </div>

        <div className="scada-grid">
          <div className="scada-col">
            <div className="scada-sec-label">1. QUESTION WITNESSES (UP TO CURSOR)</div>
            <div className="scada-witness-tabs">
              {WITNESSES.map((w) => (
                <button
                  key={w}
                  className={w === witness ? "active" : ""}
                  onClick={() => setWitness(w)}
                >
                  {WITNESS_NAMES[w]}
                </button>
              ))}
            </div>

            <div className="scada-intents">
              {QUICK_INTENTS.map((q) => (
                <button key={q.intent} onClick={() => void askIntent(q.intent)}>
                  {q.label}
                </button>
              ))}
            </div>

            <div className="scada-testimony">
              <div className="scada-testimony-meta">
                <span>{WITNESS_NAMES[witness]}</span>
                <span>MODE: SEANCE OFFLINE ({testimony?.source ?? "silent"})</span>
              </div>
              {testimony ? (
                testimony.claims.map((c, idx) => (
                  <p key={idx} className="scada-claim">
                    “{c.text}”{" "}
                    <span className="scada-cites">
                      [{c.evidence_ids.join(", ")}]
                    </span>
                  </p>
                ))
              ) : (
                <p className="scada-muted">No testimony logged for this witness before {wallClock(cursor)}.</p>
              )}
              {testimony?.unsupported && (
                <div className="scada-stamp-unsupported">
                  UNSUPPORTED SPECULATION — CITATION CAGED
                </div>
              )}
            </div>

            <div className="scada-sec-label">
              2. PIN EVIDENCE AT {wallClock(cursor)} ({visibleEvidence.length} visible)
            </div>
            <div className="scada-evidence-list">
              {visibleEvidence.slice(-14).reverse().map((ev) => {
                const pinned = pins.includes(ev.id);
                return (
                  <button
                    key={ev.id}
                    className={`scada-ev-item ${pinned ? "pinned" : ""}`}
                    onClick={() => togglePin(ev.id)}
                  >
                    <span>
                      <strong>{ev.id}</strong> ({wallClock(ev.t)}) — {ev.summary}
                    </span>
                    <span>{pinned ? "✓ PINNED" : "+ PIN"}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="scada-col">
            <div className="scada-sec-label">
              3. PINNED PROOF LEDGER ({pins.length} PINS)
            </div>
            <div className="scada-pins-box">
              {pins.length === 0 ? (
                <div className="scada-muted">
                  Hint: Rewind to 01:56:10 (Belt normal), +1s to 01:56:11 (Belt speed drop), and 01:56:20 (Logbook torque warning), then pin all 3!
                </div>
              ) : (
                pins.map((id) => (
                  <span key={id} className="scada-pin-chip" onClick={() => togglePin(id)}>
                    {id} ×
                  </span>
                ))
              )}
            </div>

            <div className="scada-sec-label">4. ACCUSE ROOT CAUSE (CAUSAL CHECKER)</div>
            <div className="scada-hypotheses">
              {HYPOTHESIS_OPTIONS.map((h) => (
                <button
                  key={h.id}
                  className={hypothesis === h.id ? "active" : ""}
                  onClick={() => setHypothesis(h.id)}
                >
                  <strong>{h.label}</strong>
                  <small>{h.tag}</small>
                </button>
              ))}
            </div>
            <button className="scada-accuse-btn" onClick={runAccusation}>
              RUN DETERMINISTIC CAUSAL CHECKER
            </button>

            {verdict && (
              <div className={`scada-verdict ${verdict.verdict}`}>
                <div className="scada-verdict-title">
                  VERDICT: {verdict.verdict.toUpperCase()}
                </div>
                {verdict.contradictingIds.length > 0 && (
                  <div className="scada-evidence-callout">
                    Contradicted by:{" "}
                    {verdict.contradictingIds
                      .map((id) => {
                        const e = session.run.ledger.byId(id);
                        return e ? `${id} (${e.summary})` : id;
                      })
                      .join("; ")}
                  </div>
                )}
                {verdict.missingEvidence.length > 0 && (
                  <div className="scada-evidence-callout">
                    Missing proof:{" "}
                    {verdict.missingEvidence
                      .map((m) => `${m.condition} (${m.candidateIds[0] ?? "evidence"})`)
                      .join(" | ")}
                  </div>
                )}
                {verdict.report && (
                  <div className="scada-coroner">
                    <strong>CORONER&apos;S CAUSAL CHAIN VERIFIED ({verdict.report.steps.length} steps):</strong>{" "}
                    Factory Floodlight Override Breaker &amp; Dawn 911 Rescue are now UNLOCKED!
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
