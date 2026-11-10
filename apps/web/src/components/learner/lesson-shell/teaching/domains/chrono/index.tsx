"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { FOCUS_RING } from "../../../identity";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { ChronoView } from "./ChronoView";
import { useTeachingTelemetry } from "../../TeachingTelemetry";
import { CHRONO_KINDS, isChronoModel, type ChronoModel, type Stage, type Translate } from "./types";

interface Cursor { stage: Stage; beat: number }
const stages: Stage[] = ["model", "guided", "misconception", "reteach", "fresh", "done"];
function restore(key: string | null | undefined, model: ChronoModel): Cursor {
  try {
    const saved = key && typeof window !== "undefined" ? JSON.parse(window.sessionStorage.getItem(key) ?? "null") as Partial<Cursor> | null : null;
    if (saved && stages.includes(saved.stage as Stage)) return { stage: saved.stage!, beat: Math.max(0, Math.min(Number.isInteger(saved.beat) ? saved.beat! : 0, (saved.stage === "reteach" ? model.misconception.reteach.length : model.beats.length) - 1)) };
  } catch { /* Storage is optional. */ }
  return { stage: "model", beat: 0 };
}

function ChronoPlayer({ model, ...props }: TeachingStudioProps & { model: ChronoModel }) {
  const telemetry = useTeachingTelemetry();
  const picks = React.useRef(0);
  const t: Translate = useTranslations("learner.lesson.teaching.domains.chrono");
  const osReduced = useMediaFlag("(prefers-reduced-motion: reduce)", false);
  const reduced = props.reducedMotion || osReduced;
  const [cursor, setCursor] = React.useState(() => restore(props.cursorKey, model));
  const [showAll, setShowAll] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const [choice, setChoice] = React.useState<string | null>(null);
  const [hintCount, setHintCount] = React.useState(0);
  const [reflection, setReflection] = React.useState<string | null>(null);
  const done = React.useRef(false);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const mounted = React.useRef(false);
  const player = cursor.stage === "model" || cursor.stage === "reteach";
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const beat = beats[cursor.beat];
  const last = cursor.beat >= beats.length - 1;
  React.useEffect(() => { if (props.cursorKey) { try { window.sessionStorage.setItem(props.cursorKey, JSON.stringify(cursor)); } catch { /* Storage is optional. */ } } }, [cursor, props.cursorKey]);
  React.useEffect(() => { if (mounted.current) heading.current?.focus(); else mounted.current = true; }, [cursor.stage, showAll]);
  React.useEffect(() => {
    if (!playing) return;
    if (reduced || !player || last || showAll) { setPlaying(false); return; }
    const id = window.setTimeout(() => setCursor((value) => ({ ...value, beat: value.beat + 1 })), 5000);
    return () => window.clearTimeout(id);
  }, [playing, reduced, player, last, showAll, cursor.beat]);
  React.useEffect(() => { if (player && !showAll) telemetry.beatViewed({ segmentId: props.segment.segmentId, beat: cursor.beat, beatId: beat.id, stage: cursor.stage }); }, [telemetry, props.segment.segmentId, player, showAll, cursor.beat, beat.id, cursor.stage]);
  React.useEffect(() => { if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId: props.segment.segmentId }); }, [telemetry, props.segment.segmentId, cursor.stage]);
  const move = (stage: Stage) => { picks.current = 0; setPlaying(false); setChoice(null); setReflection(null); setHintCount(0); setCursor({ stage, beat: 0 }); };
  const finish = () => { if (props.awaitingNext || done.current) return; done.current = true; move("done"); props.onDone(); };
  const button = `min-h-11 rounded-lg border-2 bg-surface px-4 py-2 font-bold ${FOCUS_RING}`;
  const style = { color: props.tutor.color, borderColor: props.tutor.border };
  const view = (display: typeof beat.state.display) => <ChronoView kind={model.kind} display={display} t={t} task={cursor.stage === "guided" || cursor.stage === "fresh"} />;
  const all = [...model.beats, ...model.misconception.reteach];
  const stageTitle = cursor.stage === "model" ? t("showing", { tutor: props.tutor.name }) : cursor.stage === "fresh" ? t("fresh") : cursor.stage === "reteach" ? t("reteach") : cursor.stage === "misconception" ? t("explanation") : cursor.stage === "done" ? t("finished") : t("yourTurn");
  return <section className={`min-w-0 space-y-4 font-rounded leading-relaxed text-ink ${props.largeText ? "text-lg" : "text-base"}`} aria-label={t("title")} data-testid="chrono-studio" data-stage={cursor.stage}>
    <h2 ref={heading} tabIndex={-1} className="font-heading font-bold">{showAll ? t("allSteps") : stageTitle}</h2><p className="text-muted">{t("practice")}</p>
    {showAll ? <><ol className="space-y-5">{all.map((item, index) => <li key={`${item.id}-${index}`} className="space-y-3">{view(item.state.display)}<p>{item.caption}</p>{item.why && <p>{t("why", { text: item.why })}</p>}</li>)}</ol><button type="button" className={button} style={style} onClick={() => setShowAll(false)}>{t("backToPlayer")}</button></>
      : player ? <>
        {view(beat.state.display)}<div className="space-y-2 rounded-lg border-l-4 bg-surface p-4" style={{ borderColor: props.tutor.color }}><p aria-live="polite" data-testid="chrono-caption">{beat.caption}</p>{beat.why && <p>{t("why", { text: beat.why })}</p>}</div>
        <p>{t("step", { current: cursor.beat + 1, total: beats.length })}</p><div className="flex flex-wrap gap-2">
          <button type="button" className={button} style={style} disabled={cursor.beat === 0} onClick={() => { setPlaying(false); setCursor((value) => ({ ...value, beat: value.beat - 1 })); }}>{t("back")}</button>
          <button type="button" className={button} style={style} onClick={() => { setPlaying(false); setCursor((value) => ({ ...value, beat: 0 })); }}>{t("replay")}</button>
          {!reduced && !last && <button type="button" className={button} style={style} aria-pressed={playing} onClick={() => setPlaying((value) => !value)}>{playing ? t("pause") : t("play")}</button>}
          <button type="button" className={button} style={style} onClick={() => { setPlaying(false); setShowAll(true); }}>{t("allSteps")}</button>
          {props.onSpeak && <button type="button" className={button} style={style} onClick={() => props.onSpeak?.(beat.caption)}>{t("listen")}</button>}
          {!last && <button type="button" className={button} style={style} data-testid="chrono-next" onClick={() => { setPlaying(false); setCursor((value) => ({ ...value, beat: value.beat + 1 })); }}>{t("next")}</button>}
          <button type="button" className={button} style={style} data-testid="chrono-turn" onClick={() => { if (cursor.stage === "model" && !last) telemetry.skipped({ segmentId: props.segment.segmentId, stage: "model" }); move(cursor.stage === "model" ? "guided" : "fresh"); }}>{cursor.stage === "model" ? t("yourTurn") : t("fresh")}</button>
        </div>
      </> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
        const task = cursor.stage === "guided" ? model.guided : model.fresh;
        const response = task.presentation.responses.find((entry) => entry.id === choice);
        return <><p className="font-bold">{task.prompt}</p>{task.statement && <p>{task.statement}</p>}{view(task.state.display)}
          <div className="grid min-w-0 gap-2 sm:grid-cols-2">{task.presentation.choices.map((item) => <button key={item.id} type="button" className={`${button} break-words text-start`} style={style} aria-pressed={choice === item.id} data-testid="chrono-choice" onClick={() => { setChoice(item.id); telemetry.guidedAttempt({ segmentId: props.segment.segmentId, taskId: task.id, pickedCount: ++picks.current, correct: task.presentation.responses.find((entry) => entry.id === item.id)!.accepted, hintIndex: hintCount }); }}>{item.label}</button>)}</div>
          {hintCount < task.hints.length && <button type="button" className={button} style={style} onClick={() => setHintCount((value) => value + 1)}>{t("hint")}</button>}<ul className="space-y-1">{task.hints.slice(0, hintCount).map((hint, index) => <li key={index}>{hint}</li>)}</ul>
          {response && <div role="status" className="space-y-2 rounded-lg border border-ink/20 bg-surface p-4" data-testid="chrono-feedback"><h3 className="font-bold">{t("explanation")}</h3><p>{response.explanation}</p></div>}
          <button type="button" className={button} style={style} disabled={!response || props.awaitingNext} onClick={() => { if (cursor.stage === "guided") move("misconception"); else finish(); }}>{cursor.stage === "guided" ? t("continue") : t("finish")}</button>
        </>;
      })() : cursor.stage === "misconception" ? <><p className="font-bold">{model.misconception.claim}</p><div className="flex flex-wrap gap-2">{(["agree", "disagree"] as const).map((option) => <button key={option} type="button" className={button} style={style} aria-pressed={reflection === option} onClick={() => { setReflection(option); telemetry.misconceptionAnswered({ segmentId: props.segment.segmentId, claimId: model.misconception.name ?? "claim", correct: option === "disagree" }); }}>{t(option)}</button>)}</div>{reflection && <><p role="status">{model.misconception.explanation}</p><button type="button" className={button} style={style} onClick={() => move("reteach")}>{t("reteach")}</button></>}</>
        : <><p role="status">{props.awaitingNext ? t("waiting") : t("finished")}</p><button type="button" className={button} style={style} disabled={props.awaitingNext || done.current} onClick={finish}>{t("finish")}</button><button type="button" className={button} style={style} onClick={() => move("model")}>{t("replay")}</button></>}
  </section>;
}

export function ChronoTeachingStudio(props: TeachingStudioProps) {
  const t = useTranslations("learner.lesson.teaching.domains.chrono");
  const model: unknown = props.segment?.model;
  return isChronoModel(model) ? <ChronoPlayer key={props.segment.segmentId} {...props} model={model} /> : <p role="status">{t("unavailable")}</p>;
}
export const chronoTeachingDomain = { kinds: CHRONO_KINDS, Studio: ChronoTeachingStudio };
