import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useReducedMotion } from "@mobile/features/activation-v2/accessibility/a11y";
import type { HarmonySceneModel } from "@aivo/lesson-shell/client";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { useTeachingTelemetry, type TeachingCursorProps } from "../../TeachingTelemetry";
import { HarmonySceneView } from "./HarmonySceneView";

const KINDS = ["feeling_explorer", "support_menu", "strength_evidence", "goal_plan", "consent_check", "conversation_repair", "perspective_board", "negotiation_table", "decision_board", "request_composer", "share_check", "setting_guide"] as const;
const STAGES = ["model", "guided", "misconception", "reteach", "fresh", "practice", "done"] as const;
type Stage = typeof STAGES[number];
type HarmonyStudioProps = TeachingStudioNativeProps & TeachingCursorProps;
type Cursor = { stage: Stage; beat: number };
const CURSORS = new Map<string, Cursor>();

export function HarmonyTeachingStudio(props: HarmonyStudioProps) {
  if (!(KINDS as readonly string[]).includes(props.segment.model.kind)) return null;
  return <HarmonyPlayer key={props.segment.segmentId} {...props} />;
}

function HarmonyPlayer({ segment, large, awaitingNext, cursorKey, initialCursor, onCursorChange, onDone }: HarmonyStudioProps) {
  const t = useTranslations("learner.lesson.teaching.domains.harmony");
  const model = segment.model as unknown as HarmonySceneModel;
  const telemetry = useTeachingTelemetry();
  const attempts = React.useRef(0);
  const reduced = useReducedMotion(false);
  const [cursor, setCursor] = React.useState<Cursor>(() => {
    const saved = (cursorKey ? CURSORS.get(cursorKey) : undefined) ?? initialCursor;
    if (!saved || !(STAGES as readonly string[]).includes(saved.stage) || !Number.isInteger(saved.beat) || saved.beat < 0) return { stage: "model", beat: 0 };
    const stage = saved.stage as Stage;
    const count = stage === "reteach" ? model.misconception.reteach.length : model.beats.length;
    return { stage, beat: Math.min(saved.beat, count - 1) };
  });
  const report = React.useRef(onCursorChange);
  report.current = onCursorChange;
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) { first.current = false; return; }
    report.current?.(cursor);
  }, [cursor]);
  const [choice, setChoice] = React.useState<number | null>(null);
  const [claim, setClaim] = React.useState<boolean | null>(null);
  const [hints, setHints] = React.useState(0);
  const [all, setAll] = React.useState(false);
  const [mode, setMode] = React.useState<"choose" | "typed" | "symbols">(model.practice?.modes[0] ?? "typed");
  const [draft, setDraft] = React.useState("");
  const [participated, setParticipated] = React.useState(false);
  const acknowledged = React.useRef(false);
  const body = [s.text, large && s.large];
  const player = cursor.stage === "model" || cursor.stage === "reteach";
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const index = Math.min(cursor.beat, beats.length - 1);
  const beat = beats[index]!;
  const task = cursor.stage === "fresh" ? model.misconception.fresh : model.guided;
  const move = (stage: Stage, beat = 0) => { setCursor({ stage, beat }); setChoice(null); setClaim(null); setHints(0); attempts.current = 0; };
  const next = () => index < beats.length - 1 ? move(cursor.stage, index + 1) : move(cursor.stage === "reteach" ? "fresh" : "guided");
  const practice = () => move(model.practice ? "practice" : "done");
  React.useEffect(() => { if (cursorKey) CURSORS.set(cursorKey, cursor); }, [cursorKey, cursor]);
  const button = (label: string, action: () => void, id?: string, disabled = false, selected?: boolean) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }} disabled={disabled} testID={id} onPress={action} style={s.button}><Text style={body}>{label}</Text></Pressable>;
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
  const scene = (state: HarmonySceneModel["guided"]["state"], reveal: boolean) => <HarmonySceneView kind={model.kind} state={state} large={large} reveal={reveal} />;
  const worked = (b: HarmonySceneModel["beats"][number]) => <View key={b.id} style={s.root}><Text style={body} accessibilityLiveRegion="polite">{b.caption}</Text>{b.why && <Text style={body}>{t("why")}: {b.why}</Text>}{scene(b.state, true)}</View>;

  return <View style={s.root} testID="harmony-studio">
    <Text style={[...body, s.title]} accessibilityRole="header">{model.construct}</Text><Text style={body}>{t("practiceOnly")}</Text>
    {button(t(all ? "backToPlayer" : "allSteps"), () => setAll(!all), undefined, false, all)}
    <Text style={[...body, s.title]} accessibilityRole="header" accessibilityLiveRegion="polite" testID={reduced ? "harmony-reduced-motion" : "harmony-manual-motion"}>{t(all ? "workedSteps" : cursor.stage)}</Text>
    {all ? model.beats.map(worked) : <>
      {player && <>{worked(beat)}<View style={s.buttons} accessibilityLabel={t("playerControls")}>
        {button(t("replay"), () => move(cursor.stage, 0))}{button(t("back"), () => move(cursor.stage, index - 1), undefined, index === 0)}{button(t("next"), next, "harmony-next")}
      </View></>}
      {(cursor.stage === "guided" || cursor.stage === "fresh") && <View style={s.root}><Text style={body}>{task.prompt}</Text>{scene(task.state, false)}
        {task.choices.map((c, i) => <React.Fragment key={i}>{button(c.label, () => pick(i), `harmony-choice-${i}`, false, choice === i)}</React.Fragment>)}
        {button(t("hint"), () => setHints(hints + 1), undefined, hints === task.hints.length)}
        {task.hints.slice(0, hints).map((hint, i) => <Text key={i} style={body}>{hint}</Text>)}
        {choice !== null && <View style={s.root} testID="harmony-response"><Text style={body} accessibilityLiveRegion="polite">{choice === task.correct ? task.right : task.hints[0]}</Text>{scene(task.choices[choice]!.state, true)}</View>}
        {choice === task.correct && button(t("next"), () => cursor.stage === "fresh" ? practice() : move("misconception"), "harmony-guided-next")}
        {button(t("skipTurn"), skip)}
      </View>}
      {cursor.stage === "misconception" && <View style={s.root}><Text style={body}>{model.misconception.prompt}</Text>{scene(model.misconception.state, claim !== null)}
        <View style={s.buttons}>{button(t("yes"), () => answerClaim(true), undefined, false, claim === true)}{button(t("no"), () => answerClaim(false), undefined, false, claim === false)}</View>
        {claim !== null && <><Text style={body} accessibilityLiveRegion="polite">{claim ? model.misconception.feedbackYes : model.misconception.feedbackNo}</Text>{button(t("showWhy"), reteach)}</>}
      </View>}
      {cursor.stage === "practice" && model.practice && <View style={s.root}><Text style={body}>{model.practice.prompt}</Text><Text style={body}>{t("practiceOnly")}</Text>
        <View style={s.buttons} accessibilityLabel={t("practiceMode")}>{model.practice.modes.map(m => <React.Fragment key={m}>{button(t(m), () => setMode(m), undefined, false, mode === m)}</React.Fragment>)}</View>
        {mode === "typed" && <TextInput multiline accessibilityLabel={t("typed")} style={[s.button, ...body]} value={draft} onChangeText={setDraft} />}
        {mode === "choose" && <View style={s.buttons}>{["tryAnother", "askHelp", "pass"].map(key => <React.Fragment key={key}>{button(t(key), () => setDraft(t(key)), undefined, false, draft === t(key))}</React.Fragment>)}</View>}
        {mode === "symbols" && <><View style={s.buttons}>{["pauseSymbol", "helpSymbol", "questionSymbol"].map((key, i) => <React.Fragment key={key}>{button(`${["⏸", "✋", "?"][i]} ${t(key)}`, () => setDraft(d => `${d}${["⏸", "✋", "?"][i]}`), `harmony-symbol-${i}`)}</React.Fragment>)}</View><Text style={body} accessibilityLiveRegion="polite">{draft}</Text>{button(t("clear"), () => setDraft(""))}</>}
        {button(t("practised"), () => setParticipated(true))}{participated && <Text style={body} accessibilityLiveRegion="polite">{t("participation")}</Text>}
        <View style={s.buttons}>{button(t("finishPractice"), () => move("done"))}{button(t("skipPractice"), () => move("done"))}</View>
      </View>}
      {cursor.stage === "done" && <><Text style={body}>{t("doneNote")}</Text>{button(t("continue"), () => { if (!acknowledged.current) { acknowledged.current = true; onDone(); } }, undefined, awaitingNext)}</>}
      {!player && button(t("watchAgain"), () => move("model"))}
    </>}
    {model.support && <View style={s.panel}><Text style={[...body, s.title]} accessibilityRole="header">{t("support")}</Text><Text style={body}>{model.support}</Text></View>}
  </View>;
}

const s = StyleSheet.create({
  root: { gap: 12, minWidth: 0 },
  text: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink, flexShrink: 1 },
  large: { fontSize: 22, lineHeight: 32 },
  title: { fontWeight: "700" },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: { minHeight: 48, minWidth: 48, flexShrink: 1, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg },
  panel: { gap: 8, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
});

export const harmonyTeachingDomain = { kinds: KINDS as readonly string[], Studio: HarmonyTeachingStudio } satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
