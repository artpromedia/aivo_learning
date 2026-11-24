"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { AtlasScene } from "./Scene";
import type { AtlasSegment } from "./types";
import { useTeachingTelemetry } from "../../TeachingTelemetry";

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "done";
interface Cursor { segmentId: string; stage: Stage; beat: number; variant: string }
const stages: Stage[] = ["model", "guided", "misconception", "reteach", "fresh", "done"];

function restore(key: string | null | undefined, segment: AtlasSegment): Cursor {
  const fallback: Cursor = { segmentId: segment.segmentId, stage: "model", beat: 0, variant: "plain" };
  if (!key || typeof window === "undefined") return fallback;
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? "null") as Cursor | null;
    if (!saved || saved.segmentId !== segment.segmentId || !stages.includes(saved.stage) || !Number.isInteger(saved.beat)) return fallback;
    const length = saved.stage === "reteach" ? segment.model.misconception.reteach.length : segment.model.beats.length;
    return { ...saved, beat: Math.max(0, Math.min(saved.beat, length - 1)), variant: segment.model.variants?.some(v => v.variant === saved.variant) ? saved.variant : "plain" };
  } catch { return fallback; }
}

export function AtlasTeachingStudio(props: TeachingStudioProps) {
  return <Studio key={props.segment.segmentId} {...props} />;
}

