"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { useTeachingTelemetry } from "../../TeachingTelemetry";
import { CompassStateView, type CompassDisplayModel } from "./CompassStateView";

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "apply" | "done";
interface Cursor { stage: Stage; beat: number; variant: string }
const stages: readonly Stage[] = ["model", "guided", "misconception", "reteach", "fresh", "apply", "done"];
const buttonClass = "min-h-12 min-w-0 rounded-xl border-2 border-muted bg-card px-4 py-3 text-left font-semibold text-ink focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-info disabled:opacity-50 [overflow-wrap:anywhere]";
function RadioChoices({ labels, picked, locked, choose, label, prefix }: { labels: string[]; picked: number | null; locked?: boolean; choose: (index: number) => void; label: string; prefix: string }) {
  return <div role="radiogroup" aria-label={label} className="grid min-w-0 gap-2">
    {labels.map((text, i) => <button key={i} type="button" role="radio" aria-checked={picked === i} tabIndex={i === (picked ?? 0) ? 0 : -1} aria-disabled={locked || undefined} className={buttonClass} style={picked === i ? { borderColor: "var(--teaching-scene-sky-700)", background: "var(--teaching-scene-sky-100)" } : undefined} data-testid={`${prefix}-${i}`} onClick={() => { if (!locked) choose(i); }} onKeyDown={event => {
      if (locked || !["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const index = event.key === "Home" ? 0 : event.key === "End" ? labels.length - 1 : (i + (["ArrowDown", "ArrowRight"].includes(event.key) ? 1 : -1) + labels.length) % labels.length;
      const next = event.currentTarget.parentElement!.children[index] as HTMLButtonElement; next.focus(); next.click();
    }}>{text}</button>)}
  </div>;
}
export function CompassStudio(props: TeachingStudioProps) { return <CompassSession key={props.segment.segmentId} {...props} />; }
function CompassSession({ segment, tutor, interestSlug, allowPictureChange = true, largeText, reducedMotion, awaitingNext, cursorKey, onSpeak, onDone }: TeachingStudioProps) {
  const t = useTranslations("learner.lesson.teaching"), s = useTranslations("learner.lesson.teaching.domains.compass"), telemetry = useTeachingTelemetry();
  const model = segment.model as unknown as CompassDisplayModel;
  const themes = model.themes ?? [{ variant: "plain", label: s("plain"), nouns: {} }];
  const [cursor, setCursor] = React.useState<Cursor>(() => {
    const variant = themes.find(theme => theme.variant === interestSlug)?.variant ?? "plain";
    try {
      const saved = JSON.parse(cursorKey ? window.sessionStorage.getItem(cursorKey) ?? "null" : "null");
      if (saved && stages.includes(saved.stage) && Number.isInteger(saved.beat)) return { stage: saved.stage, beat: Math.max(0, Math.min(saved.beat, (saved.stage === "reteach" ? model.misconception.reteach : model.beats).length - 1)), variant: themes.some(theme => theme.variant === saved.variant) ? saved.variant : variant };
    } catch { /* Start with the first beat. */ }
    return { stage: "model", beat: 0, variant };
  });
  const [showAll, setShowAll] = React.useState(false), [pick, setPick] = React.useState<number | null>(null), [fails, setFails] = React.useState(0);
  const [claim, setClaim] = React.useState<boolean | null>(null), [applyPick, setApplyPick] = React.useState<number | null>(null), [reflection, setReflection] = React.useState("");
  const attempts = React.useRef(0), done = React.useRef(false), previousStage = React.useRef<Stage | null>(null);
  const osReduced = useMediaFlag("(prefers-reduced-motion: reduce)", false), reduced = reducedMotion || osReduced;
  const theme = themes.find(theme => theme.variant === cursor.variant);
  const text = (value: string) => Object.entries(theme?.nouns ?? {}).reduce((out, [from, to]) => from ? out.split(from).join(to) : out, value);
  const extra = segment as unknown as { adultTransition?: boolean; spec?: { adultTransition?: boolean } };
  const adult = extra.adultTransition || extra.spec?.adultTransition || model.adultTransition || model.spec?.adultTransition;
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach";
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats, beat = beats[cursor.beat]!;
  const move = (stage: Stage, index = 0) => { setCursor(c => ({ ...c, stage, beat: index })); setPick(null); setClaim(null); setFails(0); attempts.current = 0; };
  React.useEffect(() => { if (cursorKey) try { window.sessionStorage.setItem(cursorKey, JSON.stringify(cursor)); } catch { /* Memory-only cursor. */ } }, [cursor, cursorKey]);
  React.useEffect(() => {
    const viewed = (stage: "model" | "reteach", index: number) => {
      const item = (stage === "model" ? model.beats : model.misconception.reteach)[index]!;
      telemetry.beatViewed({ segmentId: segment.segmentId, beat: index + (stage === "reteach" ? model.beats.length : 0), beatId: item.id, stage });
    };
    if (showAll) { model.beats.forEach((_, i) => viewed("model", i)); model.misconception.reteach.forEach((_, i) => viewed("reteach", i)); }
    else if (cursor.stage === "model" || cursor.stage === "reteach") viewed(cursor.stage, cursor.beat);
  }, [cursor.stage, cursor.beat, model, segment.segmentId, showAll, telemetry]);
  React.useEffect(() => {
    if (cursor.stage === "reteach" && previousStage.current !== "reteach") telemetry.reteachViewed({ segmentId: segment.segmentId });
    previousStage.current = cursor.stage;
  }, [cursor.stage, segment.segmentId, telemetry]);
  const button = (label: string, action: () => void, id?: string, disabled = false) => <button type="button" className={buttonClass} data-testid={id} disabled={disabled} onClick={action}>{label}</button>;
  const workspace = (state: typeof model.guided.state, task = false) => <CompassStateView state={state} focus={model.focus} task={task} text={text} />;
  const stageTitle = s(cursor.stage);
  return <section aria-label={s("studio")} className={`min-w-0 space-y-4 rounded-2xl border border-default bg-card p-4 text-ink [overflow-wrap:anywhere] ${largeText ? "text-lg" : "text-base"}`} data-testid="compass-studio" data-stage={cursor.stage} data-reduced-motion={reduced} style={{ animation: "none", transition: "none" }}>
    <header className="space-y-2"><p className="text-sm font-semibold">{t("tutorShowing", { tutor: tutor.name })}</p><h3 className="text-xl font-bold">{text(model.construct)}</h3>{adult && <p className="inline-block rounded-lg border-2 border-muted px-3 py-1 font-semibold" data-testid="compass-adult">{s("adultTransition")}</p>}<p className="font-bold">{stageTitle}</p></header>
    <p className="text-sm">{s(cursor.stage === "apply" ? "participationNote" : "supportNote")}</p>
    {allowPictureChange && <label className="block font-semibold">{s("theme")}<select className="mt-1 block min-h-12 w-full min-w-0 rounded-lg border-2 border-muted bg-card p-2 focus-visible:outline focus-visible:outline-4 focus-visible:outline-info" data-testid="compass-theme" value={cursor.variant} onChange={e => setCursor(c => ({ ...c, variant: e.target.value }))}>{themes.map(item => <option key={item.variant} value={item.variant}>{item.variant === "plain" ? s("plain") : item.label}</option>)}</select></label>}
    {showAll ? <div className="space-y-4" data-testid="teaching-static"><h4 className="font-bold">{t("allSteps")}</h4>{[...model.beats, ...model.misconception.reteach].map(item => <article key={item.id} className="space-y-2">{workspace(item.state)}<p>{text(item.caption)}</p>{item.why && <p>{t("why", { text: text(item.why) })}</p>}</article>)}{button(t("backToPlayer"), () => setShowAll(false), "compass-back-player")}</div> : inPlayer ? <div className="space-y-3">
      {workspace(beat.state)}<p aria-live="polite" aria-atomic="true" data-testid="teaching-caption">{text(beat.caption)}</p>{beat.why && <p>{t("why", { text: text(beat.why) })}</p>}<p>{t("stepOf", { current: cursor.beat + 1, total: beats.length })}</p>
      <div className="flex flex-wrap gap-2">{button(t("back"), () => move(cursor.stage, cursor.beat - 1), "compass-back", cursor.beat === 0)}{button(t("replay"), () => move(cursor.stage), "compass-replay")}{onSpeak && button(t("hearStep"), () => onSpeak(text(beat.caption)), "compass-hear")}{button(t("allSteps"), () => setShowAll(true), "compass-all")}
        {cursor.beat < beats.length - 1 ? button(t("next"), () => move(cursor.stage, cursor.beat + 1), "teaching-next") : button(t(cursor.stage === "model" ? "yourTurn" : "tryNewOne"), () => move(cursor.stage === "model" ? "guided" : "fresh"), "teaching-your-turn")}
        {cursor.stage === "model" && button(t("skipToTurn"), () => { telemetry.skipped({ segmentId: segment.segmentId, stage: "model" }); move("guided"); }, "teaching-skip")}
      </div>
    </div> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
      const task = cursor.stage === "guided" ? model.guided : model.misconception.fresh, right = pick === task.correct;
      return <div className="space-y-3"><p className="font-semibold">{text(task.prompt)}</p>{workspace(task.state, true)}
        <RadioChoices labels={task.choices.map(c => text(c.label))} picked={pick} locked={right} label={s("choices")} prefix="teaching-choice" choose={index => {
          const correct = index === task.correct, hintIndex = Math.min(fails + (correct ? 0 : 1), task.hints.length);
          attempts.current++; telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: attempts.current, correct, hintIndex });
          setPick(index); if (!correct) setFails(n => n + 1);
        }} />
        {pick !== null && <div role="status" aria-live="polite" data-testid="compass-feedback" className="rounded-xl border-2 border-info bg-teaching-info-bg p-3"><p>{text(right ? task.right : task.choices[pick]!.feedback ?? "")}</p>{!right && task.hints.length > 0 && <p>{text(task.hints[Math.min(fails - 1, task.hints.length - 1)]!)}</p>}</div>}
        {button(t("next"), () => move(cursor.stage === "guided" ? "misconception" : "apply"), "teaching-guided-next", !right)}
      </div>;
    })() : cursor.stage === "misconception" ? <div className="space-y-3">
      <p className="font-semibold">{text(model.misconception.prompt)}</p>{workspace(model.misconception.state, true)}
      <RadioChoices labels={[t("yesItIs"), t("noItIsNot")]} picked={claim === null ? null : claim ? 0 : 1} label={s("claimChoices")} prefix="teaching-claim" choose={index => { const yes = index === 0; telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: model.misconception.id, correct: yes === model.misconception.claimHolds }); setClaim(yes); }} />
      {claim !== null && <p role="status" className="rounded-xl border-2 border-info bg-teaching-info-bg p-3">{text(claim ? model.misconception.feedbackYes : model.misconception.feedbackNo)}</p>}
      {button(t("showWhy"), () => move("reteach"), "teaching-reteach", claim === null)}
    </div> : cursor.stage === "apply" ? <div className="space-y-3"><p>{text(model.apply.prompt)}</p>
      <RadioChoices labels={model.apply.options.map(option => text(option.label))} picked={applyPick} choose={setApplyPick} label={s("applyChoices")} prefix="compass-apply" />
      {applyPick !== null && workspace(model.apply.options[applyPick]!.state, true)}
      <ul className="space-y-1">{model.apply.reflectionStems.map(stem => <li key={stem}>{text(stem)}</li>)}</ul>
      <label className="block font-semibold">{s("reflection")}<textarea className="mt-1 block min-h-28 w-full min-w-0 rounded-xl border-2 border-muted p-3 focus-visible:outline focus-visible:outline-4 focus-visible:outline-info" maxLength={1200} value={reflection} onChange={e => setReflection(e.target.value)} /></label>
      {button(t("next"), () => move("done"), "compass-apply-next")}
    </div> : <div className="space-y-3"><p>{s("doneNote")}</p>{button(t("readyToPractice"), () => { if (!done.current && !awaitingNext) { done.current = true; onDone(); } }, "teaching-done", awaitingNext)}{button(t("watchAgain"), () => { done.current = false; move("model"); }, "compass-watch")}</div>}
  </section>;
}
