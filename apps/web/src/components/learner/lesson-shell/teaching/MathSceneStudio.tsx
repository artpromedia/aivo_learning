"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import type { MathSceneModel, TeachingSegment, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { FOCUS_RING, PRIMARY_CTA_STYLE } from "../identity";
import { MathSceneView } from "./MathSceneView";
import { useTeachingTelemetry } from "./TeachingTelemetry";

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "done";
interface Cursor { stage: Stage; beat: number }
interface Props {
  segment: TeachingSegment;
  tutor: TutorShellIdentity;
  largeText: boolean;
  reducedMotion: boolean;
  awaitingNext: boolean;
  cursorKey?: string | null;
  onSpeak?: (text: string) => void;
  onDone: () => void;
}

function restore(key?: string | null): Partial<Cursor> | null {
  if (!key || typeof window === "undefined") return null;
  try { return JSON.parse(window.sessionStorage.getItem(key) ?? "null") as Partial<Cursor> | null; } catch { return null; }
}

export function MathSceneStudio({ segment, tutor, largeText, reducedMotion: reducedPref, awaitingNext, cursorKey, onSpeak, onDone }: Props) {
  const telemetry = useTeachingTelemetry();
  const t = useTranslations("learner.lesson.teaching");
  const osReduced = useMediaFlag("(prefers-reduced-motion: reduce)", false);
  const reducedMotion = reducedPref || osReduced;
  const model = segment.model as MathSceneModel;
  const [cursor, setCursor] = React.useState<Cursor>(() => {
    const saved = restore(cursorKey);
    const stage = saved?.stage ?? "model";
    return { stage, beat: Math.max(0, Math.min(saved?.beat ?? 0, stage === "reteach" ? (model.misconception?.reteach.length ?? 1) - 1 : model.beats.length - 1)) };
  });
  const [playing, setPlaying] = React.useState(false);
  const [showAll, setShowAll] = React.useState(false);
  const [choice, setChoice] = React.useState<number | null>(null);
  const [fails, setFails] = React.useState(0);
  const [claim, setClaim] = React.useState<"yes" | "no" | null>(null);
  const doneCalled = React.useRef(false);

  React.useEffect(() => {
    if (!cursorKey) return;
    try { window.sessionStorage.setItem(cursorKey, JSON.stringify(cursor)); } catch { /* cursor remains in memory */ }
  }, [cursor, cursorKey]);
  const setStage = (stage: Stage, beat = 0) => {
    setPlaying(false);
    setChoice(null);
    setFails(0);
    setClaim(null);
    setCursor({ stage, beat });
  };
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach";
  const beats = cursor.stage === "reteach" ? (model.misconception?.reteach ?? []) : model.beats;
  const beat = inPlayer ? beats[cursor.beat] : undefined;
  const last = cursor.beat >= beats.length - 1;
  React.useEffect(() => {
    if (beat) telemetry.beatViewed({ segmentId: segment.segmentId, beat: cursor.beat, beatId: beat.id, stage: cursor.stage });
  }, [beat, cursor.beat, cursor.stage, segment.segmentId, telemetry]);
  React.useEffect(() => {
    if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId: segment.segmentId });
  }, [cursor.stage, segment.segmentId, telemetry]);
  React.useEffect(() => {
    if (!playing || !inPlayer || last || reducedMotion) { if (playing) setPlaying(false); return; }
    const id = window.setTimeout(() => setCursor((c) => ({ ...c, beat: c.beat + 1 })), 5000);
    return () => window.clearTimeout(id);
  }, [playing, inPlayer, last, reducedMotion, cursor.beat]);

  const button = cn("inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border-2 bg-card px-4 font-heading text-sm font-bold", FOCUS_RING);
  const buttonStyle = { borderColor: tutor.border, color: tutor.color };
  const body = cn("font-rounded font-semibold leading-relaxed text-ink", largeText ? "text-lg" : "text-base");
  const header = <span className="rounded-pill px-3 py-1 text-xs font-extrabold text-ink-inverse" style={{ background: tutor.color }} data-testid="teaching-mode">{t(cursor.stage === "model" ? "tutorShowing" : "together", { tutor: tutor.name })}</span>;
  const allBeats = [...model.beats, ...(model.misconception?.reteach ?? [])];

  if (showAll) return (
    <section className="space-y-4" data-testid="teaching-static" aria-label={t("allSteps")}>
      <ol className="space-y-4">{allBeats.map((item, i) => <li key={item.id} className="space-y-2">
        <p className="text-xs font-extrabold text-muted">{t("stepOf", { current: i + 1, total: allBeats.length })}</p>
        <MathSceneView kind={model.kind} state={item.state} reducedMotion largeText={largeText} />
        <p className={body}>{item.caption}</p>
        {item.why && <p className="text-sm font-bold text-muted">{t("why", { text: item.why })}</p>}
      </li>)}</ol>
      <button type="button" className={button} style={buttonStyle} data-testid="teaching-static-back" onClick={() => setShowAll(false)}>{t("backToPlayer")}</button>
    </section>
  );

  if (inPlayer && beat) return (
    <section className="space-y-4" data-testid="teaching-studio" data-stage={cursor.stage} data-beat={beat.id}>
      {header}
      <MathSceneView kind={model.kind} state={beat.state} reducedMotion={reducedMotion} largeText={largeText} />
      <div className="rounded-lg border-l-4 bg-card px-4 py-3" style={{ borderColor: tutor.color }}>
        <p className={body} aria-live="polite" data-testid="teaching-caption">{beat.caption}</p>
        {beat.why && <p className="mt-1.5 text-sm font-bold text-muted">{t("why", { text: beat.why })}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-extrabold text-muted" data-testid="teaching-step">{t("stepOf", { current: cursor.beat + 1, total: beats.length })}</span>
        <button type="button" className={button} style={buttonStyle} disabled={cursor.beat === 0} onClick={() => setCursor((c) => ({ ...c, beat: Math.max(0, c.beat - 1) }))}>{t("back")}</button>
        {!reducedMotion && !last && <button type="button" className={button} style={buttonStyle} aria-pressed={playing} onClick={() => setPlaying((v) => !v)}>{playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}{playing ? t("pause") : t("play")}</button>}
        <button type="button" className={button} style={buttonStyle} onClick={() => setCursor((c) => ({ ...c, beat: 0 }))} disabled={cursor.beat === 0}><RotateCcw className="size-4" aria-hidden />{t("replay")}</button>
        {onSpeak && <button type="button" className={button} style={buttonStyle} onClick={() => onSpeak(beat.caption)}><Volume2 className="size-4" aria-hidden />{t("hearStep")}</button>}
        <button type="button" className={button} style={buttonStyle} data-testid="teaching-show-all" onClick={() => setShowAll(true)}>{t("allSteps")}</button>
      </div>
      <div className="flex flex-wrap gap-2">
        {last ? <button type="button" className={cn("min-h-[52px] rounded-lg px-7 font-heading text-base font-bold text-ink-inverse", FOCUS_RING)} style={PRIMARY_CTA_STYLE} onClick={() => setStage(cursor.stage === "model" ? "guided" : "fresh")} data-testid="teaching-your-turn">{cursor.stage === "model" ? t("yourTurn") : t("tryNewOne")}</button> :
          <button type="button" className={cn("min-h-[52px] rounded-lg px-7 font-heading text-base font-bold text-ink-inverse", FOCUS_RING)} style={PRIMARY_CTA_STYLE} onClick={() => setCursor((c) => ({ ...c, beat: c.beat + 1 }))} data-testid="teaching-next">{t("next")}</button>}
        {cursor.stage === "model" && !last && <button type="button" className={button} style={buttonStyle} onClick={() => { telemetry.skipped({ segmentId: segment.segmentId, stage: "model" }); setStage("guided"); }}>{t("skipToTurn")}</button>}
      </div>
    </section>
  );

  if (cursor.stage === "guided" || cursor.stage === "fresh") {
    const task = cursor.stage === "guided" ? model.guided : (model.misconception?.fresh ?? model.guided);
    return <section className="space-y-4" data-testid="teaching-studio" data-stage={cursor.stage} data-task={task.id}>
      {header}<p className={body}>{task.prompt}</p>
      {task.state && <MathSceneView kind={model.kind} state={task.state} reducedMotion={reducedMotion} largeText={largeText} />}
      <div className="grid gap-2 sm:grid-cols-2">
        {task.choices.map((item, i) => <button key={`${item.label}-${i}`} type="button" className={cn(button, "min-h-20 flex-col")} style={buttonStyle} data-testid={`teaching-choice-${i}`} disabled={choice === task.correct} onClick={() => {
          const correct = i === task.correct;
          telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: fails + 1, correct, hintIndex: correct ? fails : Math.min(fails + 1, task.hints.length) });
          if (correct) setChoice(i);
          else setFails((n) => Math.min(n + 1, task.hints.length));
        }}>
          {item.state && <MathSceneView kind={model.kind} state={item.state} mini reducedMotion={reducedMotion} largeText={largeText} />}
          <span>{item.label}</span>
        </button>)}
      </div>
      {choice !== null && <p role="status" className="rounded-lg bg-[var(--learner-floor-bg)] px-4 py-3 font-bold text-[var(--learner-floor-fg)]" data-testid="teaching-guided-right">{task.right} {t("practiceNote")}</p>}
      {choice === null && fails > 0 && task.hints[fails - 1] && <p role="status" className="rounded-lg bg-[var(--state-degraded-bg)] px-4 py-3 font-bold text-[var(--state-degraded-fg)]" data-testid="teaching-hint">{task.hints[fails - 1]}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={cn("min-h-[52px] rounded-lg px-7 font-heading text-base font-bold text-ink-inverse", FOCUS_RING)} style={PRIMARY_CTA_STYLE} disabled={choice === null} data-testid="teaching-guided-next" onClick={() => setStage(cursor.stage === "guided" && model.misconception ? "misconception" : "done")}>{t("next")}</button>
        <button type="button" className={button} style={buttonStyle} onClick={() => setStage("done")}>{t("skipTogether")}</button>
      </div>
    </section>;
  }

  if (cursor.stage === "misconception" && model.misconception) {
    const m = model.misconception;
    const correct = claim === (m.claimHolds ? "yes" : "no");
    return <section className="space-y-4" data-testid="teaching-studio" data-stage="misconception">
      {header}<p className={body}>{m.prompt}</p>
      <MathSceneView kind={model.kind} state={m.state} reducedMotion={reducedMotion} largeText={largeText} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} style={buttonStyle} onClick={() => { telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: m.id, correct: m.claimHolds }); setClaim("yes"); }} data-testid="teaching-claim-yes">{t("yesItIs")}</button>
        <button type="button" className={button} style={buttonStyle} onClick={() => { telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: m.id, correct: !m.claimHolds }); setClaim("no"); }} data-testid="teaching-claim-no">{t("noItIsNot")}</button>
      </div>
      {claim && <p role="status" className={cn("rounded-lg px-4 py-3 font-bold", correct ? "bg-[var(--learner-floor-bg)] text-[var(--learner-floor-fg)]" : "bg-[var(--state-degraded-bg)] text-[var(--state-degraded-fg)]")} data-testid="teaching-misconception-feedback">{claim === "yes" ? m.feedbackYes : m.feedbackNo}</p>}
      <button type="button" className={cn("min-h-[52px] rounded-lg px-7 font-heading text-base font-bold text-ink-inverse", FOCUS_RING)} style={PRIMARY_CTA_STYLE} disabled={!claim} onClick={() => setStage("reteach")} data-testid="teaching-reteach">{t("showWhy")}</button>
    </section>;
  }

  const finish = () => {
    if (awaitingNext || doneCalled.current) return;
    doneCalled.current = true;
    onDone();
  };
  return <section className="space-y-4" data-testid="teaching-studio" data-stage="done">
    {header}<p className={body}>{t("doneNote")}</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={awaitingNext} onClick={finish} className={cn("min-h-[52px] rounded-lg px-7 font-heading text-base font-bold text-ink-inverse shadow-purple disabled:opacity-60", FOCUS_RING)} style={PRIMARY_CTA_STYLE} data-testid="teaching-done">{t("readyToPractice")}</button>
      <button type="button" className={button} style={buttonStyle} onClick={() => { doneCalled.current = false; setStage("model"); }}><RotateCcw className="size-4" aria-hidden />{t("watchAgain")}</button>
    </div>
  </section>;
}
