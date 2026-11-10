import * as React from "react";
import { classifyTeachingOutcome, TEACHING_EVIDENCE_KINDS } from "@aivo/lesson-shell/client";
import { useTeachingTelemetry } from "../../TeachingTelemetry";
import type { Model } from "./view-types";
export const STAGES = ["model", "guided", "misconception", "reteach", "fresh", "create", "done"] as const;
export type Stage = typeof STAGES[number];
export interface Cursor { stage: Stage; beat: number }
export function restoreCursor(value: { stage: string; beat: number } | null | undefined, model: Model): Cursor {
  const stage = STAGES.find(s => s === value?.stage) ?? "model";
  const length = stage === "model" ? model.beats.length : stage === "reteach" ? model.misconception.reteach.length : 1;
  return { stage, beat: Math.max(0, Math.min(Number.isFinite(value?.beat) ? Math.trunc(value!.beat) : 0, length - 1)) };
}
export function cadencePracticeEvidence(correct: boolean, attempts: number, hintsUsed: number) {
  const evidence = classifyTeachingOutcome({ kind: "mcq", stage: "guided", purpose: "practice" }, { result: correct ? "correct" : "incorrect", attempts, hintsUsed, masteryDelta: 0, practice: "guided" });
  if (!TEACHING_EVIDENCE_KINDS.includes(evidence.kind) || evidence.masteryEligible) throw new Error("CADENCE practice must remain unscored");
  return evidence;
}
export function useCadence(model: Model, segmentId: string, initial?: { stage: string; beat: number } | null, onCursorChange?: (cursor: Cursor) => void, reduced = true) {
  const [cursor, setCursor] = React.useState(() => restoreCursor(initial, model));
  const [showAll, setShowAll] = React.useState(false), [playing, setPlaying] = React.useState(false);
  const [pick, setPick] = React.useState<number | null>(null), [hints, setHints] = React.useState(0), [claim, setClaim] = React.useState<boolean | null>(null);
  const [artifact, setArtifact] = React.useState<string | null>(null), [reflection, setReflection] = React.useState(""), [saved, setSaved] = React.useState(false);
  const telemetry = useTeachingTelemetry(), attempts = React.useRef(0), picked = React.useRef<number | null>(null), claimed = React.useRef(false);
  const notify = React.useRef(onCursorChange); notify.current = onCursorChange;
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const player = cursor.stage === "model" || cursor.stage === "reteach", beat = beats[cursor.beat] ?? beats[0]!;
  const task = cursor.stage === "fresh" ? model.misconception.fresh : model.guided;
  const move = (stage: Stage, index = 0) => { setCursor(restoreCursor({ stage, beat: index }, model)); setPlaying(false); setShowAll(false); setPick(null); setHints(0); setClaim(null); attempts.current = 0; picked.current = null; claimed.current = false; };
  React.useEffect(() => { notify.current?.(cursor); }, [cursor]);
  const seen = React.useRef(new Set<string>());
  const priorReteach = React.useRef(false);
  React.useEffect(() => {
    if (player) (showAll ? beats : [beat]).forEach(b => {
      const index = beats.indexOf(b), key = cursor.stage + ":" + index;
      if (!seen.current.has(key)) { seen.current.add(key); telemetry.beatViewed({ segmentId, beat: index + (cursor.stage === "reteach" ? model.beats.length : 0), beatId: b.id, stage: cursor.stage }); }
    });
    const reteach = cursor.stage === "reteach";
    if (reteach && !priorReteach.current) telemetry.reteachViewed({ segmentId, taskId: model.guided.id });
    priorReteach.current = reteach;
  }, [cursor.stage, beat, beats, model, player, segmentId, showAll, telemetry]);
  React.useEffect(() => {
    if (!playing || reduced || !player || showAll || cursor.beat >= beats.length - 1) { setPlaying(false); return; }
    const timer = setTimeout(() => setCursor(c => ({ ...c, beat: c.beat + 1 })), 5000);
    return () => clearTimeout(timer);
  }, [playing, reduced, player, showAll, cursor.beat, beats.length]);
  function choose(index: number) {
    if (picked.current === task.correct) return;
    attempts.current++;
    const correct = index === task.correct, hintIndex = correct ? hints : Math.min(hints + 1, task.hints.length);
    cadencePracticeEvidence(correct, attempts.current, hintIndex);
    telemetry.guidedAttempt({ segmentId, taskId: task.id, pickedCount: attempts.current, correct, hintIndex });
    picked.current = index; setPick(index); setHints(hintIndex);
  }
  function answerClaim(value: boolean) {
    if (claimed.current) return;
    claimed.current = true; setClaim(value);
    telemetry.misconceptionAnswered({ segmentId, claimId: model.misconception.id, correct: value === model.misconception.claimHolds });
  }
  return { cursor, beats, beat, player, task, showAll, playing, setPlaying, setShowAll, pick, hints, claim, choose, answerClaim, move, artifact, setArtifact, reflection, setReflection, saved, setSaved,
    skip() { telemetry.skipped({ segmentId, stage: cursor.stage }); move("guided"); } };
}
