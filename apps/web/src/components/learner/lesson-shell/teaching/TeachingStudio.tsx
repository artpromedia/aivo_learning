"use client";

import * as React from "react";
import { teachingVariantSourceLabelKey, type TeachingVariantId, type TeachingVariantSource } from "@aivo/lesson-shell/client";
import { useTranslations } from "next-intl";
import { Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import {
  isUnitFractionPick,
  realizeText,
  variantCopy,
  variantForInterest,
  type FractionVariant,
  type FractionAreaModel,
  type TeachingBeat,
  type TeachingGuidedTask,
  type TeachingSegment,
  type TutorShellIdentity,
} from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { FOCUS_RING, PRIMARY_CTA_STYLE, ringStyle } from "../identity";
import { FractionModelView } from "./FractionModelView";
import { MathSceneStudio } from "./MathSceneStudio";
import { useTeachingTelemetry } from "./TeachingTelemetry";

export type TeachingStage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "done";

/** The exact place a learner is in the demonstration, restored on return. */
export interface TeachingCursor {
  stage: TeachingStage;
  beat: number;
  variant: FractionVariant;
  /** Assistance history: model beats seen, hints shown, reteach used. Never scored. */
  assistance: { beatsSeen: number; hints: number; reteach: boolean; skipped: boolean };
}

export interface TeachingStudioProps {
  segment: TeachingSegment;
  tutor: TutorShellIdentity;
  /** The learner's usable profile interest slug (fail-closed: null when unknown). */
  interestSlug: string | null;
  teachingVariantSource?: TeachingVariantSource;
  serverVariant?: TeachingVariantId | null;
  /** False when a server-realized teaching program owns the picture choice. */
  allowPictureChange?: boolean;
  largeText: boolean;
  reducedMotion: boolean;
  awaitingNext: boolean;
  /** sessionStorage key for exact cursor resume; omitted → in-memory only. */
  cursorKey?: string | null;
  /** Speaks a caption; omitted → captions only, no audio control. */
  onSpeak?: (text: string) => void;
  /** Leaves the demonstration. Acknowledges the teach step; never a score. */
  onDone: () => void;
}

type FractionTeachingSegment = Omit<TeachingSegment, "model"> & { model: FractionAreaModel };

export function TeachingStudio(props: TeachingStudioProps) {
  if (props.segment.model.kind !== "fraction_area") {
    return <MathSceneStudio segment={props.segment} tutor={props.tutor} largeText={props.largeText} reducedMotion={props.reducedMotion} awaitingNext={props.awaitingNext} cursorKey={props.cursorKey} onSpeak={props.onSpeak} onDone={props.onDone} />;
  }
  return <FractionTeachingStudio {...props} segment={props.segment as FractionTeachingSegment} />;
}

const PLAY_MS = 5000;

function readCursor(key: string | null | undefined): Partial<TeachingCursor> | null {
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Partial<TeachingCursor>) : null;
  } catch {
    return null;
  }
}

/**
 * teaching-segment/v1 renderer for `fraction_area` models. The tutor models
 * first (one beat at a time, captions always on, the learner controls pace),
 * then hands control over for a guided pick, a misconception check with a
 * reteach, and a fresh guided pick. Nothing here is submitted for scoring:
 * leaving calls `onDone` (the teach step's acknowledgement); independent
 * evidence comes from the lesson's later server-scored steps.
 */
