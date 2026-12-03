import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { CheckerResult, HypothesisId } from "../ghost/engine/checker/types";
import type { Narration, QuestionIntent } from "../ghost/engine/narrator/types";
import type { Witness } from "../ghost/sim";
import {
  askScadaWitness,
  evaluateScadaHypothesis,
  getScadaSession,
  getVisibleEvidenceAtCursor,
  getWireTapAtCursor,
  probeLiveScadaEndpoint,
  speakWitnessNarration,
  stopWitnessSpeech,
  wallClock,
  WITNESSES,
  WITNESS_NAMES,
} from "../sim/scadaBridge";
import {
  applyGuidedStep,
  getGuideProgress,
  getStepItems,
  guideWhyText,
  isClueAvailable,
  unpinSlot,
  verdictCursorFor,
  verdictExplanation,
  type GuideSlot,
} from "../sim/scadaGuide";

interface ScadaTerminalModalProps {
  solved: boolean;
  muted?: boolean;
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
  muted = false,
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
  const [endpointAvailable, setEndpointAvailable] = useState<boolean>(false);
  const [seanceOnline, setSeanceOnline] = useState<boolean>(true);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [customQuestion, setCustomQuestion] = useState<string>("");
  const [asking, setAsking] = useState<boolean>(false);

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
    void probeLiveScadaEndpoint().then((ok) => {
      if (active) setEndpointAvailable(ok);
    });
    return () => {
      active = false;
      stopWitnessSpeech();
    };
  }, []);

  useEffect(() => {
    if (muted || !voiceEnabled) {
      stopWitnessSpeech();
    }
  }, [muted, voiceEnabled]);

  useEffect(() => {
    let active = true;
    void askScadaWitness({
      session,
      witness,
      cursor,
      intent: "observe",
      pins,
      seanceOnline: seanceOnline && endpointAvailable,
      verdict,
    }).then((res) => {
      if (!active) return;
      setNarration(res);
    });
    return () => {
      active = false;
    };
  }, [session, witness, cursor, pins, seanceOnline, endpointAvailable, verdict]);

  useEffect(() => {
    if (narration && voiceEnabled && !muted) {
      speakWitnessNarration(narration, witness, true);
    }
  }, [narration, witness, voiceEnabled, muted]);

  const togglePin = (id: string) => {
    setPins((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const askIntent = async (intent: QuestionIntent) => {
    setAsking(true);
    try {
      const res = await askScadaWitness({
        session,
        witness,
        cursor,
        intent,
        pins,
        seanceOnline: seanceOnline && endpointAvailable,
        verdict,
      });
      if (res) {
        setNarration(res);
        if (voiceEnabled && !muted) {
          speakWitnessNarration(res, witness, true);
        }
      }
    } finally {
      setAsking(false);
    }
  };

  const submitCustomQuestion = async (e: FormEvent) => {
    e.preventDefault();
    const q = customQuestion.trim();
    if (!q || asking) return;
    setAsking(true);
    try {
      const res = await askScadaWitness({
        session,
        witness,
        cursor,
        questionText: q,
        pins,
        seanceOnline: seanceOnline && endpointAvailable,
        verdict,
      });
      if (res) {
        setNarration(res);
        setCustomQuestion("");
        if (voiceEnabled && !muted) {
          speakWitnessNarration(res, witness, true);
        }
      }
    } finally {
      setAsking(false);
    }
  };

  const ledger = session.run.ledger;
  const progress = useMemo(() => getGuideProgress(ledger, pins, solved), [ledger, pins, solved]);
  const stepItems = getStepItems(progress);
  const why = guideWhyText(progress, cursor);

  const runCheck = (h: HypothesisId, at: number) => {
    const res = evaluateScadaHypothesis({ session, cursor: at, hypothesis: h, pins });
    setVerdict(res);
    if (!res) return;
    if (res.verdict === "supported" && h === "H3-jam") {
      onSolve();
    } else if (res.verdict === "contradicted") {
      onWrongVerdict();
    }
  };

  const runAccusation = () => runCheck(hypothesis, cursor);

  const runGuidedStep = (slot: GuideSlot) => {
    setCursor(slot.t);
    setWitness(slot.witness);
    setPins((prev) => applyGuidedStep(prev, slot));
  };

  const confirmGuidedVerdict = () => {
    if (solved) return;
    const at = verdictCursorFor(ledger, pins, cursor);
    setCursor(at);
    setHypothesis("H3-jam");
    runCheck("H3-jam", at);
  };

  const testimony = narration?.kind === "testimony" ? narration : null;
  const liveActive = seanceOnline && endpointAvailable;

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
          <div className="scada-header-controls">
            <button
              type="button"
              className={`scada-pill ${liveActive ? "online" : ""}`}
              onClick={() => setSeanceOnline((v) => !v)}
              title="Toggle live /api/narrate Gemini Séance vs offline grounded testimony"
            >
              {endpointAvailable
                ? seanceOnline
                  ? "SEANCE: LIVE AI"
                  : "SEANCE: OFFLINE"
                : "SEANCE: OFFLINE CACHE"}
            </button>
            <button
              type="button"
              className={`scada-pill ${voiceEnabled && !muted ? "online" : ""}`}
              onClick={() => setVoiceEnabled((v) => !v)}
              title="Toggle spoken machine & witness voice synthesis"
            >
              {voiceEnabled && !muted ? "VOICE: ON" : "VOICE: OFF"}
            </button>
            <button type="button" className="scada-close" onClick={onClose}>
              [ESC / CLOSE]
            </button>
          </div>
        </div>

        <ol className="scada-steps" aria-label="Root cause proof steps">
          {stepItems.map((st) => (
            <li
              key={st.label}
              className={`scada-step is-${st.state}`}
              aria-current={st.state === "current" ? "step" : undefined}
            >
              {st.state === "done" ? "✓ " : ""}
              {st.label}
            </li>
          ))}
        </ol>

        <div className="scada-guide-grid">
          <section className="scada-talking" aria-live="polite">
            <div className="scada-talking-head">PABRIK BISA BICARA • THE FACTORY SPEAKS</div>
            <div className="scada-talking-name">
              {WITNESS_NAMES[witness]} @ {wallClock(cursor)}
              {voiceEnabled && !muted && testimony ? (
                <span className="scada-speaking-dot">● SPEAKING</span>
              ) : null}
              {testimony && !muted && (
                <button
                  type="button"
                  className="scada-speak-btn"
                  onClick={() => speakWitnessNarration(testimony, witness, true)}
                >
                  🔊 SPEAK
                </button>
              )}
            </div>
            {testimony ? (
              testimony.claims.map((c, idx) => (
                <p key={idx} className="scada-claim">
                  “{c.text}”{" "}
                  <span className="scada-cites">[{c.evidence_ids.join(", ")}]</span>
                </p>
              ))
            ) : (
              <p className="scada-muted">
                No testimony logged for this witness before {wallClock(cursor)}.
              </p>
            )}
            {testimony?.unsupported && (
              <div className="scada-stamp-unsupported">
                UNSUPPORTED SPECULATION — CITATION CAGED
              </div>
            )}
            <div className="scada-testimony-meta">
              <span>
                MODE:{" "}
                {testimony?.source === "live"
                  ? "LIVE GEMINI"
                  : `OFFLINE (${testimony?.source ?? "silent"})`}
              </span>
            </div>
            <div className="scada-why">
              <strong>WHY THIS MATTERS:</strong> {why}
            </div>
          </section>

          <section className="scada-board">
            <div className="scada-sec-label">PROOF BOARD</div>
            {progress.fills.map((f) => {
              const filled = f.entries[0];
              const isNext = progress.next?.id === f.slot.id;
              return (
                <button
                  type="button"
                  key={f.slot.id}
                  className={`scada-slot${filled ? " is-filled" : ""}${isNext ? " is-next" : ""}`}
                  disabled={!filled}
                  onClick={() => setPins((prev) => unpinSlot(ledger, prev, f.slot))}
                  title={filled ? "Click to unpin" : "Empty"}
                >
                  <span className="scada-slot-label">{f.slot.board}</span>
                  <span>
                    {filled ? `${filled.id} (${wallClock(filled.t)}) — ${filled.summary}` : "— empty —"}
                  </span>
                </button>
              );
            })}

            {progress.step !== "solved" && progress.next && (
              <button
                type="button"
                className="scada-cta"
                disabled={!isClueAvailable(ledger, progress.next) || asking}
                onClick={() => progress.next && runGuidedStep(progress.next)}
              >
                {isClueAvailable(ledger, progress.next)
                  ? progress.next.cta
                  : "Clue unavailable in this run — use Advanced"}
              </button>
            )}

            {progress.step === "verdict" && (
              <div className="scada-verdict-panel">
                <div className="scada-h3-highlight">H3: Conveyor jammed</div>
                <p>{verdictExplanation(progress)}</p>
                <button type="button" className="scada-cta" onClick={confirmGuidedVerdict}>
                  CONFIRM VERDICT &amp; UNLOCK OVERRIDE
                </button>
              </div>
            )}
            {progress.step === "solved" && <div className="scada-coroner">{why}</div>}
          </section>
        </div>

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

        <details className="scada-advanced">
          <summary>[Advanced: Inspect Raw {visibleEvidence.length} PLC Logs &amp; Modbus FC03]</summary>
          <div className="scada-replay">
            <div className="scada-clock">
              REPLAY CURSOR: <strong>{wallClock(cursor)}</strong> (t={cursor}s)
            </div>
            <div className="scada-replay-btns">
              <button type="button" onClick={() => setCursor(370)}>Jump 01:56:10 (Normal)</button>
              <button type="button" onClick={() => setCursor((c) => Math.max(0, c - 1))}>-1 s</button>
              <button type="button" onClick={() => setCursor((c) => Math.min(900, c + 1))}>+1 s</button>
              <button type="button" onClick={() => setCursor(380)}>Jump 01:56:20 (Torque)</button>
              <button type="button" onClick={() => setCursor(605)}>02:00:05 (Trip)</button>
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
              <div className="scada-sec-label">1. INTERROGATE FACTORY &amp; WITNESSES (UP TO CURSOR)</div>
              <div className="scada-witness-tabs">
                {WITNESSES.map((w) => (
                  <button
                    type="button"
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
                  <button type="button" key={q.intent} disabled={asking} onClick={() => void askIntent(q.intent)}>
                    {q.label}
                  </button>
                ))}
              </div>

              <form className="scada-ask-form" onSubmit={(e) => void submitCustomQuestion(e)}>
                <input
                  type="text"
                  className="scada-ask-input"
                  maxLength={240}
                  value={customQuestion}
                  onChange={(e) => setCustomQuestion(e.target.value)}
                  placeholder={`Ask ${WITNESS_NAMES[witness]} directly (e.g. "Did speed drop first?")`}
                />
                <button type="submit" disabled={asking || !customQuestion.trim()}>
                  {asking ? "..." : "ASK"}
                </button>
              </form>

              <div className="scada-sec-label">
                2. PIN EVIDENCE AT {wallClock(cursor)} ({visibleEvidence.length} visible)
              </div>
              <div className="scada-evidence-list">
                {visibleEvidence.slice(-14).reverse().map((ev) => {
                  const pinned = pins.includes(ev.id);
                  return (
                    <button
                      type="button"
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
                  <div className="scada-muted">No pins yet. Use the Proof Board above or pin raw evidence below.</div>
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
                    type="button"
                    key={h.id}
                    className={hypothesis === h.id ? "active" : ""}
                    onClick={() => setHypothesis(h.id)}
                  >
                    <strong>{h.label}</strong>
                    <small>{h.tag}</small>
                  </button>
                ))}
              </div>
              <button type="button" className="scada-accuse-btn" onClick={runAccusation}>
                RUN DETERMINISTIC CAUSAL CHECKER
              </button>
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
