import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { ECHO_MODEL_KINDS, type AacState, type EchoSceneModel } from "@aivo/lesson-shell/client";
import { useTeachingTelemetry, type TeachingCursorProps } from "../../TeachingTelemetry";
import { EchoSceneView } from "./EchoSceneView";

const STAGES = ["model", "guided", "misconception", "reteach", "fresh", "done"] as const;
type Stage = typeof STAGES[number];
type Cursor = { stage: Stage; beat: number };
const CURSORS = new Map<string, Cursor>();
function fromServer(cursor: TeachingCursorProps["initialCursor"]): Cursor | null {
  if (!cursor || !(STAGES as readonly string[]).includes(cursor.stage) || !Number.isInteger(cursor.beat) || cursor.beat < 0) return null;
  return { stage: cursor.stage as Stage, beat: cursor.beat };
}
export function EchoTeachingStudio(props: TeachingStudioNativeProps) {
  return ["aac_board", "direction_scene", "semantic_map", "sentence_builder", "listening_timeline", "conversation_map", "story_sequence", "sound_contrast", "phrase_contour", "message_composer"].includes((props.segment.model as { kind: string }).kind) ? <EchoPlayer {...props} /> : null;
}
function EchoPlayer({ segment, interestSlug, large, awaitingNext, cursorKey, initialCursor, onCursorChange, onDone }: TeachingStudioNativeProps) {
  const t = useTranslations("learner.lesson.teaching");
  const e = useTranslations("learner.lesson.teaching.domains.echo");
  const telemetry = useTeachingTelemetry();
  const model = segment.model as unknown as EchoSceneModel;
  const segmentId = segment.segmentId;
  const [cursor, setCursor] = React.useState<Cursor>(() => cursorKey && CURSORS.get(cursorKey) || fromServer(initialCursor) || { stage: "model", beat: 0 });
  const [attempts, setAttempts] = React.useState({ count: 0, wrong: 0 });
  const report = React.useRef(onCursorChange);
  report.current = onCursorChange;
  const mounted = React.useRef(false);
  const [choice, setChoice] = React.useState<number | null>(null);
  const [claim, setClaim] = React.useState<boolean | null>(null);
  const [all, setAll] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const [reduced, setReduced] = React.useState(true);
  const [plain, setPlain] = React.useState(false);
  const [practice, setPractice] = React.useState(false);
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
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduced(value); });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => { active = false; sub.remove(); };
  }, []);
  React.useEffect(() => { if (cursorKey) CURSORS.set(cursorKey, cursor); }, [cursorKey, cursor]);
  React.useEffect(() => {
    // The mount cursor is where the learner already is; only moves are reported.
    if (!mounted.current) { mounted.current = true; return; }
    report.current?.({ stage: cursor.stage, beat: cursor.beat });
  }, [cursor.stage, cursor.beat]);
  React.useEffect(() => {
    if (player) telemetry.beatViewed({ segmentId, beat: index, beatId: beat.id, stage: cursor.stage });
  }, [player, index, beat.id, cursor.stage, segmentId, telemetry]);
  React.useEffect(() => {
    if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId });
  }, [cursor.stage, segmentId, telemetry]);
  React.useEffect(() => {
    if (!playing || !player || all || reduced) return;
    const timer = setTimeout(() => index < beats.length - 1 ? setCursor({ ...cursor, beat: index + 1 }) : next(), 5000);
    return () => clearTimeout(timer);
  });
  const body = [s.text, large && s.large];
  const button = (label: string, action: () => void, id?: string, disabled = false) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} testID={id} onPress={action} style={s.button}><Text style={body}>{label}</Text></Pressable>;
  return <View style={s.root} testID="echo-studio">
    <Text style={body}>{e("practiceOnly")}</Text>
    {bridge && <View><Text style={body}>{bridge.caption}</Text>{button(e("plain"), () => setPlain(true))}</View>}
    {button(t(all ? "backToPlayer" : "allSteps"), () => setAll(!all))}
    {all ? model.beats.map(b => <View key={b.id}><Text style={body}>{b.caption}</Text>{b.why && <Text style={body}>{t("why")}: {b.why}</Text>}<EchoSceneView state={b.state} large={large} /></View>) : <>
      {player && <><Text style={body} accessibilityLiveRegion="polite">{beat.caption}</Text>{beat.why && <Text style={body}>{t("why")}: {beat.why}</Text>}<EchoSceneView state={beat.state} large={large} />
        <View style={s.buttons}>{button(t("replay"), () => move(cursor.stage, 0))}{button(t("back"), () => move(cursor.stage, index - 1), undefined, index === 0)}{button(t("next"), next, "echo-next")}{!reduced && button(t(playing ? "pause" : "play"), () => setPlaying(!playing))}{cursor.stage === "model" && index < beats.length - 1 && button(t("skipToTurn"), () => skip("guided"), "echo-skip")}</View>
      </>}
      {(cursor.stage === "guided" || cursor.stage === "fresh") && <View style={s.root}><Text style={body}>{t("yourTurn")}</Text><Text style={body}>{guided.prompt}</Text><EchoSceneView state={guided.state} large={large} />
        {guided.choices.map((c, i) => <React.Fragment key={i}>{button(c.label, () => pick(i), `echo-choice-${i}`)}</React.Fragment>)}
        {choice !== null && <Text style={body} accessibilityLiveRegion="polite">{choice === guided.correct ? guided.right : guided.hints[0]}</Text>}
        {choice !== null && (["conversation_map", "story_sequence", "sound_contrast", "phrase_contour", "message_composer"].includes(model.kind)) && <View testID="echo-response"><EchoSceneView state={guided.choices[choice]!.state} large={large} /></View>}
        {choice === guided.correct && button(t("next"), () => move(cursor.stage === "fresh" ? "done" : "misconception"), "echo-guided-next")}
        {(["conversation_map", "story_sequence", "sound_contrast", "phrase_contour", "message_composer"].includes(model.kind)) && button(t("skipTogether"), () => skip(cursor.stage === "fresh" ? "done" : "misconception"))}
      </View>}
      {cursor.stage === "misconception" && <View style={s.root}><Text style={body}>{model.misconception.prompt}</Text><EchoSceneView state={model.misconception.state} large={large} />{button(t("yesItIs"), () => answerClaim(true))}{button(t("noItIsNot"), () => answerClaim(false))}
        {claim !== null && <><Text style={body} accessibilityLiveRegion="polite">{claim ? model.misconception.feedbackYes : model.misconception.feedbackNo}</Text>{button(t("showWhy"), () => move("reteach"))}</>}
      </View>}
      {cursor.stage === "done" && <><Text style={body}>{t("doneNote")}</Text>{button(t("readyToPractice"), () => { if (!acknowledged.current) { acknowledged.current = true; onDone(); } }, undefined, awaitingNext)}</>}
      {!player && button(t("watchAgain"), () => move("model"))}
    </>}
    {model.practice && <View style={s.root}>{button(e("practice"), () => setPractice(!practice))}{practice && <>
      <Text style={body}>{model.practice.prompt}</Text><View style={s.buttons}>{model.practice.modes.map(m => <React.Fragment key={m}>{button(m === "aac" ? "AAC" : e(m), () => setMode(m))}</React.Fragment>)}</View>
      {mode === "aac" && draft && <><EchoSceneView state={draft} large={large} onPick={id => setDraft({ ...draft, selected: [...draft.selected, id] })} />{button(t("back"), () => setDraft({ ...draft, selected: draft.selected.slice(0, -1) }))}{button(e("clear"), () => setDraft({ ...draft, selected: [] }))}</>}
      {mode === "typed" && <TextInput style={[s.button, ...body]} multiline accessibilityLabel={e("typed")} />}
      {mode === "spoken" && <Text style={body}>{e("noRecording")}</Text>}
      {button(e("practised"), () => setParticipated(true))}{participated && <Text style={body} accessibilityLiveRegion="polite">{e("participation")}</Text>}
    </>}</View>}
  </View>;
}

const s = StyleSheet.create({ root: { gap: 12, minWidth: 0 }, text: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 22, lineHeight: 32 }, buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, button: { minHeight: 48, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg } });

export const echoTeachingDomain = {
  kinds: ECHO_MODEL_KINDS as readonly string[],
  Studio: EchoTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
