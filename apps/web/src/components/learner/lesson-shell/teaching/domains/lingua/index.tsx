"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import type { TeachingEventPayloadMap } from "@aivo/lesson-shell/client";
import { useTeachingTelemetry } from "../../TeachingTelemetry";
import type { TeachingStudioProps } from "../../TeachingStudio";
import type { LinguaSceneModel } from "./types";
import { LinguaSceneView } from "./LinguaSceneView";

const LINGUA_MODEL_KINDS = ["lingua_mediation_bridge", "lingua_composer", "lingua_script_board", "lingua_lexical_map", "lingua_form_builder", "lingua_entry_map", "lingua_listening_timeline", "lingua_register_roleplay", "lingua_text_reader", "lingua_speech_rehearsal"] as const;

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
export function LinguaTeachingStudio(props: TeachingStudioProps) {
  return (LINGUA_MODEL_KINDS as readonly string[]).includes((props.segment.model as { kind: string }).kind) ? <LinguaPlayer key={props.segment.segmentId} {...props} /> : null;
}
function LinguaPlayer({ segment, interestSlug, largeText, reducedMotion, awaitingNext, cursorKey, onSpeak, onDone }: TeachingStudioProps) {
  const t = useTranslations("learner.lesson.teaching");
  const e = useTranslations("learner.lesson.teaching.domains.lingua");
  const model = segment.model as unknown as LinguaSceneModel;
  const telemetry = useTeachingTelemetry();
  const viewed = React.useRef(new Set<number>());
  const previousStage = React.useRef<Stage | null>(null);
  const attempts = React.useRef({ picked: 0, hints: 0 });
  const [cursor, setCursor] = React.useState(() => restore(cursorKey));
  const [playing, setPlaying] = React.useState(false);
  const [all, setAll] = React.useState(false);
  const [choice, setChoice] = React.useState<number | null>(null);
  const [claim, setClaim] = React.useState<boolean | null>(null);
  const [plain, setPlain] = React.useState(false);
  const acknowledged = React.useRef(false);
  const player = cursor.stage === "model" || cursor.stage === "reteach";
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const index = Math.min(cursor.beat, beats.length - 1);
  const beat = beats[index]!;
  const guided = cursor.stage === "fresh" ? model.misconception.fresh : model.guided;
  const bridge = !plain && model.bridges?.find(b => b.interest === interestSlug);
  const move = (stage: Stage, beat = 0) => { attempts.current = { picked: 0, hints: 0 }; setCursor({ stage, beat }); setChoice(null); setClaim(null); setPlaying(false); };
  const pick = (picked: number) => {
    const correct = picked === guided.correct;
    attempts.current.picked += 1;
    if (!correct && guided.hints.length) attempts.current.hints = 1;
    const payload: TeachingEventPayloadMap["teaching_guided_attempt"] = { segmentId: segment.segmentId, taskId: guided.id, pickedCount: Math.min(100, attempts.current.picked), correct, hintIndex: attempts.current.hints };
    telemetry.guidedAttempt(payload);
    setChoice(picked);
  };
  const answerClaim = (answer: boolean) => { telemetry.misconceptionAnswered({ segmentId: segment.segmentId, correct: answer === model.misconception.claimHolds }); setClaim(answer); };
  const skip = () => { telemetry.skipped({ segmentId: segment.segmentId, stage: cursor.stage }); move(cursor.stage === "fresh" ? "done" : "misconception"); };
  React.useEffect(() => {
    const shown = all ? model.beats.map((b, i) => ({ b, i, stage: "model" })) : player ? [{ b: beat, i: index + (cursor.stage === "reteach" ? model.beats.length : 0), stage: cursor.stage }] : [];
    for (const { b, i, stage } of shown) if (!viewed.current.has(i)) {
      viewed.current.add(i);
      telemetry.beatViewed({ segmentId: segment.segmentId, beat: i, beatId: b.id, stage });
    }
    if (!all && cursor.stage === "reteach" && previousStage.current !== "reteach") telemetry.reteachViewed({ segmentId: segment.segmentId, taskId: model.guided.id });
    if (!all) previousStage.current = cursor.stage;
  }, [all, player, beat, index, cursor.stage, model, segment.segmentId, telemetry]);
  const next = () => index < beats.length - 1 ? move(cursor.stage, index + 1) : move(cursor.stage === "reteach" ? "fresh" : "guided");
  React.useEffect(() => { if (cursorKey) try { sessionStorage.setItem(cursorKey, JSON.stringify(cursor)); } catch { /* Keep memory cursor. */ } }, [cursorKey, cursor]);
  React.useEffect(() => {
    if (!playing || !player || all || reducedMotion || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => index < beats.length - 1 ? setCursor({ ...cursor, beat: index + 1 }) : next(), 5000);
    return () => clearTimeout(timer);
  });
  return <div className={`min-w-0 space-y-4 ${largeText ? "text-xl" : "text-base"}`} data-testid="lingua-studio">
    <p>{e("practiceOnly")}</p><p>{e("simulation")}</p><p>{e("unavailable")}</p>
    {bridge && <aside><p>{bridge.caption}</p><button type="button" onClick={() => setPlain(true)}>{e("plain")}</button></aside>}
    <button type="button" onClick={() => setAll(!all)}>{t(all ? "backToPlayer" : "allSteps")}</button>
    {all ? model.beats.map(b => <section key={b.id}><p>{b.caption}</p>{b.why && <p>{t("why")}: {b.why}</p>}<LinguaSceneView state={b.state} caption={b.caption} /></section>) : <>
      {player && <>
        <p aria-live="polite">{beat.caption}</p>{beat.why && <p>{t("why")}: {beat.why}</p>}
        <LinguaSceneView state={beat.state} caption={beat.caption} />
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => move(cursor.stage, 0)}>{t("replay")}</button>
          <button type="button" disabled={index === 0} onClick={() => move(cursor.stage, index - 1)}>{t("back")}</button>
          <button type="button" data-testid="lingua-next" onClick={next}>{t("next")}</button>
          {!reducedMotion && <button type="button" onClick={() => setPlaying(!playing)}>{t(playing ? "pause" : "play")}</button>}
          {onSpeak && <button type="button" onClick={() => onSpeak(beat.caption)}>{t("hearStep")}</button>}
        </div>
      </>}
      {(cursor.stage === "guided" || cursor.stage === "fresh") && <section>
        <h3>{t("yourTurn")}</h3><p>{guided.prompt}</p><LinguaSceneView state={guided.state} caption={guided.prompt} />
        <div className="flex flex-col gap-2">{guided.choices.map((c, i) => <button type="button" className="min-h-12 rounded-lg border p-3 text-left" key={i} data-testid={`lingua-choice-${i}`} lang={c.state.display.mediation?.selectedLanguage ?? ((model.kind === "lingua_composer" || model.kind === "lingua_script_board" || model.kind === "lingua_form_builder") ? "es" : undefined)} dir={(model.kind === "lingua_mediation_bridge" || model.kind === "lingua_composer" || model.kind === "lingua_script_board") ? "ltr" : undefined} onClick={() => pick(i)}>{c.label}</button>)}</div>
        {choice !== null && <p role="status">{choice === guided.correct ? guided.right : guided.hints[0]}</p>}
        {choice !== null && <div data-testid="lingua-response"><LinguaSceneView state={guided.choices[choice]!.state} caption={guided.prompt} /></div>}
        {choice === guided.correct && <button type="button" data-testid="lingua-guided-next" onClick={() => move(cursor.stage === "fresh" ? "done" : "misconception")}>{t("next")}</button>}
        <button type="button" onClick={skip}>{t("skipTogether")}</button>
      </section>}
      {cursor.stage === "misconception" && <section>
        <p>{model.misconception.prompt}</p><LinguaSceneView state={model.misconception.state} caption={model.misconception.prompt} />
        <button type="button" onClick={() => answerClaim(true)}>{t("yesItIs")}</button><button type="button" onClick={() => answerClaim(false)}>{t("noItIsNot")}</button>
        {claim !== null && <><p role="status">{claim ? model.misconception.feedbackYes : model.misconception.feedbackNo}</p><button type="button" onClick={() => move("reteach")}>{t("showWhy")}</button></>}
      </section>}
      {cursor.stage === "done" && <><p>{t("doneNote")}</p><button type="button" disabled={awaitingNext} onClick={() => { if (!acknowledged.current) { acknowledged.current = true; onDone(); } }}>{t("readyToPractice")}</button></>}
      {!player && <button type="button" onClick={() => move("model")}>{t("watchAgain")}</button>}
    </>}
  </div>;
}

export const linguaTeachingDomain = {
  kinds: LINGUA_MODEL_KINDS as readonly string[],
  Studio: LinguaTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