function Studio({ segment: raw, largeText, reducedMotion: preference, awaitingNext, cursorKey, onSpeak, onDone }: TeachingStudioProps) {
  const segment = raw as unknown as AtlasSegment, m = segment.model;
  const telemetry = useTeachingTelemetry();
  const picks = React.useRef(0);
  const t = useTranslations("learner.lesson.teaching.domains.atlas");
  const reduced = useMediaFlag("(prefers-reduced-motion: reduce)", false) || preference;
  const [cursor, setCursor] = React.useState(() => restore(cursorKey, segment));
  const [all, setAll] = React.useState(false), [playing, setPlaying] = React.useState(false);
  const [choice, setChoice] = React.useState<number | null>(null), [hintCount, setHintCount] = React.useState(0);
  const [workedExample, setWorkedExample] = React.useState(false);
  const [claim, setClaim] = React.useState<"yes" | "no" | null>(null);
  const done = React.useRef(false);
  const selectedVariant = m.variants?.find(v => v.variant === cursor.variant);
  const beats = cursor.stage === "reteach" ? m.misconception.reteach : selectedVariant?.beats ?? m.beats;
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach", beat = beats[cursor.beat];
  React.useEffect(() => {
    const modelBeats = selectedVariant?.beats ?? m.beats;
    if (all) {
      modelBeats.forEach((b, i) => telemetry.beatViewed({ segmentId: segment.segmentId, beat: i, beatId: b.id, stage: "model" }));
      m.misconception.reteach.forEach((b, i) => telemetry.beatViewed({ segmentId: segment.segmentId, beat: modelBeats.length + i, beatId: b.id, stage: "reteach" }));
    } else if (inPlayer) {
      telemetry.beatViewed({ segmentId: segment.segmentId, beat: cursor.beat + (cursor.stage === "reteach" ? modelBeats.length : 0), beatId: beat.id, stage: cursor.stage });
    }
  }, [all, inPlayer, beat, cursor.beat, cursor.stage, m, selectedVariant, segment.segmentId, telemetry]);
  React.useEffect(() => {
    if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId: segment.segmentId });
  }, [cursor.stage, segment.segmentId, telemetry]);
  const pick = (i: number) => {
    if (cursor.stage === "guided" || cursor.stage === "fresh") {
      const task = cursor.stage === "guided" ? m.guided : m.misconception.fresh;
      telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: ++picks.current, correct: i === task.correct, hintIndex: hintCount });
    }
    setChoice(i);
  };
  const answerClaim = (answer: "yes" | "no") => {
    telemetry.misconceptionAnswered({ segmentId: segment.segmentId, correct: (answer === "yes") === m.misconception.claimHolds });
    setClaim(answer);
  };
  const last = cursor.beat >= beats.length - 1;
  React.useEffect(() => { if (cursorKey) { try { sessionStorage.setItem(cursorKey, JSON.stringify(cursor)); } catch { /* In-memory cursor remains usable. */ } } }, [cursor, cursorKey]);
  React.useEffect(() => {
    if (!playing) return;
    if (!inPlayer || last || reduced || all) { setPlaying(false); return; }
    const timer = window.setTimeout(() => setCursor(c => ({ ...c, beat: c.beat + 1 })), 5000);
    return () => window.clearTimeout(timer);
  }, [playing, inPlayer, last, reduced, all, cursor.beat]);
  const stage = (next: Stage) => { setAll(false); picks.current = 0; setPlaying(false); setChoice(null); setClaim(null); setHintCount(0); setWorkedExample(false); setCursor(c => ({ ...c, stage: next, beat: 0 })); };
  const next = () => { setPlaying(false); if (!last) setCursor(c => ({ ...c, beat: c.beat + 1 })); else stage(cursor.stage === "model" ? "guided" : "fresh"); };
  const back = () => { setPlaying(false); setCursor(c => ({ ...c, beat: Math.max(0, c.beat - 1) })); };
  const button = "min-h-11 rounded-lg border-2 border-muted bg-card px-4 py-2 font-bold disabled:opacity-50 focus-visible:outline focus-visible:outline-4 focus-visible:outline-info";
  const scene = (state: typeof m.guided.state, worked = false, key: string = cursor.stage) => <AtlasScene key={key} state={state} kind={m.kind} worked={worked} largeText={largeText} />;
  const allBeats = [...(selectedVariant?.beats ?? m.beats), ...m.misconception.reteach];
  return <section tabIndex={0} aria-label={t("studio")} data-testid="atlas-studio" data-stage={cursor.stage} data-reduced-motion={reduced} className="min-w-0 max-w-full space-y-4 [overflow-wrap:anywhere]" style={{ fontSize: largeText ? "1.25rem" : "1rem" }} onKeyDown={e => {
    if (e.target !== e.currentTarget || !inPlayer || all) return;
    if (e.key === "ArrowRight") { e.preventDefault(); next(); }
    if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
    if (e.key === "Home") { e.preventDefault(); setCursor(c => ({ ...c, beat: 0 })); }
  }}>
    <h2 className="font-bold">{m.construct}</h2>
    {segment.path && <p>{segment.path}</p>}
    {m.variants && m.variants.length > 0 && <label className="block">{t("variant")}<select className={button} value={cursor.variant} onChange={e => setCursor(c => ({ ...c, variant: e.target.value, beat: 0 }))}><option value="plain">{t("plain")}</option>{m.variants.filter(v => v.variant !== "plain").map(v => <option key={v.variant} value={v.variant}>{v.label}</option>)}</select></label>}
    {cursor.stage === "model" && <button type="button" className={button} onClick={() => { telemetry.skipped({ segmentId: segment.segmentId, stage: cursor.stage }); stage("guided"); }}>{t("skipToTurn")}</button>}
    {all ? <div data-testid="atlas-all"><ol className="space-y-5">{allBeats.map(b => <li key={b.id}>{scene(b.state, true, b.id)}<p>{b.caption}</p>{b.why && <p className="font-bold">{t("why", { text: b.why })}</p>}</li>)}</ol><button type="button" className={button} onClick={() => setAll(false)}>{t("backToPlayer")}</button></div> : inPlayer ? <>
      {scene(beat.state, true, `${cursor.stage}-${beat.id}`)}
      <p aria-live="polite" data-testid="atlas-caption">{beat.caption}</p>
      {beat.why && <p className="font-bold">{t("why", { text: beat.why })}</p>}
      <div className="flex flex-wrap gap-2"><span className="self-center">{t("stepOf", { current: cursor.beat + 1, total: beats.length })}</span>
        <button type="button" className={button} disabled={cursor.beat === 0} onClick={back}>{t("back")}</button>
        {!reduced && !last && <button type="button" className={button} aria-pressed={playing} onClick={() => setPlaying(v => !v)}>{t(playing ? "pause" : "play")}</button>}
        <button type="button" className={button} disabled={cursor.beat === 0} onClick={() => { setPlaying(false); setCursor(c => ({ ...c, beat: 0 })); }}>{t("replay")}</button>
        {onSpeak && <button type="button" className={button} onClick={() => onSpeak(beat.caption)}>{t("speak")}</button>}
        <button type="button" className={button} onClick={() => { setPlaying(false); setAll(true); }}>{t("allSteps")}</button>
        <button type="button" className={button} onClick={next}>{t(last ? cursor.stage === "model" ? "guided" : "fresh" : "next")}</button>
      </div>
    </> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
      const q = cursor.stage === "guided" ? m.guided : m.misconception.fresh;
      const showHow = () => {
        telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: q.id, pickedCount: picks.current, correct: false, hintIndex: hintCount });
        setWorkedExample(true);
      };
      const skipQuestion = () => {
        telemetry.skipped({ segmentId: segment.segmentId, stage: cursor.stage });
        stage(cursor.stage === "guided" ? "misconception" : "done");
      };
      return <><p>{q.prompt}</p>{scene(q.state)}<div role="group" aria-label={t("choices")} className="grid gap-2 sm:grid-cols-3">{q.choices.map((c, i) => <button type="button" key={i} className={button} aria-pressed={choice === i} onClick={() => pick(i)}>{c.label}</button>)}</div>
        <button type="button" className={button} disabled={hintCount >= q.hints.length} onClick={() => setHintCount(count => Math.min(q.hints.length, count + 1))}>{t("hint")}</button>{hintCount > 0 && <p role="status" data-testid="atlas-hint">{q.hints[hintCount - 1]}</p>}
        {choice !== null && choice === q.correct && <p role="status">{t("notice")} {q.right}</p>}
        {choice !== null && choice !== q.correct && !workedExample && <p role="status">{t("lookAgain")}</p>}
        {workedExample && <p role="status" data-testid="atlas-worked-example">{q.right}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={showHow} disabled={workedExample}>{t("showMeHow")}</button>
          <button type="button" className={button} onClick={skipQuestion}>{t("skipQuestion")}</button>
          <button type="button" className={button} disabled={choice !== q.correct && !workedExample} onClick={() => stage(cursor.stage === "guided" ? "misconception" : "done")}>{t("continue")}</button>
        </div></>;
    })() : cursor.stage === "misconception" ? <><p>{m.misconception.prompt}</p>{scene(m.misconception.state)}<div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={() => answerClaim("yes")}>{t("yes")}</button><button type="button" className={button} onClick={() => answerClaim("no")}>{t("no")}</button></div>{claim && <p role="status">{claim === "yes" ? m.misconception.feedbackYes : m.misconception.feedbackNo}</p>}<button type="button" className={button} disabled={!claim} onClick={() => stage("reteach")}>{t("reteach")}</button></> : <><p>{t("doneNote")}</p><button type="button" className={button} disabled={awaitingNext} onClick={() => { if (!awaitingNext && !done.current) { done.current = true; onDone(); } }}>{t("done")}</button><button type="button" className={button} onClick={() => { done.current = false; stage("model"); }}>{t("watchAgain")}</button></>}
    <ul className={largeText ? "space-y-1" : "space-y-1 text-sm"}>{(inPlayer ? beat.state : cursor.stage === "misconception" ? m.misconception.state : cursor.stage === "fresh" ? m.misconception.fresh.state : m.guided.state).inputLabels?.map((label, i) => <li key={i}>{label}</li>)}</ul>
  </section>;
}

export const atlasTeachingDomain = {
  kinds: ["atlas_grid_map", "atlas_route", "atlas_lat_long", "atlas_climate_chart", "atlas_elevation", "atlas_data_layers", "atlas_population", "atlas_flow_chain", "atlas_region_compare", "atlas_decision_matrix", "atlas_place_sort"] as readonly string[],
  Studio: AtlasTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
