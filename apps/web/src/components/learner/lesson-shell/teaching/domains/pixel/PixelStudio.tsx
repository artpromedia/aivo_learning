"use client";

import { PixelEvalStateView, type PixelEvalState } from "./PixelEvalStateView";
import * as React from "react";
import { useTeachingTelemetry } from "../../TeachingTelemetry";
import { useTranslations } from "next-intl";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { PixelStateView, type PixelDisplayModel, type PixelState } from "./PixelStateView";
import { PixelEventStateView, type PixelEventState } from "./PixelEventStateView";
import { PixelTraceStateView, type PixelTraceState } from "./PixelTraceStateView";
import { PixelDebugStateView, type PixelDebugState } from "./PixelDebugStateView";
import { PixelStructureStateView, type PixelStructureState } from "./PixelStructureStateView";
import { PixelAlgorithmStateView, type PixelAlgorithmState } from "./PixelAlgorithmStateView";

import { PixelModuleStateView, type PixelModuleState } from "./PixelModuleStateView";

import { PixelUiStateView, type PixelUiState } from "./PixelUiStateView";
import { PixelDeviceStateView, type PixelDeviceState } from "./PixelDeviceStateView";
import { PixelChangeStateView, type PixelChangeState } from "./PixelChangeStateView";
import { PixelAccessStateView, type PixelAccessState } from "./PixelAccessStateView";
import { PixelNetworkStateView, type PixelNetworkState } from "./PixelNetworkStateView";
import { PixelQueryStateView, type PixelQueryState } from "./PixelQueryStateView";

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "done";
const stages: Stage[] = ["model", "guided", "misconception", "reteach", "fresh", "done"];
export function PixelStudio(props: TeachingStudioProps) {
  return <CommandGridStudio key={props.segment.segmentId} {...props} />;
}
function CommandGridStudio({ segment, tutor, interestSlug, largeText, reducedMotion, awaitingNext, cursorKey, onSpeak, onDone }: TeachingStudioProps) {
  const telemetry = useTeachingTelemetry();
  const attempts = React.useRef({ picks: 0, hints: 0 });
  const t = useTranslations("learner.lesson.teaching"), s = useTranslations("learner.lesson.teaching.domains.pixel");
  const model = segment.model as unknown as PixelDisplayModel<PixelState | PixelEventState | PixelTraceState | PixelDebugState | PixelStructureState | PixelAlgorithmState | PixelModuleState | PixelUiState | PixelQueryState | PixelNetworkState | PixelAccessState | PixelChangeState | PixelDeviceState | PixelEvalState>;
  const [cursor, setCursor] = React.useState<{ stage: Stage; beat: number; plain: boolean }>(() => {
    try {
      const saved = JSON.parse(cursorKey ? window.sessionStorage.getItem(cursorKey) ?? "null" : "null");
      if (saved?.segmentId === segment.segmentId && stages.includes(saved.stage) && Number.isInteger(saved.beat)) return { stage: saved.stage, beat: Math.max(0, Math.min(saved.beat, (saved.stage === "reteach" ? model.misconception.reteach : model.beats).length - 1)), plain: saved.plain === true };
    } catch { /* memory-only cursor */ }
    return { stage: "model", beat: 0, plain: false };
  });
  const [showAll, setShowAll] = React.useState(false), [playing, setPlaying] = React.useState(false);
  const [pick, setPick] = React.useState<number | null>(null), [claim, setClaim] = React.useState<boolean | null>(null);
  const done = React.useRef(false), osReduced = useMediaFlag("(prefers-reduced-motion: reduce)", false);
  const reduced = reducedMotion || osReduced;
  const serverRealized = "realization" in segment && segment.realization != null;
  const variant = serverRealized ? undefined : model.themes?.find(v => v.variant === interestSlug && v.variant !== "plain");
  const theme = cursor.plain ? undefined : variant;
  const realize = (text: string) => Object.entries(theme?.nouns ?? {}).reduce((out, [from, to]) => out.split(from).join(to), text);
  const stateView = (state: PixelState | PixelEventState | PixelTraceState | PixelDebugState | PixelStructureState | PixelAlgorithmState | PixelModuleState | PixelUiState | PixelQueryState | PixelNetworkState | PixelAccessState | PixelChangeState | PixelDeviceState | PixelEvalState) => "device" in state ? <PixelDeviceStateView state={state} /> : "change" in state ? <PixelChangeStateView state={state} /> : "evaluation" in state ? <PixelEvalStateView state={state} /> : "access" in state ? <PixelAccessStateView state={state} /> : "network" in state ? <PixelNetworkStateView state={state} /> : "query" in state ? <PixelQueryStateView state={state} /> : "ui" in state ? <PixelUiStateView state={state} /> : "module" in state ? <PixelModuleStateView state={state} /> : "algorithm" in state ? <PixelAlgorithmStateView state={state} /> : "structure" in state ? <PixelStructureStateView state={state} /> : "bench" in state ? <PixelDebugStateView state={state} /> : "language" in state ? <PixelTraceStateView state={state} /> : "world" in state ? <PixelEventStateView state={state} /> : <PixelStateView state={state} />;
  const move = (stage: Stage, beat = 0) => { attempts.current = { picks: 0, hints: 0 }; setCursor(c => ({ ...c, stage, beat })); setPick(null); setClaim(null); setPlaying(false); };
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach", beat = beats[cursor.beat]!;
  React.useEffect(() => {
    if (!inPlayer) return;
    const shown = showAll ? [...model.beats, ...model.misconception.reteach] : [beat];
    shown.forEach(b => {
      const reteach = model.misconception.reteach.includes(b);
      telemetry.beatViewed({ segmentId: segment.segmentId, beat: (reteach ? model.misconception.reteach : model.beats).indexOf(b), beatId: b.id, stage: reteach ? "reteach" : "model" });
    });
  }, [inPlayer, showAll, beat, model, segment.segmentId, telemetry]);
  React.useEffect(() => {
    if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId: segment.segmentId });
  }, [cursor.stage, segment.segmentId, telemetry]);
  const choose = (i: number) => {
    const task = cursor.stage === "guided" ? model.guided : model.misconception.fresh;
    const correct = i === task.correct;
    attempts.current.picks += 1;
    if (!correct) attempts.current.hints = 1;
    telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: attempts.current.picks, correct, hintIndex: attempts.current.hints });
    setPick(i);
  };
  const answerClaim = (answer: boolean) => {
    telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: model.misconception.id, correct: answer === model.misconception.claimHolds });
    setClaim(answer);
  };
  React.useEffect(() => { if (cursorKey) try { window.sessionStorage.setItem(cursorKey, JSON.stringify({ ...cursor, segmentId: segment.segmentId })); } catch { /* memory-only cursor */ } }, [cursor, cursorKey, segment.segmentId]);
  React.useEffect(() => {
    if (!playing || reduced || showAll || !inPlayer || cursor.beat >= beats.length - 1) { setPlaying(false); return; }
    const timer = window.setTimeout(() => setCursor(c => ({ ...c, beat: c.beat + 1 })), 5000);
    return () => window.clearTimeout(timer);
  }, [playing, reduced, showAll, inPlayer, cursor.beat, beats.length]);
  const button = (label: string, fn: () => void, id?: string, disabled = false) => <button type="button" className="min-h-11 max-w-full whitespace-pre-wrap break-words rounded-lg border-2 border-current px-4 py-2 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50" onClick={fn} data-testid={id} disabled={disabled}>{label}</button>;
  return <section className={`min-w-0 space-y-4 ${largeText ? "text-lg" : "text-base"}`} data-testid="teaching-studio" data-stage={cursor.stage}>
    <h3 className="font-bold">{t("tutorShowing", { tutor: tutor.name })} · {realize(model.construct)}</h3>
    {variant && button(s(cursor.plain ? "themedVersion" : "plainVersion"), () => setCursor(c => ({ ...c, plain: !c.plain })), "teaching-use-plain")}
    {showAll ? <><ol className="space-y-4" data-testid="teaching-static">{[...model.beats, ...model.misconception.reteach].map(b => <li key={b.id}>{stateView(b.state)}<p>{realize(b.caption)}</p>{b.why && <p>{t("why", { text: realize(b.why) })}</p>}</li>)}</ol>{button(t("backToPlayer"), () => setShowAll(false))}</> : inPlayer ? <>
      {stateView(beat.state)}<p aria-live="polite" data-testid="teaching-caption">{realize(beat.caption)}</p>{beat.why && <p>{t("why", { text: realize(beat.why) })}</p>}
      <p>{t("stepOf", { current: cursor.beat + 1, total: beats.length })}</p><div className="flex flex-wrap gap-2">
        {button(t("back"), () => move(cursor.stage, cursor.beat - 1), undefined, cursor.beat === 0)}
        {button(t("replay"), () => move(cursor.stage))}
        {button(t(playing ? "pause" : "play"), () => setPlaying(v => !v), "teaching-play", reduced || cursor.beat === beats.length - 1)}
        {onSpeak && button(t("hearStep"), () => onSpeak(realize(beat.caption)))}
        {button(t("allSteps"), () => { setPlaying(false); setShowAll(true); }, "teaching-all")}
        {cursor.beat < beats.length - 1 ? button(t("next"), () => move(cursor.stage, cursor.beat + 1), "teaching-next") : button(t(cursor.stage === "model" ? "yourTurn" : "tryNewOne"), () => move(cursor.stage === "model" ? "guided" : "fresh"), "teaching-your-turn")}
        {cursor.stage === "model" && button(t("skipToTurn"), () => { telemetry.skipped({ segmentId: segment.segmentId, stage: "model" }); move("guided"); }, "teaching-skip")}
      </div>
    </> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
      const task = cursor.stage === "guided" ? model.guided : model.misconception.fresh, right = pick === task.correct;
      return <><p>{realize(task.prompt)}</p>{stateView(task.state)}<div className="grid min-w-0 gap-2">{task.choices.map((c, i) => <React.Fragment key={i}>{button(c.label, () => choose(i), `teaching-choice-${i}`, right)}</React.Fragment>)}</div>
        {pick !== null && <p role="status" data-testid={right ? "teaching-guided-right" : "teaching-hint"}>{realize(right ? task.right : `${task.choices[pick]!.feedback} ${task.hints[0]}`)} {right && t("practiceNote")}</p>}
        {button(t("next"), () => move(cursor.stage === "guided" ? "misconception" : "done"), "teaching-guided-next", !right)}</>;
    })() : cursor.stage === "misconception" ? <>
      <p>{realize(model.misconception.prompt)}</p>{stateView(model.misconception.state)}<div className="flex flex-wrap gap-2">{button(t("yesItIs"), () => answerClaim(true), "teaching-claim-yes")}{button(t("noItIsNot"), () => answerClaim(false), "teaching-claim-no")}</div>
      {claim !== null && <p role="status">{realize(claim ? model.misconception.feedbackYes : model.misconception.feedbackNo)}</p>}{button(t("showWhy"), () => move("reteach"), "teaching-reteach", claim === null)}
    </> : <><p>{t("doneNote")}</p>{button(t("readyToPractice"), () => { if (!done.current && !awaitingNext) { done.current = true; onDone(); } }, "teaching-done", awaitingNext)}{button(t("watchAgain"), () => { done.current = false; move("model"); })}</>}
  </section>;
}
