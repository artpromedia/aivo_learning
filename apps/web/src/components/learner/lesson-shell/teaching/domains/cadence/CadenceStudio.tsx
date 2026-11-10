"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { CadenceStateView } from "./CadenceStateView";
import { useCadence } from "./useCadence";
import { startCadenceAudio } from "./audio";
import type { Model, State } from "./view-types";

export function CadenceStudio(props: TeachingStudioProps) { return <Studio key={props.segment.segmentId} {...props} />; }
function Studio({ segment, tutor, interestSlug, largeText, reducedMotion, awaitingNext, cursorKey, onSpeak, onDone }: TeachingStudioProps) {
  const t = useTranslations("learner.lesson.teaching.domains.cadence"), model = segment.model as unknown as Model;
  const osReduced = useMediaFlag("(prefers-reduced-motion: reduce)", false), reduced = reducedMotion || osReduced;
  const [initial] = React.useState(() => { try { return cursorKey ? JSON.parse(sessionStorage.getItem(cursorKey) ?? "null") : null; } catch { return null; } });
  const c = useCadence(model, segment.segmentId, initial, cursor => { if (cursorKey) try { sessionStorage.setItem(cursorKey, JSON.stringify(cursor)); } catch { /* memory only */ } }, reduced);
  const [plain, setPlain] = React.useState(false), [audioPlaying, setAudioPlaying] = React.useState(false), [audioError, setAudioError] = React.useState(false);
  const audio = React.useRef<ReturnType<typeof startCadenceAudio> | null>(null), done = React.useRef(false);
  React.useEffect(() => { audio.current?.stop(); setAudioPlaying(false); return () => audio.current?.stop(); }, [c.cursor, c.showAll]);
  const theme = plain || ("realization" in segment && segment.realization) ? undefined : model.themes?.find(v => v.variant === interestSlug);
  const text = (value: string) => Object.entries(theme?.nouns ?? {}).reduce((out, [a, b]) => out.split(a).join(b), value);
  const display = (state: State): State => theme ? JSON.parse(text(JSON.stringify(state))) : state;
  const button = (key: string, fn: () => void, id?: string, disabled = false, raw = false) => <button type="button" className="min-h-11 rounded-lg border-2 border-current px-4 py-2 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50" onClick={fn} data-testid={id} disabled={disabled}>{raw ? text(key) : t(key)}</button>;
  const view = (state: State, task = false) => <CadenceStateView kind={model.kind} state={display(state)} task={task} focus={model.focus} />;
  const soundEvents = c.beat.state.derived.events;
  const canHear = !(model.kind === "expression_compare" && ["instrument_family", "instrument_name", "ensemble_type", "source_group"].includes(model.focus)) && !("tempoPlan" in c.beat.state || "modulation" in c.beat.state || "holdBeats" in c.beat.state) && soundEvents.some(e => e.midi !== undefined || model.kind === "pulse_grid");
  const hear = () => {
    if (audioPlaying) { audio.current?.stop(); setAudioPlaying(false); return; }
    setAudioError(false);
    try { const next = startCadenceAudio(soundEvents, "tempoBpm" in c.beat.state ? c.beat.state.tempoBpm : 60, model.kind === "pulse_grid"); audio.current = next; setAudioPlaying(true); void next.finished.then(() => { if (audio.current === next) setAudioPlaying(false); }); } catch { setAudioError(true); }
  };
  return <section className={"min-w-0 space-y-4 break-words " + (largeText ? "text-xl" : "text-base")} data-testid="cadence-studio" data-stage={c.cursor.stage} aria-label={t("title")} onKeyDown={e => {
    if (!c.player || c.showAll || !["ArrowLeft", "ArrowRight"].includes(e.key) || (e.target as HTMLElement).tagName === "TEXTAREA") return;
    e.preventDefault(); c.move(c.cursor.stage, c.cursor.beat + (e.key === "ArrowLeft" ? -1 : 1));
  }}>
    <h3 className="font-bold">{t("showing", { tutor: tutor.name })} · {text(model.construct)}</h3>
    {button(plain ? "themed" : "plain", () => setPlain(v => !v), "cadence-plain")}
    {c.player ? <>
      <p>{t("exposureNote")}</p>
      {c.showAll ? <ol className="space-y-4">{c.beats.map(b => <li key={b.id}>{view(b.state)}<p>{text(b.caption)}</p>{b.why && <p>{text(b.why)}</p>}</li>)}</ol> : <>{view(c.beat.state)}<p aria-live="polite" data-testid="cadence-caption">{text(c.beat.caption)}</p>{c.beat.why && <p>{text(c.beat.why)}</p>}<p>{t("step", { current: c.cursor.beat + 1, total: c.beats.length })}</p></>}
      <div className="flex flex-wrap gap-2">
        {button("back", () => c.move(c.cursor.stage, c.cursor.beat - 1), "cadence-back", c.cursor.beat === 0 || c.showAll)}
        {button("replay", () => c.move(c.cursor.stage), "cadence-replay")}
        {button(c.playing ? "pause" : "play", () => c.setPlaying(v => !v), "cadence-play", reduced || c.showAll || c.cursor.beat === c.beats.length - 1)}
        {button(c.showAll ? "player" : "all", () => { c.setPlaying(false); c.setShowAll(v => !v); }, "cadence-all")}
        {button(audioPlaying ? "stopAudio" : "hear", hear, "cadence-audio", c.showAll || !canHear)}
        {onSpeak && button("readCaption", () => onSpeak(text(c.beat.caption)))}
        {c.cursor.beat < c.beats.length - 1 ? button("next", () => c.move(c.cursor.stage, c.cursor.beat + 1), "cadence-next") : button("turn", () => c.move(c.cursor.stage === "model" ? "guided" : "fresh"), "cadence-turn")}
        {c.cursor.stage === "model" && button("skip", c.skip, "cadence-skip")}
      </div>
      {audioError && <p role="status">{t("audioUnavailable")}</p>}
    </> : c.cursor.stage === "guided" || c.cursor.stage === "fresh" ? <>
      <p>{t("practiceNote")}</p><p>{text(c.task.prompt)}</p>{view(c.task.state, c.pick !== c.task.correct)}
      <div className="grid gap-2">{c.task.choices.map((choice, i) => <React.Fragment key={i}>{button(choice.label, () => c.choose(i), "cadence-choice-" + i, c.pick === c.task.correct, true)}</React.Fragment>)}</div>
      {c.pick !== null && <p role="status" data-testid="cadence-feedback">{text(c.pick === c.task.correct ? c.task.right : c.task.choices[c.pick]!.feedback ?? "")} {c.pick !== c.task.correct && text(c.task.hints[c.hints - 1] ?? "")}</p>}
      {button("next", () => c.move(c.cursor.stage === "guided" ? "misconception" : "create"), "cadence-task-next", c.pick !== c.task.correct)}
    </> : c.cursor.stage === "misconception" ? <>
      <p>{text(model.misconception.prompt)}</p>{view(model.misconception.state, true)}
      <div className="flex flex-wrap gap-2">{button("yes", () => c.answerClaim(true), "cadence-yes", c.claim !== null)}{button("no", () => c.answerClaim(false), "cadence-no", c.claim !== null)}</div>
      {c.claim !== null && <p role="status">{text(c.claim ? model.misconception.feedbackYes : model.misconception.feedbackNo)}</p>}
      {button("why", () => c.move("reteach"), "cadence-reteach", c.claim === null)}
    </> : c.cursor.stage === "create" ? <>
      <p>{t("participationNote")}</p><p>{text(model.create.prompt)}</p>
      {model.create.options.map(o => <div key={o.id} className="space-y-2">{view(o.state, true)}{button(o.label, () => { c.setArtifact(o.id); c.setSaved(false); }, "cadence-create-" + o.id, false, true)}{c.artifact === o.id && <p>{t("selected")}</p>}</div>)}
      <label className="block">{t("reflection")}<textarea className="block w-full rounded border-2 border-current p-2" value={c.reflection} maxLength={1200} onChange={e => { c.setReflection(e.target.value); c.setSaved(false); }} /></label>
      <ul>{model.create.reflectionStems.map(v => <li key={v}>{text(v)}</li>)}</ul>
      {button("save", () => c.setSaved(true), "cadence-save", !c.artifact)}{c.saved && <p role="status">{t("saved")}</p>}
      {button("next", () => c.move("done"), "cadence-create-next", !c.saved)}
    </> : <>
      <p>{t("done")}</p>{button("ready", () => { if (!done.current && !awaitingNext) { done.current = true; onDone(); } }, "cadence-done", awaitingNext)}
      {button("again", () => { done.current = false; c.move("model"); }, "cadence-again")}
    </>}
  </section>;
}
