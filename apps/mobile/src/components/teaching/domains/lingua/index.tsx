import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import type { TeachingEventPayloadMap } from "@aivo/lesson-shell/client";
import { useTeachingTelemetry, type TeachingCursorProps } from "../../TeachingTelemetry";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import type { LinguaSceneModel } from "./types";
import { LinguaSceneView } from "./LinguaSceneView";

const LINGUA_MODEL_KINDS = ["lingua_mediation_bridge", "lingua_composer", "lingua_script_board", "lingua_lexical_map", "lingua_form_builder", "lingua_entry_map", "lingua_listening_timeline", "lingua_register_roleplay", "lingua_text_reader", "lingua_speech_rehearsal"] as const;

const STAGES = ["model", "guided", "misconception", "reteach", "fresh", "done"] as const;
type Stage = typeof STAGES[number];
type Cursor = { stage: Stage; beat: number };
const CURSORS = new Map<string, Cursor>();
function restoredCursor(value: TeachingCursorProps["initialCursor"], model: LinguaSceneModel): Cursor | null {
  if (!value || !STAGES.includes(value.stage as Stage) || !Number.isInteger(value.beat) || value.beat < 0) return null;
  const length = value.stage === "reteach" ? model.misconception.reteach.length : value.stage === "model" ? model.beats.length : 1;
  return { stage: value.stage as Stage, beat: Math.min(value.beat, length - 1) };
}
export function LinguaTeachingStudio(props: TeachingStudioNativeProps) {
  return (LINGUA_MODEL_KINDS as readonly string[]).includes((props.segment.model as { kind: string }).kind) ? <LinguaPlayer key={props.segment.segmentId} {...props} /> : null;
}
function LinguaPlayer({ segment, interestSlug, large, reducedMotion, awaitingNext, cursorKey, initialCursor, onCursorChange, onDone }: TeachingStudioNativeProps & TeachingCursorProps) {
  const t = useTranslations("learner.lesson.teaching");
  const e = useTranslations("learner.lesson.teaching.domains.lingua");
  const model = segment.model as unknown as LinguaSceneModel;
  const telemetry = useTeachingTelemetry();
  const viewed = React.useRef(new Set<number>());
  const previousStage = React.useRef<Stage | null>(null);
  const attempts = React.useRef({ picked: 0, hints: 0 });
  const [cursor, setCursor] = React.useState<Cursor>(() => restoredCursor(cursorKey ? CURSORS.get(cursorKey) : null, model) ?? restoredCursor(initialCursor, model) ?? { stage: "model", beat: 0 });
  const [choice, setChoice] = React.useState<number | null>(null);
  const [claim, setClaim] = React.useState<boolean | null>(null);
  const [all, setAll] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const [osReduced, setReduced] = React.useState(true);
  const reduced = Boolean(reducedMotion) || osReduced;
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
  React.useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduced(value); });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => { active = false; sub.remove(); };
  }, []);
  const published = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (cursorKey) CURSORS.set(cursorKey, cursor);
    const key = `${cursor.stage}:${cursor.beat}`;
    if (published.current !== key) { published.current = key; onCursorChange?.(cursor); }
  }, [cursorKey, cursor, onCursorChange]);
  React.useEffect(() => {
    if (!playing || !player || all || reduced) return;
    const timer = setTimeout(() => index < beats.length - 1 ? setCursor({ ...cursor, beat: index + 1 }) : next(), 5000);
    return () => clearTimeout(timer);
  });
  const body = [s.text, large && s.large];
  const button = (label: string, action: () => void, id?: string, disabled = false, language?: "en" | "es") => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} testID={id} accessibilityLanguage={language ?? ((model.kind === "lingua_composer" || model.kind === "lingua_script_board" || model.kind === "lingua_form_builder") && id?.startsWith("lingua-choice-") ? "es" : undefined)} onPress={action} style={s.button}><Text style={[body, (model.kind === "lingua_mediation_bridge" || model.kind === "lingua_composer" || model.kind === "lingua_script_board") && id?.startsWith("lingua-choice-") && s.scriptText]} accessibilityLanguage={language ?? ((model.kind === "lingua_composer" || model.kind === "lingua_script_board" || model.kind === "lingua_form_builder") && id?.startsWith("lingua-choice-") ? "es" : undefined)}>{label}</Text></Pressable>;
  return <View style={s.root} testID="lingua-studio">
    <Text style={body}>{e("practiceOnly")}</Text><Text style={body}>{e("simulation")}</Text><Text style={body}>{e("unavailable")}</Text>
    {bridge && <View><Text style={body}>{bridge.caption}</Text>{button(e("plain"), () => setPlain(true))}</View>}
    {button(t(all ? "backToPlayer" : "allSteps"), () => setAll(!all))}
    {all ? model.beats.map(b => <View key={b.id}><Text style={body}>{b.caption}</Text>{b.why && <Text style={body}>{t("why")}: {b.why}</Text>}<LinguaSceneView state={b.state} caption={b.caption} large={large} /></View>) : <>
      {player && <><Text style={body} accessibilityLiveRegion="polite">{beat.caption}</Text>{beat.why && <Text style={body}>{t("why")}: {beat.why}</Text>}<LinguaSceneView state={beat.state} caption={beat.caption} large={large} />
        <View style={s.buttons}>{button(t("replay"), () => move(cursor.stage, 0))}{button(t("back"), () => move(cursor.stage, index - 1), undefined, index === 0)}{button(t("next"), next, "lingua-next")}{!reduced && button(t(playing ? "pause" : "play"), () => setPlaying(!playing))}</View>
      </>}
      {(cursor.stage === "guided" || cursor.stage === "fresh") && <View style={s.root}><Text style={body}>{t("yourTurn")}</Text><Text style={body}>{guided.prompt}</Text><LinguaSceneView state={guided.state} caption={guided.prompt} large={large} />
        {guided.choices.map((c, i) => <React.Fragment key={i}>{button(c.label, () => pick(i), `lingua-choice-${i}`, false, c.state.display.mediation?.selectedLanguage)}</React.Fragment>)}
        {choice !== null && <Text style={body} accessibilityLiveRegion="polite">{choice === guided.correct ? guided.right : guided.hints[0]}</Text>}
        {choice !== null && <View testID="lingua-response"><LinguaSceneView state={guided.choices[choice]!.state} caption={guided.prompt} large={large} /></View>}
        {choice === guided.correct && button(t("next"), () => move(cursor.stage === "fresh" ? "done" : "misconception"), "lingua-guided-next")}
        {button(t("skipTogether"), skip)}
      </View>}
      {cursor.stage === "misconception" && <View style={s.root}><Text style={body}>{model.misconception.prompt}</Text><LinguaSceneView state={model.misconception.state} caption={model.misconception.prompt} large={large} />{button(t("yesItIs"), () => answerClaim(true))}{button(t("noItIsNot"), () => answerClaim(false))}
        {claim !== null && <><Text style={body} accessibilityLiveRegion="polite">{claim ? model.misconception.feedbackYes : model.misconception.feedbackNo}</Text>{button(t("showWhy"), () => move("reteach"))}</>}
      </View>}
      {cursor.stage === "done" && <><Text style={body}>{t("doneNote")}</Text>{button(t("readyToPractice"), () => { if (!acknowledged.current) { acknowledged.current = true; onDone(); } }, undefined, awaitingNext)}</>}
      {!player && button(t("watchAgain"), () => move("model"))}
    </>}
  </View>;
}

const s = StyleSheet.create({ scriptText: { writingDirection: "ltr", textAlign: "left" }, root: { gap: 12, minWidth: 0 }, text: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 22, lineHeight: 32 }, buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, button: { minHeight: 48, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg } });

export const linguaTeachingDomain = {
  kinds: LINGUA_MODEL_KINDS as readonly string[],
  Studio: LinguaTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