function FractionTeachingStudio({
  segment,
  tutor,
  interestSlug,
  teachingVariantSource,
  serverVariant,
  allowPictureChange = true,
  largeText,
  reducedMotion: reducedMotionPref,
  awaitingNext,
  cursorKey,
  onSpeak,
  onDone,
}: Omit<TeachingStudioProps, "segment"> & { segment: FractionTeachingSegment }) {
  const telemetry = useTeachingTelemetry();
  const t = useTranslations("learner.lesson.teaching");
  const osReducedMotion = useMediaFlag("(prefers-reduced-motion: reduce)", false);
  const reducedMotion = reducedMotionPref || osReducedMotion;
  const model = segment.model;
  const available = React.useMemo(() => new Set(model.variants.map((v) => v.variant)), [model.variants]);
  const interestVariant = React.useMemo(() => {
    const v = variantForInterest(interestSlug, model.construct);
    return v && available.has(v) ? v : null;
  }, [interestSlug, model.construct, available]);

  const [cursor, setCursor] = React.useState<TeachingCursor>(() => {
    const saved = readCursor(cursorKey);
    const variant = saved?.variant && available.has(saved.variant) ? saved.variant : (interestVariant ?? "plain");
    const stage: TeachingStage = saved?.stage ?? "model";
    return {
      stage,
      beat: Math.max(0, Math.min(saved?.beat ?? 0, (stage === "reteach" ? (model.misconception?.reteach.length ?? 1) : model.beats.length) - 1)),
      variant,
      assistance: { beatsSeen: 1, hints: 0, reteach: false, skipped: false, ...saved?.assistance },
    };
  });
  // A profile read that lands after mount themes a lesson the learner has not touched yet.
  const touched = React.useRef(false);
  React.useEffect(() => {
    if (!touched.current && interestVariant && cursor.stage === "model" && cursor.beat === 0 && cursor.variant === "plain" && !readCursor(cursorKey)?.variant) {
      setCursor((c) => ({ ...c, variant: interestVariant }));
    }
  }, [interestVariant, cursor.stage, cursor.beat, cursor.variant, cursorKey]);

  React.useEffect(() => {
    if (!cursorKey) return;
    try {
      window.sessionStorage.setItem(cursorKey, JSON.stringify(cursor));
    } catch {
      /* storage unavailable: the cursor stays in memory */
    }
  }, [cursor, cursorKey]);

  const update = (patch: Partial<TeachingCursor> | ((c: TeachingCursor) => Partial<TeachingCursor>)) => {
    touched.current = true;
    setCursor((c) => ({ ...c, ...(typeof patch === "function" ? patch(c) : patch) }));
  };

  const copy = variantCopy(model, cursor.variant);
  const say = (text: string) => realizeText(text, copy);
  const [playing, setPlaying] = React.useState(false);
  const [showAll, setShowAll] = React.useState(false);
  const [themeOpen, setThemeOpen] = React.useState(false);
  const [learnerChangedThisSession, setLearnerChangedThisSession] = React.useState(false);
  const sourceLabel = teachingVariantSourceLabelKey({
    source: teachingVariantSource,
    serverVariant,
    interestVariant,
    currentVariant: cursor.variant,
    learnerChangedThisSession,
  });

  const beats: readonly TeachingBeat[] =
    cursor.stage === "reteach" ? (model.misconception?.reteach ?? []) : model.beats;
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach";
  const beat = inPlayer ? beats[cursor.beat] : undefined;
  const lastBeat = cursor.beat >= beats.length - 1;
  React.useEffect(() => {
    if (beat) telemetry.beatViewed({ segmentId: segment.segmentId, beat: cursor.beat, beatId: beat.id, stage: cursor.stage });
  }, [beat, cursor.beat, cursor.stage, segment.segmentId, telemetry]);
  React.useEffect(() => {
    if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId: segment.segmentId });
  }, [cursor.stage, segment.segmentId, telemetry]);

  const goBeat = (to: number) =>
    update((c) => ({ beat: to, assistance: { ...c.assistance, beatsSeen: Math.max(c.assistance.beatsSeen, to + 1) } }));
  const afterPlayer = () => {
    setPlaying(false);
    update({ stage: cursor.stage === "model" ? "guided" : "fresh", beat: 0 });
  };

  React.useEffect(() => {
    if (!playing || !inPlayer) return;
    if (lastBeat || reducedMotion) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => goBeat(cursor.beat + 1), PLAY_MS);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, inPlayer, lastBeat, reducedMotion, cursor.beat]);

  const btn = cn(
    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border-2 bg-card px-4 font-heading text-sm font-bold transition disabled:opacity-50",
    FOCUS_RING,
  );
  const btnStyle = { borderColor: tutor.border, color: tutor.color, ...ringStyle(tutor.color) };
  const body = cn("font-rounded font-semibold leading-relaxed text-ink", largeText ? "text-lg" : "text-base");

  const themeBar = (
    <div className="flex flex-wrap items-center gap-2" data-testid="teaching-theme">
      <span className="text-xs font-extrabold text-muted">
        {t("picture", { label: t(`variant.${cursor.variant}`) })}
        {sourceLabel ? ` · ${t(sourceLabel)}` : ""}
      </span>
      {allowPictureChange && model.variants.length > 1 && (
        <button type="button" className={cn(btn, "min-h-9 px-3 text-xs")} style={btnStyle} aria-expanded={themeOpen} onClick={() => setThemeOpen((o) => !o)}>
          {t("changePicture")}
        </button>
      )}
      {allowPictureChange && cursor.variant !== "plain" && (
        <button type="button" className={cn(btn, "min-h-9 px-3 text-xs")} style={btnStyle} onClick={() => update({ variant: "plain" })}>
          {t("usePlain")}
        </button>
      )}
      {allowPictureChange && themeOpen && (
        <div role="radiogroup" aria-label={t("changePicture")} className="flex w-full flex-wrap gap-2">
          {model.variants.map((v) => (
            <button
              key={v.variant}
              type="button"
              role="radio"
              aria-checked={cursor.variant === v.variant}
              className={cn(btn, "min-h-9 px-3 text-xs", cursor.variant === v.variant && "ring-2")}
              style={btnStyle}
              onClick={() => {
                setLearnerChangedThisSession(true);
                update({ variant: v.variant });
                setThemeOpen(false);
              }}
            >
              {t(`variant.${v.variant}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const header = (badge: string) => (
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded-pill px-3 py-1 text-xs font-extrabold text-ink-inverse" style={{ background: tutor.color }} data-testid="teaching-mode">
        {badge}
      </span>
      {segment.path && <span className="text-xs font-bold text-muted">{segment.path}</span>}
    </div>
  );

  if (showAll) {
    const all = [...model.beats, ...(model.misconception?.reteach ?? [])];
    return (
      <section className="space-y-4" data-testid="teaching-static" aria-label={t("allSteps")}>
        {themeBar}
        <ol className="space-y-4">
          {all.map((b, i) => (
            <li key={b.id} className="space-y-2">
              <p className="text-xs font-extrabold text-muted">{t("stepOf", { current: i + 1, total: all.length })}</p>
              <FractionModelView wholes={b.wholes} variant={cursor.variant} aligned={b.aligned} reducedMotion largeText={largeText} />
              <p className={body}>{say(b.caption)}</p>
              {b.why && <p className="text-sm font-bold text-muted">{t("why", { text: say(b.why) })}</p>}
            </li>
          ))}
        </ol>
        <button type="button" className={btn} style={btnStyle} data-testid="teaching-static-back" onClick={() => setShowAll(false)}>
          {t("backToPlayer")}
        </button>
      </section>
    );
  }

  if (inPlayer && beat) {
    const caption = say(beat.caption);
    return (
      <section className="space-y-4" data-testid="teaching-studio" data-stage={cursor.stage} data-beat={beat.id}>
        {header(cursor.stage === "model" ? t("tutorShowing", { tutor: tutor.name }) : t("lookAgain"))}
        {themeBar}
        {cursor.stage === "model" && cursor.beat === 0 && copy.intro && <p className={body}>{copy.intro}</p>}
        <FractionModelView wholes={beat.wholes} variant={cursor.variant} aligned={beat.aligned} reducedMotion={reducedMotion} largeText={largeText} />
        <div className="rounded-lg border-l-4 bg-card px-4 py-3" style={{ borderColor: tutor.color }}>
          <p className={body} aria-live="polite" data-testid="teaching-caption">
            {caption}
          </p>
          {beat.why && <p className="mt-1.5 text-sm font-bold text-muted">{t("why", { text: say(beat.why) })}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-muted" data-testid="teaching-step">
            {t("stepOf", { current: cursor.beat + 1, total: beats.length })}
          </span>
          <button type="button" className={btn} style={btnStyle} disabled={cursor.beat === 0} onClick={() => goBeat(cursor.beat - 1)}>
            {t("back")}
          </button>
          {!reducedMotion && !lastBeat && (
            <button type="button" className={btn} style={btnStyle} aria-pressed={playing} onClick={() => setPlaying((p) => !p)}>
              {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
              {playing ? t("pause") : t("play")}
            </button>
          )}
          <button type="button" className={btn} style={btnStyle} onClick={() => goBeat(0)} disabled={cursor.beat === 0}>
            <RotateCcw className="size-4" aria-hidden /> {t("replay")}
          </button>
          {onSpeak && (
            <button type="button" className={btn} style={btnStyle} onClick={() => onSpeak(caption)}>
              <Volume2 className="size-4" aria-hidden /> {t("hearStep")}
            </button>
          )}
          <button type="button" className={cn(btn, "border-transparent")} style={{ color: tutor.color }} data-testid="teaching-show-all" onClick={() => setShowAll(true)}>
            {t("allSteps")}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {lastBeat ? (
            <button type="button" className={cn("min-h-[52px] rounded-lg px-7 font-heading text-base font-bold text-ink-inverse", FOCUS_RING)} style={PRIMARY_CTA_STYLE} onClick={afterPlayer} data-testid="teaching-your-turn">
              {cursor.stage === "model" ? t("yourTurn") : t("tryNewOne")}
            </button>
          ) : (
            <button
              type="button"
              className={cn("min-h-[52px] rounded-lg px-7 font-heading text-base font-bold text-ink-inverse", FOCUS_RING)}
              style={PRIMARY_CTA_STYLE}
              onClick={() => goBeat(cursor.beat + 1)}
              data-testid="teaching-next"
            >
              {t("next")}
            </button>
          )}
          {cursor.stage === "model" && !lastBeat && (
            <button type="button" className={btn} style={btnStyle} onClick={() => { telemetry.skipped({ segmentId: segment.segmentId, stage: "model" }); afterPlayer(); }}>
              {t("skipToTurn")}
            </button>
          )}
        </div>
      </section>
    );
  }

  if (cursor.stage === "guided" || cursor.stage === "fresh") {
    const task = cursor.stage === "guided" ? model.guided : (model.misconception?.fresh ?? model.guided);
    return (
      <GuidedPick
        key={`${cursor.stage}-${task.id}`}
        task={task}
        segmentId={segment.segmentId}
        badge={t("together")}
        header={header}
        themeBar={themeBar}
        say={say}
        variant={cursor.variant}
        reducedMotion={reducedMotion}
        largeText={largeText}
        btn={btn}
        btnStyle={btnStyle}
        body={body}
        onHint={() => update((c) => ({ assistance: { ...c.assistance, hints: c.assistance.hints + 1 } }))}
        onContinue={() => update({ stage: cursor.stage === "guided" && model.misconception ? "misconception" : "done", beat: 0 })}
        onSkip={() => update((c) => ({ stage: "done", assistance: { ...c.assistance, skipped: true } }))}
      />
    );
  }

  if (cursor.stage === "misconception" && model.misconception) {
    return (
      <MisconceptionCheck
        m={model.misconception}
        segmentId={segment.segmentId}
        header={header}
        badge={t("together")}
        themeBar={themeBar}
        say={say}
        variant={cursor.variant}
        reducedMotion={reducedMotion}
        largeText={largeText}
        btn={btn}
        btnStyle={btnStyle}
        body={body}
        onReteach={() => update((c) => ({ stage: "reteach", beat: 0, assistance: { ...c.assistance, reteach: true } }))}
        onFresh={() => update({ stage: "fresh", beat: 0 })}
      />
    );
  }

  return (
    <section className="space-y-4" data-testid="teaching-studio" data-stage="done">
      {header(t("together"))}
      <p className={body}>{t("doneNote")}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={awaitingNext}
          onClick={onDone}
          className={cn("min-h-[52px] rounded-lg px-7 font-heading text-base font-bold text-ink-inverse shadow-purple disabled:opacity-60", FOCUS_RING)}
          style={PRIMARY_CTA_STYLE}
          data-testid="teaching-done"
        >
          {t("readyToPractice")}
        </button>
        <button type="button" className={btn} style={btnStyle} onClick={() => update({ stage: "model", beat: 0 })}>
          <RotateCcw className="size-4" aria-hidden /> {t("watchAgain")}
        </button>
      </div>
    </section>
  );
}

interface PanelBits {
  header: (badge: string) => React.ReactNode;
  badge: string;
  themeBar: React.ReactNode;
  say: (text: string) => string;
  variant: FractionVariant;
  reducedMotion: boolean;
  largeText: boolean;
  btn: string;
  btnStyle: React.CSSProperties;
  body: string;
}

/** Guided handover: choose one of N equal parts. Tap, click, keyboard or the part buttons; no dragging, no timer. */
function GuidedPick({
  task,
  segmentId,
  onHint,
  onContinue,
  onSkip,
  ...p
}: PanelBits & { task: TeachingGuidedTask; segmentId: string; onHint: () => void; onContinue: () => void; onSkip: () => void }) {
  const t = useTranslations("learner.lesson.teaching");
  const telemetry = useTeachingTelemetry();
  const [picked, setPicked] = React.useState<number[]>([]);
  const [result, setResult] = React.useState<"idle" | "right" | "hint">("idle");
  const [fails, setFails] = React.useState(0);
  const toggle = (i: number) => {
    if (result === "right") return;
    setResult("idle");
    setPicked((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));
  };
  const check = () => {
    const correct = isUnitFractionPick(task.parts, picked);
    telemetry.guidedAttempt({ segmentId, taskId: task.id, pickedCount: picked.length, correct, hintIndex: correct ? fails : fails + 1 });
    if (correct) {
      setResult("right");
      return;
    }
    setResult("hint");
    setFails((f) => f + 1);
    onHint();
  };
  const hint = fails > 0 ? task.hints[Math.min(fails - 1, task.hints.length - 1)] : undefined;
  return (
    <section className="space-y-4" data-testid="teaching-studio" data-stage="guided" data-task={task.id}>
      {p.header(p.badge)}
      {p.themeBar}
      <p className={p.body}>{p.say(task.prompt)}</p>
      <FractionModelView
        wholes={[{ parts: task.parts, shaded: [] }]}
        variant={p.variant}
        interactive={{ picked, onToggle: toggle, disabled: result === "right" }}
        reducedMotion={p.reducedMotion}
        largeText={p.largeText}
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("partButtons")}>
        {Array.from({ length: task.parts }, (_, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={picked.includes(i)}
            disabled={result === "right"}
            className={cn(p.btn, picked.includes(i) && "text-ink-inverse")}
            style={picked.includes(i) ? { ...p.btnStyle, background: p.btnStyle.borderColor as string, color: "var(--fg-inverse)" } : p.btnStyle}
            data-testid={`teaching-choice-part-${i}`}
            onClick={() => toggle(i)}
          >
            {t("pickPart", { n: i + 1, total: task.parts })}
          </button>
        ))}
      </div>
      {result === "right" && (
        <p role="status" className="rounded-lg bg-[var(--learner-floor-bg)] px-4 py-3 font-bold text-[var(--learner-floor-fg)]" data-testid="teaching-guided-right">
          {p.say(task.right)} {t("practiceNote")}
        </p>
      )}
      {result === "hint" && hint && (
        <p role="status" className="rounded-lg bg-[var(--state-degraded-bg)] px-4 py-3 font-bold text-[var(--state-degraded-fg)]" data-testid="teaching-hint">
          {p.say(hint)}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {result === "right" ? (
          <button type="button" className={cn("min-h-[52px] rounded-lg px-7 font-heading text-base font-bold text-ink-inverse", FOCUS_RING)} style={PRIMARY_CTA_STYLE} onClick={onContinue} data-testid="teaching-guided-next">
            {t("next")}
          </button>
        ) : (
          <button
            type="button"
            disabled={picked.length === 0}
            className={cn("min-h-[52px] rounded-lg px-7 font-heading text-base font-bold text-ink-inverse disabled:opacity-50", FOCUS_RING)}
            style={PRIMARY_CTA_STYLE}
            onClick={check}
            data-testid="teaching-check"
          >
            {t("check")}
          </button>
        )}
        {result !== "right" && (
          <button type="button" className={p.btn} style={p.btnStyle} onClick={onSkip}>
            {t("skipTogether")}
          </button>
        )}
      </div>
    </section>
  );
}

function MisconceptionCheck({
  m,
  segmentId,
  onReteach,
  onFresh,
  ...p
}: PanelBits & { m: NonNullable<FractionAreaModel["misconception"]>; segmentId: string; onReteach: () => void; onFresh: () => void }) {
  const t = useTranslations("learner.lesson.teaching");
  const telemetry = useTeachingTelemetry();
  const [answer, setAnswer] = React.useState<"yes" | "no" | null>(null);
  const correct = answer !== null && (answer === "yes") === m.claimHolds;
  return (
    <section className="space-y-4" data-testid="teaching-studio" data-stage="misconception">
      {p.header(p.badge)}
      {p.themeBar}
      <p className={p.body}>{p.say(m.prompt)}</p>
      <FractionModelView wholes={[m.whole]} variant={p.variant} reducedMotion={p.reducedMotion} largeText={p.largeText} />
      <div className="flex flex-wrap gap-2" role="group" aria-label={p.say(m.prompt)}>
        {(["yes", "no"] as const).map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={answer === a}
            className={p.btn}
            style={answer === a ? { ...p.btnStyle, background: p.btnStyle.borderColor as string, color: "var(--fg-inverse)" } : p.btnStyle}
            data-testid={`teaching-claim-${a}`}
            onClick={() => { telemetry.misconceptionAnswered({ segmentId, claimId: m.id, correct: (a === "yes") === m.claimHolds }); setAnswer(a); }}
          >
            {a === "yes" ? t("yesItIs") : t("noItIsNot")}
          </button>
        ))}
      </div>
      {answer && (
        <p role="status" className={cn("rounded-lg px-4 py-3 font-bold", correct ? "bg-[var(--learner-floor-bg)] text-[var(--learner-floor-fg)]" : "bg-[var(--state-degraded-bg)] text-[var(--state-degraded-fg)]")} data-testid="teaching-misconception-feedback">
          {p.say(answer === "yes" ? m.feedbackYes : m.feedbackNo)}
        </p>
      )}
      {answer && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={cn("min-h-[52px] rounded-lg px-7 font-heading text-base font-bold text-ink-inverse", FOCUS_RING)}
            style={PRIMARY_CTA_STYLE}
            onClick={onReteach}
            data-testid="teaching-reteach"
          >
            {t("showWhy")}
          </button>
          {correct && (
            <button type="button" className={p.btn} style={p.btnStyle} onClick={onFresh}>
              {t("tryNewOne")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
