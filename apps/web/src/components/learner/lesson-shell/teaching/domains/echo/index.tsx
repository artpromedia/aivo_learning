"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { ECHO_MODEL_KINDS, type AacState, type EchoSceneModel } from "@aivo/lesson-shell/client";
import { useTeachingTelemetry } from "../../TeachingTelemetry";
import { EchoSceneView } from "./EchoSceneView";

const STAGES = ["model", "guided", "misconception", "reteach", "fresh", "done"] as const;
type Stage = typeof STAGES[number];
type Cursor = { stage: Stage; beat: number };
function restore(key: string | null | undefined): Cursor {
  try {
    const value = key ? JSON.parse(sessionStorage.getItem(key) ?? "null") : null;
    if (value && STAGES.includes(value.stage) && Number.isInteger(value.beat) && value.beat >= 0) return value;
  } catch { /* Memory-only cursor when storage is unavailable. */ }
  return { stage: "model", beat: 0 };
}
export function EchoTeachingStudio(props: TeachingStudioProps) {
  return ["aac_board", "direction_scene", "semantic_map", "sentence_builder", "listening_timeline", "conversation_map", "story_sequence", "sound_contrast", "phrase_contour", "message_composer"].includes((props.segment.model as { kind: string }).kind) ? <EchoPlayer {...props} /> : null;
}
function EchoPlayer({ segment, interestSlug, largeText, reducedMotion, awaitingNext, cursorKey, onSpeak, onDone }: TeachingStudioProps) {
  const t = useTranslations("learner.lesson.teaching");
  const e = useTranslations("learner.lesson.teaching.domains.echo");
  const telemetry = useTeachingTelemetry();
  const model = segment.model as unknown as EchoSceneModel;
  const segmentId = segment.segmentId;
  const [cursor, setCursor] = React.useState(() => restore(cursorKey));
  const [attempts, setAttempts] = React.useState({ count: 0, wrong: 0 });
  const [playing, setPlaying] = React.useState(false);
  const [all, setAll] = React.useState(false);
  const [choice, setChoice] = React.useState<number | null>(null);
  const [claim, setClaim] = React.useState<boolean | null>(null);
  const [plain, setPlain] = React.useState(false);
  const [mode, setMode] = React.useState<"aac" | "typed" | "spoken">(model.kind === "aac_board" ? "aac" : "typed");
  const [draft, setDraft] = React.useState<AacState | null>(model.kind === "aac_board" ? { ...model.guided.state, selected: [] } : null);
  const [participated, setParticipated] = React.useState(false);
  const acknowledged = React.useRef(false);
  const player = cursor.stage === "model" || cursor.stage === "reteach";
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const index = Math.min(cursor.beat, beats.length - 1);
  const beat = beats[index]!;
  const guided = cursor.stage === "fresh" ? model.misconception.fresh : model.guided;
  const bridge = !plain && model.bridges?.find(b => b.interest === interestSlug);
  const move = (stage: Stage, beat = 0) => { setCursor({ stage, beat }); setChoice(null); setClaim(null); setPlaying(false); setAttempts({ count: 0, wrong: 0 }); };
  const pick = (i: number) => {
    const correct = i === guided.correct;
    const next = { count: attempts.count + 1, wrong: attempts.wrong + (correct ? 0 : 1) };
    telemetry.guidedAttempt({ segmentId, taskId: guided.id, pickedCount: next.count, correct, hintIndex: next.wrong ? 1 : 0 });
    setAttempts(next); setChoice(i);
  };
  const answerClaim = (yes: boolean) => { telemetry.misconceptionAnswered({ segmentId, claimId: model.misconception.id, correct: yes === model.misconception.claimHolds }); setClaim(yes); };
  const skip = (to: Stage) => { telemetry.skipped({ segmentId, stage: cursor.stage }); move(to); };
  const next = () => index < beats.length - 1 ? move(cursor.stage, index + 1) : move(cursor.stage === "reteach" ? "fresh" : "guided");
  React.useEffect(() => {
    if (player) telemetry.beatViewed({ segmentId, beat: index, beatId: beat.id, stage: cursor.stage });
  }, [player, index, beat.id, cursor.stage, segmentId, telemetry]);
  React.useEffect(() => {
    if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId });
  }, [cursor.stage, segmentId, telemetry]);
  React.useEffect(() => { if (cursorKey) try { sessionStorage.setItem(cursorKey, JSON.stringify(cursor)); } catch { /* Keep memory cursor. */ } }, [cursorKey, cursor]);
  React.useEffect(() => {
    if (!playing || !player || all || reducedMotion || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => index < beats.length - 1 ? setCursor({ ...cursor, beat: index + 1 }) : next(), 5000);
    return () => clearTimeout(timer);
  });
  return <div className={`min-w-0 space-y-4 ${largeText ? "text-xl" : "text-base"}`} data-testid="echo-studio">
    <p>{e("practiceOnly")}</p>
    {bridge && <aside><p>{bridge.caption}</p><button type="button" onClick={() => setPlain(true)}>{e("plain")}</button></aside>}
    <button type="button" onClick={() => setAll(!all)}>{t(all ? "backToPlayer" : "allSteps")}</button>
    {all ? model.beats.map(b => <section key={b.id}><p>{b.caption}</p>{b.why && <p>{t("why")}: {b.why}</p>}<EchoSceneView state={b.state} /></section>) : <>
      {player && <>
        <p aria-live="polite">{beat.caption}</p>{beat.why && <p>{t("why")}: {beat.why}</p>}
        <EchoSceneView state={beat.state} />
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => move(cursor.stage, 0)}>{t("replay")}</button>
          <button type="button" disabled={index === 0} onClick={() => move(cursor.stage, index - 1)}>{t("back")}</button>
          <button type="button" data-testid="echo-next" onClick={next}>{t("next")}</button>
          {!reducedMotion && <button type="button" onClick={() => setPlaying(!playing)}>{t(playing ? "pause" : "play")}</button>}
          {onSpeak && <button type="button" onClick={() => onSpeak(beat.caption)}>{t("hearStep")}</button>}
          {cursor.stage === "model" && index < beats.length - 1 && <button type="button" data-testid="echo-skip" onClick={() => skip("guided")}>{t("skipToTurn")}</button>}
        </div>
      </>}
      {(cursor.stage === "guided" || cursor.stage === "fresh") && <section>
        <h3>{t("yourTurn")}</h3><p>{guided.prompt}</p><EchoSceneView state={guided.state} />
        <div className="flex flex-col gap-2">{guided.choices.map((c, i) => <button type="button" className="min-h-12 rounded-lg border p-3 text-left" key={i} data-testid={`echo-choice-${i}`} onClick={() => pick(i)}>{c.label}</button>)}</div>
        {choice !== null && <p role="status">{choice === guided.correct ? guided.right : guided.hints[0]}</p>}
        {choice !== null && (["conversation_map", "story_sequence", "sound_contrast", "phrase_contour", "message_composer"].includes(model.kind)) && <div data-testid="echo-response"><EchoSceneView state={guided.choices[choice]!.state} /></div>}
        {choice === guided.correct && <button type="button" data-testid="echo-guided-next" onClick={() => move(cursor.stage === "fresh" ? "done" : "misconception")}>{t("next")}</button>}
        {(["conversation_map", "story_sequence", "sound_contrast", "phrase_contour", "message_composer"].includes(model.kind)) && <button type="button" onClick={() => skip(cursor.stage === "fresh" ? "done" : "misconception")}>{t("skipTogether")}</button>}
      </section>}
      {cursor.stage === "misconception" && <section>
        <p>{model.misconception.prompt}</p><EchoSceneView state={model.misconception.state} />
        <button type="button" onClick={() => answerClaim(true)}>{t("yesItIs")}</button><button type="button" onClick={() => answerClaim(false)}>{t("noItIsNot")}</button>
        {claim !== null && <><p role="status">{claim ? model.misconception.feedbackYes : model.misconception.feedbackNo}</p><button type="button" onClick={() => move("reteach")}>{t("showWhy")}</button></>}
      </section>}
      {cursor.stage === "done" && <><p>{t("doneNote")}</p><button type="button" disabled={awaitingNext} onClick={() => { if (!acknowledged.current) { acknowledged.current = true; onDone(); } }}>{t("readyToPractice")}</button></>}
      {!player && <button type="button" onClick={() => move("model")}>{t("watchAgain")}</button>}
    </>}
    {model.practice && <details><summary>{e("practice")}</summary><p>{model.practice.prompt}</p>
      <div className="flex flex-wrap gap-3">{model.practice.modes.map(m => <button type="button" aria-pressed={mode === m} key={m} onClick={() => setMode(m)}>{m === "aac" ? "AAC" : e(m)}</button>)}</div>
      {mode === "aac" && draft && <><EchoSceneView state={draft} onPick={id => setDraft({ ...draft, selected: [...draft.selected, id] })} /><button type="button" onClick={() => setDraft({ ...draft, selected: draft.selected.slice(0, -1) })}>{t("back")}</button><button type="button" onClick={() => setDraft({ ...draft, selected: [] })}>{e("clear")}</button></>}
      {mode === "typed" && <label>{e("typed")}<textarea className="w-full rounded border p-2" /></label>}
      {mode === "spoken" && <p>{e("noRecording")}</p>}
      <button type="button" onClick={() => setParticipated(true)}>{e("practised")}</button>{participated && <p role="status">{e("participation")}</p>}
    </details>}
  </div>;
}

export const echoTeachingDomain = {
  kinds: ECHO_MODEL_KINDS as readonly string[],
  Studio: EchoTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
