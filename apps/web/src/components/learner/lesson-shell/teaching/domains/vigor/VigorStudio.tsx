"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { TEACHING_EVIDENCE_KINDS } from "@aivo/lesson-shell/client";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { useTeachingTelemetry } from "../../TeachingTelemetry";
import { VigorScene } from "./VigorScene";
import type { Beat, VigorModel } from "./vigor-types";

const stages = ["model", "guided", "misconception", "reteach", "fresh", "apply", "done"] as const;
type Stage = typeof stages[number];
export function VigorStudio(props: TeachingStudioProps) { return <VigorSession key={props.segment.segmentId} {...props} />; }
function VigorSession({ segment, tutor, interestSlug, largeText, reducedMotion, awaitingNext, cursorKey, onSpeak, onDone }: TeachingStudioProps) {
  const t = useTranslations("learner.lesson.teaching.domains.vigor"), model = segment.model as unknown as VigorModel;
  const telemetry = useTeachingTelemetry(), osReduced = useMediaFlag("(prefers-reduced-motion: reduce)", false);
  const [cursor, setCursor] = React.useState<{ stage: Stage; beat: number }>(() => {
    try {
      const saved = JSON.parse(cursorKey ? window.sessionStorage.getItem(cursorKey) ?? "null" : "null");
      if (saved && stages.includes(saved.stage) && Number.isInteger(saved.beat)) return { stage: saved.stage, beat: Math.max(0, Math.min(saved.beat, (saved.stage === "reteach" ? model.misconception.reteach : model.beats).length - 1)) };
    } catch { /* memory-only cursor */ }
    return { stage: "model", beat: 0 };
  });
  const [showAll, setShowAll] = React.useState(false), [reduce, setReduce] = React.useState(false), [plain, setPlain] = React.useState(!model.themes?.some(v => v.variant !== "plain" && v.variant === interestSlug));
  const [pick, setPick] = React.useState<number | null>(null), [hintIndex, setHintIndex] = React.useState(0), [claim, setClaim] = React.useState<boolean | null>(null), [applyPick, setApplyPick] = React.useState<string | null>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => { heading.current?.focus(); }, [cursor.stage]);
  const viewed = React.useRef(new Set<string>()), reteachOpen = React.useRef(false), finished = React.useRef(false);
  const themed = model.themes?.find(v => v.variant !== "plain" && v.variant === interestSlug) ?? model.themes?.find(v => v.variant !== "plain");
  const theme = !plain ? themed : undefined;
  const say = (text: string) => Object.entries(theme?.nouns ?? {}).reduce((out, [from, to]) => out.split(from).join(to), text);
  const display = <T,>(value: T): T => {
    if (typeof value === "string") return say(value) as T;
    if (Array.isArray(value)) return value.map(display) as T;
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, display(v)])) as T;
    return value;
  };
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats, inPlayer = cursor.stage === "model" || cursor.stage === "reteach";
  const visible = showAll ? [...model.beats, ...model.misconception.reteach] : inPlayer ? [beats[cursor.beat]!] : [];
  const visibleKey = visible.map(b => b.id).join("|");
  React.useEffect(() => {
    for (const b of visible) {
      if (viewed.current.has(b.id)) continue;
      viewed.current.add(b.id);
      const all = [...model.beats, ...model.misconception.reteach], beat = all.findIndex(x => x.id === b.id);
      telemetry.beatViewed({ segmentId: segment.segmentId, beat, beatId: b.id, stage: beat >= model.beats.length ? "reteach" : "model" });
    }
    const revealing = showAll || cursor.stage === "reteach";
    if (revealing && !reteachOpen.current) telemetry.reteachViewed({ segmentId: segment.segmentId, taskId: model.guided.id });
    reteachOpen.current = revealing;
  }, [visibleKey, showAll, cursor.stage, telemetry, segment.segmentId, model]);
  React.useEffect(() => { if (cursorKey) try { window.sessionStorage.setItem(cursorKey, JSON.stringify(cursor)); } catch { /* memory-only cursor */ } }, [cursor, cursorKey]);
  const move = (stage: Stage, beat = 0) => { setCursor({ stage, beat }); setPick(null); setClaim(null); setHintIndex(0); setShowAll(false); };
  const button = (key: string, action: () => void, id = key, disabled = false, pressed?: boolean) => <button key={id} type="button" className="min-h-11 rounded-lg border-2 border-current px-4 py-2 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50" onClick={action} data-testid={`vigor-${id}`} disabled={disabled} aria-pressed={pressed}>{t(key)}</button>;
  const scene = (b: Beat) => <React.Fragment key={b.id}><VigorScene kind={model.kind} state={display(b.state)} /><p data-testid="vigor-caption">{say(b.caption)}</p>{b.why && <p>{t("why", { text: say(b.why) })}</p>}</React.Fragment>;
  return <section className={`min-w-0 space-y-4 break-words ${largeText ? "text-lg" : "text-base"}`} data-testid="vigor-studio" data-stage={cursor.stage} data-reduced-motion={reduce || reducedMotion || osReduced}>
    <h3 className="font-bold">{tutor.name} · {say(model.construct)}</h3><h4 ref={heading} tabIndex={-1}>{t(`stages.${cursor.stage}`)}</h4>
    <p>{t("practice")}</p><p data-evidence={TEACHING_EVIDENCE_KINDS[2]}>{t("help")}</p><p>{t("independent")}</p>
    <div className="flex flex-wrap gap-2">{button("reduceMotion", () => setReduce(v => !v), "motion", false, reduce || reducedMotion || osReduced)}{themed && button(plain ? "themed" : "plain", () => setPlain(v => !v), "theme")}</div>
    <aside className="space-y-2 rounded border-2 p-3" data-testid="vigor-safety"><h4>{t("alternatives")}</h4><ul>{model.access.alternatives.map((a, i) => <li key={i}>{say(a)}</li>)}</ul><h4>{t("safety")}</h4><ul>{model.safety.map((s, i) => <li key={i}>{say(s)}</li>)}</ul><p>{say(model.access.stopNote)}</p></aside>
    {showAll ? <><ol className="space-y-6" data-testid="vigor-static">{[...model.beats, ...model.misconception.reteach].map(b => <li key={b.id}>{scene(b)}</li>)}</ol>{button("player", () => setShowAll(false))}</> : inPlayer ? <>
      {scene(beats[cursor.beat]!)}<p aria-live="polite">{t("step", { n: cursor.beat + 1, total: beats.length })}</p>
      <div className="flex flex-wrap gap-2">{button("back", () => move(cursor.stage, cursor.beat - 1), "back", cursor.beat === 0)}{button("replay", () => move(cursor.stage), "replay", cursor.beat === 0)}{onSpeak && button("hear", () => onSpeak(say(beats[cursor.beat]!.caption)))}{button("allSteps", () => setShowAll(true))}{button("next", () => cursor.beat + 1 < beats.length ? move(cursor.stage, cursor.beat + 1) : move(cursor.stage === "model" ? "guided" : "fresh"))}{cursor.stage === "model" && button("skip", () => { telemetry.skipped({ segmentId: segment.segmentId, stage: cursor.stage }); move("guided"); })}</div>
    </> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
      const task = cursor.stage === "guided" ? model.guided : model.misconception.fresh, right = pick === task.correct;
      return <><p>{say(task.prompt)}</p><VigorScene kind={model.kind} state={display(task.state)} task /><div className="grid gap-2">{task.choices.map((c, i) => <button type="button" key={i} data-testid={`vigor-choice-${i}`} aria-pressed={pick === i} disabled={right} className="min-h-11 rounded border-2 border-current p-3 text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60" onClick={() => { const nextHint = i === task.correct ? hintIndex : Math.min(task.hints.length, hintIndex + 1); telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: 1, correct: i === task.correct, hintIndex: nextHint }); setPick(i); setHintIndex(nextHint); }}>{say(c.label)}</button>)}</div>{pick !== null && <p role="status" data-testid="vigor-feedback">{say(right ? task.right : task.choices[pick]!.feedback ?? "")} {!right && say(task.hints[Math.max(0, hintIndex - 1)] ?? "")}</p>}{button("next", () => move(cursor.stage === "guided" ? "misconception" : "apply"), "task-next", !right)}</>;
    })() : cursor.stage === "misconception" ? <>
      <p>{say(model.misconception.prompt)}</p><VigorScene kind={model.kind} state={display(model.misconception.state)} task /><div className="flex flex-wrap gap-2">{([true, false] as const).map(value => button(value ? "yes" : "no", () => { if (claim !== null) return; telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: model.misconception.id, correct: value === model.misconception.claimHolds }); setClaim(value); }, value ? "yes" : "no", claim !== null, claim === value))}</div>{claim !== null && <p role="status">{say(claim ? model.misconception.feedbackYes : model.misconception.feedbackNo)}</p>}{button("showWhy", () => move("reteach"), "reteach", claim === null)}
    </> : cursor.stage === "apply" ? <>
      <p>{say(model.apply.prompt)}</p><p data-evidence={TEACHING_EVIDENCE_KINDS[1]}>{t("notSaved")}</p><div className="grid gap-3">{model.apply.options.map(o => <div key={o.id}><button type="button" className="min-h-11 w-full rounded border-2 border-current p-3 text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" aria-pressed={applyPick === o.id} data-testid={`vigor-apply-${o.id}`} onClick={() => setApplyPick(o.id)}>{say(o.label)}</button>{applyPick === o.id && <VigorScene kind={model.kind} state={display(o.state)} />}</div>)}</div><ul>{model.apply.reflectionStems.map((s, i) => <li key={i}>{say(s)}</li>)}</ul>{button("next", () => move("done"), "apply-next", applyPick === null)}
    </> : <><p>{say(model.evidence.knowledge)}</p><p>{say(model.evidence.performance)}</p>{button("finish", () => { if (!finished.current) { finished.current = true; onDone(); } }, "done", awaitingNext)}{button("again", () => move("model"))}</>}
  </section>;
}
