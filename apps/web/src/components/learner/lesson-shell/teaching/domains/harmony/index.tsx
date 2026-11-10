"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import type { TeachingStudioProps } from "../../TeachingStudio";
import type { HarmonySceneModel } from "@aivo/lesson-shell/client";
import { useTeachingTelemetry } from "../../TeachingTelemetry";
import { HarmonySceneView } from "./HarmonySceneView";

const KINDS = ["feeling_explorer", "support_menu", "strength_evidence", "goal_plan", "consent_check", "conversation_repair", "perspective_board", "negotiation_table", "decision_board", "request_composer", "share_check", "setting_guide"] as const;
const STAGES = ["model", "guided", "misconception", "reteach", "fresh", "practice", "done"] as const;
type Stage = typeof STAGES[number];
type Cursor = { stage: Stage; beat: number };
const button = "min-h-11 rounded-lg border-2 border-violet-700 bg-white px-3 py-2 text-start font-semibold text-slate-900 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700";

function restore(key: TeachingStudioProps["cursorKey"], model: HarmonySceneModel): Cursor {
  try {
    const value: unknown = key ? JSON.parse(sessionStorage.getItem(key) ?? "null") : null;
    if (value && typeof value === "object" && "stage" in value && "beat" in value && STAGES.includes(value.stage as Stage) && typeof value.beat === "number" && Number.isInteger(value.beat) && value.beat >= 0) {
      const stage = value.stage as Stage, count = stage === "reteach" ? model.misconception.reteach.length : model.beats.length;
      return { stage, beat: Math.min(value.beat, count - 1) };
    }
  } catch { /* Keep a memory-only cursor when storage is unavailable. */ }
  return { stage: "model", beat: 0 };
}

export function HarmonyTeachingStudio(props: TeachingStudioProps) {
  if (!(KINDS as readonly string[]).includes(props.segment.model.kind)) return null;
  return <HarmonyPlayer key={props.segment.segmentId} {...props} />;
}

