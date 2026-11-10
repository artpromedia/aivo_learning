"use client";

import * as React from "react";
import { museGuidedParticipation } from "./MuseEvidence";
import { useTeachingTelemetry } from "../../TeachingTelemetry";
import { useTranslations } from "next-intl";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { MuseStateView, type DisplayModel } from "./MuseStateView";

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "create" | "done";
const stages: Stage[] = ["model", "guided", "misconception", "reteach", "fresh", "create", "done"];
export function MuseStudio({ segment, tutor, interestSlug, largeText, reducedMotion, awaitingNext, cursorKey, onSpeak, onDone }: TeachingStudioProps) {
  const t = useTranslations("learner.lesson.teaching"), s = useTranslations("learner.lesson.teaching.domains.muse");
  const model = segment.model as unknown as DisplayModel;
  const telemetry = useTeachingTelemetry();
  const [cursor, setCursor] = React.useState<{ stage: Stage; beat: number }>(() => {
    try {
      const saved = JSON.parse(cursorKey ? window.sessionStorage.getItem(cursorKey) ?? "null" : "null");
      if (saved && stages.includes(saved.stage) && Number.isInteger(saved.beat)) return { stage: saved.stage, beat: Math.max(0, Math.min(saved.beat, (saved.stage === "reteach" ? model.misconception.reteach : model.beats).length - 1)) };
    } catch { /* use the first beat */ }
    return { stage: "model", beat: 0 };
  });
  const [plain, setPlain] = React.useState(false), [showAll, setShowAll] = React.useState(false), [playing, setPlaying] = React.useState(false);
  const [pick, setPick] = React.useState<number | null>(null), [fails, setFails] = React.useState(0), [claim, setClaim] = React.useState<boolean | null>(null);
  const [artifactPick, setArtifactPick] = React.useState<string | null>(null), [reflection, setReflection] = React.useState(""), [saved, setSaved] = React.useState(false);
  const saveArtifact = () => {
    try { window.sessionStorage.setItem(`muse-artifact/${segment.segmentId}`, JSON.stringify({ pick: artifactPick, reflection, guidedEvidence: [model.guided, model.misconception.fresh].map(museGuidedParticipation), ...(model.create.options.some(o => "studio" in o.state) ? { state: model.create.options.find(o => o.id === artifactPick)?.state } : {}) })); setSaved(true); } catch { setSaved(false); }
  };
  const done = React.useRef(false), osReduced = useMediaFlag("(prefers-reduced-motion: reduce)", false);
  const reduced = reducedMotion || osReduced;
  const serverRealized = "realization" in segment && segment.realization != null;
  const theme = serverRealized || plain ? undefined : model.themes?.find(v => v.variant === interestSlug);
  const realize = (text: string) => Object.entries(theme?.nouns ?? {}).reduce((out, [from, to]) => out.split(from).join(to), text);
  const format = (text: string, _state: DisplayModel["guided"]["state"]) => realize(text);
  const display = <T,>(state: T): T => JSON.parse(realize(JSON.stringify(state))) as T;
  const move = (stage: Stage, beat = 0) => { setCursor({ stage, beat }); setPick(null); setClaim(null); setFails(0); setPlaying(false); };
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach", beat = beats[cursor.beat]!;
  React.useEffect(() => {
    const view = (b: DisplayModel["beats"][number], index: number, stage: "model" | "reteach") => telemetry.beatViewed({ segmentId: segment.segmentId, beat: index + (stage === "reteach" ? model.beats.length : 0), beatId: b.id, stage });
    if (showAll) {
      model.beats.forEach((b, index) => view(b, index, "model"));
      model.misconception.reteach.forEach((b, index) => view(b, index, "reteach"));
    } else if (inPlayer) view(beat, cursor.beat, cursor.stage as "model" | "reteach");
  }, [showAll, inPlayer, beat, cursor.beat, cursor.stage, model, segment.segmentId, telemetry]);
  const reteachShown = showAll || cursor.stage === "reteach", wasReteaching = React.useRef(false);
  React.useEffect(() => {
    if (reteachShown && !wasReteaching.current) telemetry.reteachViewed({ segmentId: segment.segmentId, taskId: model.guided.id });
    wasReteaching.current = reteachShown;
  }, [reteachShown, segment.segmentId, model.guided.id, telemetry]);
  React.useEffect(() => { if (cursorKey) try { window.sessionStorage.setItem(cursorKey, JSON.stringify(cursor)); } catch { /* memory-only resume */ } }, [cursor, cursorKey]);
  React.useEffect(() => {
    if (!playing || reduced || !inPlayer || cursor.beat >= beats.length - 1) { setPlaying(false); return; }
    const timer = window.setTimeout(() => setCursor(c => ({ ...c, beat: c.beat + 1 })), 5000);
    return () => window.clearTimeout(timer);
  }, [playing, reduced, inPlayer, cursor.beat, beats.length]);
  const button = (label: string, fn: () => void, id?: string, disabled = false, state?: DisplayModel["guided"]["state"]) => <button type="button" className="min-h-11 rounded-lg border-2 border-current px-4 py-2 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50" onClick={fn} data-testid={id} disabled={disabled}>{state ? format(label, state) : label}</button>;
  return <section className={`min-w-0 space-y-4 ${largeText ? "text-lg" : "text-base"}`} data-testid={showAll ? "teaching-static" : "teaching-studio"} data-stage={cursor.stage}>
    <h3 className="font-bold">{t("tutorShowing", { tutor: tutor.name })} · {format(model.construct, model.beats[0]!.state)}</h3>
    {!serverRealized && model.themes && button(s(plain ? "themedVersion" : "plainVersion"), () => setPlain(v => !v), "teaching-use-plain")}
    {showAll ? <><ol className="space-y-4">{[...model.beats, ...model.misconception.reteach].map(b => <li key={b.id}><MuseStateView focus={model.focus} state={display(b.state)} /><p>{format(b.caption, b.state)}</p>{b.why && <p>{format(t("why", { text: b.why }), b.state)}</p>}</li>)}</ol>{button(t("backToPlayer"), () => setShowAll(false))}</> : inPlayer ? <>
      <MuseStateView focus={model.focus} state={display(beat.state)} /><p aria-live="polite" data-testid="teaching-caption">{format(beat.caption, beat.state)}</p>{beat.why && <p>{format(t("why", { text: beat.why }), beat.state)}</p>}
      <p>{t("stepOf", { current: cursor.beat + 1, total: beats.length })}</p>
      <div className="flex flex-wrap gap-2">
        {button(t("back"), () => move(cursor.stage, cursor.beat - 1), undefined, cursor.beat === 0)}
        {button(t("replay"), () => move(cursor.stage), undefined, cursor.beat === 0 || reduced)}
        {button(t(playing ? "pause" : "play"), () => setPlaying(v => !v), undefined, reduced || cursor.beat === beats.length - 1)}
        {onSpeak && button(t("hearStep"), () => onSpeak(realize(beat.caption)))}
        {button(t("allSteps"), () => { setPlaying(false); setShowAll(true); })}
        {cursor.beat < beats.length - 1 ? button(t("next"), () => move(cursor.stage, cursor.beat + 1), "teaching-next") : button(t(cursor.stage === "model" ? "yourTurn" : "tryNewOne"), () => move(cursor.stage === "model" ? "guided" : "fresh"), "teaching-your-turn")}
        {cursor.stage === "model" && button(t("skipToTurn"), () => { telemetry.skipped({ segmentId: segment.segmentId, stage: "model" }); move("guided"); }, "teaching-skip")}
      </div>
    </> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
      const task = cursor.stage === "guided" ? model.guided : model.misconception.fresh;
      const right = pick === task.correct;
      return <><p>{format(task.prompt, task.state)}</p><MuseStateView focus={model.focus} state={display(task.state)} task />
        <div className="grid gap-2">{task.choices.map((c, i) => <React.Fragment key={i}>{button(realize(c.label), () => { telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: 1, correct: i === task.correct, hintIndex: Math.min(fails + (i === task.correct ? 0 : 1), task.hints.length) }); setPick(i); if (i !== task.correct) setFails(n => n + 1); }, `teaching-choice-${i}`, right, task.state)}</React.Fragment>)}</div>
        {pick !== null && <p role="status" data-testid={right ? "teaching-guided-right" : "teaching-hint"}>{format(right ? task.right : task.choices[pick]!.feedback ?? "", task.state)} {right ? t("practiceNote") : format(task.hints[Math.min(fails - 1, task.hints.length - 1)]!, task.state)}</p>}
        {button(t("next"), () => move(cursor.stage === "guided" ? "misconception" : "create"), "teaching-guided-next", !right)}
      </>;
    })() : cursor.stage === "misconception" ? <>
      <p>{format(model.misconception.prompt, model.misconception.state)}</p><MuseStateView focus={model.focus} state={display(model.misconception.state)} task />
      <div className="flex flex-wrap gap-2">{button(t("yesItIs"), () => { telemetry.misconceptionAnswered({ segmentId: segment.segmentId, correct: model.misconception.claimHolds }); setClaim(true); }, "teaching-claim-yes")}{button(t("noItIsNot"), () => { telemetry.misconceptionAnswered({ segmentId: segment.segmentId, correct: !model.misconception.claimHolds }); setClaim(false); }, "teaching-claim-no")}</div>
      {claim !== null && <p role="status">{format(claim ? model.misconception.feedbackYes : model.misconception.feedbackNo, model.misconception.state)}</p>}
      {button(t("showWhy"), () => move("reteach"), "teaching-reteach", claim === null)}
    </> : cursor.stage === "create" ? <>
      <p>{realize(model.create.prompt)}</p>
      {model.create.options.map(o => <div key={o.id}><MuseStateView focus={model.focus} state={display(o.state)} task />{button(realize(o.label), () => { setArtifactPick(o.id); setSaved(false); }, `muse-create-${o.id}`)}</div>)}
      <label className="block">{s("reflection")}<textarea className="block w-full rounded border-2 border-current p-2" value={reflection} maxLength={1200} onChange={e => { setReflection(e.target.value); setSaved(false); }} /></label>
      <ul>{model.create.reflectionStems.map(stem => <li key={stem}>{realize(stem)}</li>)}</ul>
      {button(s("saveArtifact"), saveArtifact, "muse-save", !artifactPick)}
      <p role="status">{s(saved ? "artifactSaved" : "artifactLocal")}</p>
      {button(t("next"), () => move("done"), "muse-create-next", !saved)}
    </> : <><p>{t("doneNote")}</p>{button(t("readyToPractice"), () => { if (!done.current && !awaitingNext) { done.current = true; onDone(); } }, "teaching-done", awaitingNext)}{button(t("watchAgain"), () => { done.current = false; move("model"); })}</>}
  </section>;
}