function HarmonyPlayer({ segment, largeText, reducedMotion, awaitingNext, cursorKey, onSpeak, onDone }: TeachingStudioProps) {
  const t = useTranslations("learner.lesson.teaching.domains.harmony");
  const model = segment.model as unknown as HarmonySceneModel;
  const telemetry = useTeachingTelemetry();
  const attempts = React.useRef(0);
  const osReducedMotion = useMediaFlag("(prefers-reduced-motion: reduce)", false);
  const [cursor, setCursor] = React.useState(() => restore(cursorKey, model));
  const [all, setAll] = React.useState(false);
  const [choice, setChoice] = React.useState<number | null>(null);
  const [claim, setClaim] = React.useState<boolean | null>(null);
  const [hints, setHints] = React.useState(0);
  const [mode, setMode] = React.useState<"choose" | "typed" | "symbols">(model.practice?.modes[0] ?? "typed");
  const [draft, setDraft] = React.useState("");
  const [participated, setParticipated] = React.useState(false);
  const acknowledged = React.useRef(false);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const touched = React.useRef(false);
  const id = React.useId();
  const player = cursor.stage === "model" || cursor.stage === "reteach";
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const beat = beats[cursor.beat]!;
  const task = cursor.stage === "fresh" ? model.misconception.fresh : model.guided;
  const move = (stage: Stage, index = 0) => { touched.current = true; setCursor({ stage, beat: index }); setChoice(null); setClaim(null); setHints(0); attempts.current = 0; };
  const next = () => cursor.beat < beats.length - 1 ? move(cursor.stage, cursor.beat + 1) : move(cursor.stage === "reteach" ? "fresh" : "guided");
  const practice = () => move(model.practice ? "practice" : "done");
  React.useEffect(() => { if (cursorKey) try { sessionStorage.setItem(cursorKey, JSON.stringify(cursor)); } catch { /* Continue in memory. */ } }, [cursorKey, cursor]);
  React.useEffect(() => { if (touched.current) heading.current?.focus(); }, [cursor, all]);
  React.useEffect(() => {
    const shown = all ? model.beats : player ? [beat] : [];
    shown.forEach(b => {
      const stage = all ? "model" : cursor.stage;
      const index = (stage === "reteach" ? model.misconception.reteach : model.beats).findIndex(candidate => candidate.id === b.id);
      telemetry.beatViewed({ segmentId: segment.segmentId, beat: stage === "reteach" ? model.beats.length + index : index, beatId: b.id, stage });
    });
  }, [all, player, beat, cursor.stage, model, segment.segmentId, telemetry]);
  const pick = (i: number) => {
    attempts.current += 1;
    telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: attempts.current, correct: i === task.correct, hintIndex: hints });
    setChoice(i);
  };
  const answerClaim = (value: boolean) => {
    telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: model.misconception.id, correct: value === model.misconception.claimHolds });
    setClaim(value);
  };
  React.useEffect(() => {
    if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId: segment.segmentId });
  }, [cursor.stage, segment.segmentId, telemetry]);
  const reteach = () => move("reteach");
  const skip = () => {
    telemetry.skipped({ segmentId: segment.segmentId, stage: cursor.stage });
    if (cursor.stage === "fresh") practice(); else move("misconception");
  };
  const scene = (state: HarmonySceneModel["guided"]["state"], reveal: boolean) => <HarmonySceneView kind={model.kind} state={state} reveal={reveal} />;
  const worked = (b: HarmonySceneModel["beats"][number]) => <section key={b.id} className="space-y-3"><p>{b.caption}</p>{b.why && <p><strong>{t("why")}: </strong>{b.why}</p>}{scene(b.state, true)}</section>;

  return <div data-testid="harmony-studio" data-reduced-motion={reducedMotion || osReducedMotion} className={`min-w-0 max-w-full space-y-4 text-slate-900 [overflow-wrap:anywhere] ${largeText ? "text-xl" : "text-base"}`}>
    <h2>{model.construct}</h2><p>{t("practiceOnly")}</p>
    <button type="button" className={button} aria-pressed={all} onClick={() => { touched.current = true; setAll(!all); }}>{t(all ? "backToPlayer" : "allSteps")}</button>
    <h3 ref={heading} tabIndex={-1} className="font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-700">{t(all ? "workedSteps" : cursor.stage)}</h3>
    {all ? <div className="space-y-6">{model.beats.map(worked)}</div> : <>
      {player && <><div aria-live="polite">{worked(beat)}</div><nav aria-label={t("playerControls")} className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => move(cursor.stage, 0)}>{t("replay")}</button>
        <button type="button" className={button} disabled={cursor.beat === 0} onClick={() => move(cursor.stage, cursor.beat - 1)}>{t("back")}</button>
        <button type="button" className={button} data-testid="harmony-next" onClick={next}>{t("next")}</button>
        {onSpeak && <button type="button" className={button} onClick={() => onSpeak(beat.caption)}>{t("hearStep")}</button>}
      </nav></>}
      {(cursor.stage === "guided" || cursor.stage === "fresh") && <section className="space-y-3" aria-labelledby={`${id}-task`}>
        <p id={`${id}-task`}>{task.prompt}</p>{scene(task.state, false)}
        <div role="group" aria-labelledby={`${id}-task`} className="flex min-w-0 flex-col gap-2">{task.choices.map((c, i) => <button type="button" className={`${button} w-full whitespace-normal`} data-testid={`harmony-choice-${i}`} aria-pressed={choice === i} key={i} onClick={() => pick(i)}>{c.label}</button>)}</div>
        <button type="button" className={button} disabled={hints === task.hints.length} onClick={() => setHints(hints + 1)}>{t("hint")}</button>
        {task.hints.slice(0, hints).map((hint, i) => <p key={i}>{hint}</p>)}
        {choice !== null && <div data-testid="harmony-response" className="space-y-3"><p role="status">{choice === task.correct ? task.right : task.hints[0]}</p>{scene(task.choices[choice]!.state, true)}</div>}
        {choice === task.correct && <button type="button" className={button} data-testid="harmony-guided-next" onClick={() => cursor.stage === "fresh" ? practice() : move("misconception")}>{t("next")}</button>}
        <button type="button" className={button} onClick={skip}>{t("skipTurn")}</button>
      </section>}
      {cursor.stage === "misconception" && <section className="space-y-3"><p>{model.misconception.prompt}</p>{scene(model.misconception.state, claim !== null)}
        <div className="flex flex-wrap gap-2"><button type="button" className={button} aria-pressed={claim === true} onClick={() => answerClaim(true)}>{t("yes")}</button><button type="button" className={button} aria-pressed={claim === false} onClick={() => answerClaim(false)}>{t("no")}</button></div>
        {claim !== null && <><p role="status">{claim ? model.misconception.feedbackYes : model.misconception.feedbackNo}</p><button type="button" className={button} onClick={reteach}>{t("showWhy")}</button></>}
      </section>}
      {cursor.stage === "practice" && model.practice && <section className="space-y-3"><p>{model.practice.prompt}</p><p>{t("practiceOnly")}</p>
        <div role="group" aria-label={t("practiceMode")} className="flex flex-wrap gap-2">{model.practice.modes.map(m => <button type="button" key={m} className={button} aria-pressed={mode === m} onClick={() => setMode(m)}>{t(m)}</button>)}</div>
        {mode === "typed" && <label className="block">{t("typed")}<textarea className={`${button} block w-full`} value={draft} onChange={event => setDraft(event.target.value)} /></label>}
        {mode === "choose" && <div role="group" aria-label={t("choose")} className="flex flex-wrap gap-2">{["tryAnother", "askHelp", "pass"].map(key => <button type="button" key={key} className={button} aria-pressed={draft === t(key)} onClick={() => setDraft(t(key))}>{t(key)}</button>)}</div>}
        {mode === "symbols" && <><div role="group" aria-label={t("symbols")} className="flex flex-wrap gap-2">{["pauseSymbol", "helpSymbol", "questionSymbol"].map((key, i) => <button type="button" key={key} className={button} aria-label={t(key)} onClick={() => setDraft(d => `${d}${["⏸", "✋", "?"][i]}`)}>{["⏸", "✋", "?"][i]} {t(key)}</button>)}</div><output aria-live="polite">{draft}</output><button type="button" className={button} onClick={() => setDraft("")}>{t("clear")}</button></>}
        <button type="button" className={button} onClick={() => setParticipated(true)}>{t("practised")}</button>{participated && <p role="status">{t("participation")}</p>}
        <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={() => move("done")}>{t("finishPractice")}</button><button type="button" className={button} onClick={() => move("done")}>{t("skipPractice")}</button></div>
      </section>}
      {cursor.stage === "done" && <><p>{t("doneNote")}</p><button type="button" className={button} disabled={awaitingNext} onClick={() => { if (!acknowledged.current) { acknowledged.current = true; onDone(); } }}>{t("continue")}</button></>}
      {!player && <button type="button" className={button} onClick={() => move("model")}>{t("watchAgain")}</button>}
    </>}
    {model.support && <aside aria-label={t("support")} className="rounded-lg border p-3">{model.support}</aside>}
  </div>;
}

export const harmonyTeachingDomain = { kinds: KINDS as readonly string[], Studio: HarmonyTeachingStudio } satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
