import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { TEACHING_EVIDENCE_KINDS } from "@aivo/lesson-shell/client";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { speak } from "@mobile/speak";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { useTeachingTelemetry, type TeachingCursorProps } from "../../TeachingTelemetry";
import { VigorSceneNative } from "./VigorSceneNative";
import type { Beat, VigorModel } from "./vigor-types";

const stages = ["model", "guided", "misconception", "reteach", "fresh", "apply", "done"] as const;
type Stage = typeof stages[number];
interface Cursor { stage: Stage; beat: number }
const CURSORS = new Map<string, { segmentId: string; cursor: Cursor }>();
function restore(saved: TeachingCursorProps["initialCursor"], model: VigorModel): Cursor {
  if (!saved || !(stages as readonly string[]).includes(saved.stage)) return { stage: "model", beat: 0 };
  const stage = saved.stage as Stage, beats = stage === "reteach" ? model.misconception.reteach : model.beats;
  return { stage, beat: stage === "model" || stage === "reteach" ? Math.max(0, Math.min(Number.isFinite(saved.beat) ? Math.floor(saved.beat) : 0, beats.length - 1)) : 0 };
}
export function VigorStudioNative(props: TeachingStudioNativeProps) { return <VigorSession key={props.segment.segmentId} {...props} />; }
function VigorSession({ segment, tutorName, interestSlug, large, reducedMotion, awaitingNext, cursorKey, initialCursor, onCursorChange, onDone }: TeachingStudioNativeProps) {
  const t = useTranslations("learner.lesson.teaching.domains.vigor"), model = segment.model as unknown as VigorModel, telemetry = useTeachingTelemetry();
  const [cursor, setCursor] = React.useState<Cursor>(() => {
    const local = cursorKey ? CURSORS.get(cursorKey) : undefined;
    return restore(local?.segmentId === segment.segmentId ? local.cursor : initialCursor, model);
  });
  const [showAll, setShowAll] = React.useState(false), [reduce, setReduce] = React.useState(false), [osReduced, setOsReduced] = React.useState(true);
  const [plain, setPlain] = React.useState(!model.themes?.some(v => v.variant !== "plain" && v.variant === interestSlug));
  const [pick, setPick] = React.useState<number | null>(null), [hintIndex, setHintIndex] = React.useState(0), [claim, setClaim] = React.useState<boolean | null>(null), [applyPick, setApplyPick] = React.useState<string | null>(null);
  const viewed = React.useRef(new Set<string>()), reteachOpen = React.useRef(false), finished = React.useRef(false);
  React.useEffect(() => {
    let alive = true, changed = false;
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", value => { changed = true; if (alive) setOsReduced(value); });
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (alive && !changed) setOsReduced(value); }).catch(() => undefined);
    return () => { alive = false; subscription.remove(); };
  }, []);
  const themed = model.themes?.find(v => v.variant !== "plain" && v.variant === interestSlug) ?? model.themes?.find(v => v.variant !== "plain");
  const theme = !plain ? themed : undefined;
  const say = (text: string) => Object.entries(theme?.nouns ?? {}).reduce((out, [from, to]) => out.split(from).join(to), text);
  const display = <T,>(value: T): T => {
    if (typeof value === "string") return say(value) as T;
    if (Array.isArray(value)) return value.map(display) as T;
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, display(v)])) as T;
    return value;
  };
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats, inPlayer = cursor.stage === "model" || cursor.stage === "reteach";
  const visible = showAll ? [...model.beats, ...model.misconception.reteach] : inPlayer ? [beats[cursor.beat]!] : [];
  const visibleKey = visible.map(b => b.id).join("|");
  React.useEffect(() => {
    for (const b of visible) {
      if (viewed.current.has(b.id)) continue;
      viewed.current.add(b.id);
      const beat = [...model.beats, ...model.misconception.reteach].findIndex(v => v.id === b.id);
      telemetry.beatViewed({ segmentId: segment.segmentId, beat, beatId: b.id, stage: beat >= model.beats.length ? "reteach" : "model" });
    }
    const revealing = showAll || cursor.stage === "reteach";
    if (revealing && !reteachOpen.current) telemetry.reteachViewed({ segmentId: segment.segmentId, taskId: model.guided.id });
    reteachOpen.current = revealing;
  }, [visibleKey, showAll, cursor.stage, telemetry, model, segment.segmentId]);
  const move = (stage: Stage, beat = 0) => {
    const next = { stage, beat };
    if (cursor.stage !== stage || cursor.beat !== beat) {
      setCursor(next);
      if (cursorKey) CURSORS.set(cursorKey, { segmentId: segment.segmentId, cursor: next });
      onCursorChange?.(next);
    }
    setPick(null); setClaim(null); setHintIndex(0); setShowAll(false);
  };
  const body = [styles.body, large && styles.large];
  const copy = (value: string, id?: string) => <Text style={body} testID={id} accessibilityLiveRegion={id === "vigor-feedback" ? "polite" : undefined}>{value}</Text>;
  const button = (label: string, action: () => void, id: string, disabled = false, selected = false) => <Pressable key={id} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }} disabled={disabled} testID={`vigor-${id}`} onPress={() => { if (!disabled) action(); }} style={[styles.button, disabled && styles.disabled]}><Text style={body}>{label}</Text></Pressable>;
  const control = (key: string, action: () => void, id = key, disabled = false, selected = false) => button(t(key), action, id, disabled, selected);
  const scene = (b: Beat) => <View key={b.id} style={styles.wrap}><VigorSceneNative kind={model.kind} state={display(b.state)} large={large} />{copy(say(b.caption), "vigor-caption")}{b.why && copy(t("why", { text: say(b.why) }))}</View>;
  return <View style={styles.wrap} testID="vigor-studio">
    <Text style={body} accessibilityRole="header">{tutorName} · {say(model.construct)}</Text><Text style={body} accessibilityRole="header" testID="vigor-stage">{t(`stages.${cursor.stage}`)}</Text>
    {copy(t("practice"))}{copy(t("help"), `vigor-evidence-${TEACHING_EVIDENCE_KINDS[2]}`)}{copy(t("independent"))}
    <View style={styles.row}>{control("reduceMotion", () => setReduce(v => !v), "motion", false, reduce || osReduced || Boolean(reducedMotion))}{themed && control(plain ? "themed" : "plain", () => setPlain(v => !v), "theme")}</View>
    <View style={styles.safety} testID="vigor-safety"><Text style={body} accessibilityRole="header">{t("alternatives")}</Text>{model.access.alternatives.map((v, i) => <Text key={i} style={body}>{say(v)}</Text>)}<Text style={body} accessibilityRole="header">{t("safety")}</Text>{model.safety.map((v, i) => <Text key={i} style={body}>{say(v)}</Text>)}{copy(say(model.access.stopNote))}</View>
    {showAll ? <><View style={styles.wrap} testID="vigor-static">{[...model.beats, ...model.misconception.reteach].map(scene)}</View>{control("player", () => setShowAll(false))}</> : inPlayer ? <>
      {scene(beats[cursor.beat]!)}{copy(t("step", { n: cursor.beat + 1, total: beats.length }))}
      <View style={styles.row}>{control("back", () => move(cursor.stage, cursor.beat - 1), "back", cursor.beat === 0)}{control("replay", () => move(cursor.stage), "replay", cursor.beat === 0)}{control("hear", () => speak(say(beats[cursor.beat]!.caption)))}{control("allSteps", () => setShowAll(true))}{control("next", () => cursor.beat + 1 < beats.length ? move(cursor.stage, cursor.beat + 1) : move(cursor.stage === "model" ? "guided" : "fresh"))}{cursor.stage === "model" && control("skip", () => { telemetry.skipped({ segmentId: segment.segmentId, stage: cursor.stage }); move("guided"); })}</View>
    </> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
      const task = cursor.stage === "guided" ? model.guided : model.misconception.fresh, right = pick === task.correct;
      return <>{copy(say(task.prompt))}<VigorSceneNative kind={model.kind} state={display(task.state)} task large={large} />{task.choices.map((c, i) => button(say(c.label), () => {
        const nextHint = i === task.correct ? hintIndex : Math.min(task.hints.length, hintIndex + 1);
        telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: 1, correct: i === task.correct, hintIndex: nextHint });
        setPick(i); setHintIndex(nextHint);
      }, `choice-${i}`, right, pick === i))}
        {pick !== null && copy(`${say(right ? task.right : task.choices[pick]!.feedback ?? "")} ${!right ? say(task.hints[Math.max(0, hintIndex - 1)] ?? "") : ""}`, "vigor-feedback")}
        {control("next", () => move(cursor.stage === "guided" ? "misconception" : "apply"), "task-next", !right)}
      </>;
    })() : cursor.stage === "misconception" ? <>
      {copy(say(model.misconception.prompt))}<VigorSceneNative kind={model.kind} state={display(model.misconception.state)} task large={large} /><View style={styles.row}>{([true, false] as const).map(value => control(value ? "yes" : "no", () => {
        if (claim !== null) return;
        telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: model.misconception.id, correct: value === model.misconception.claimHolds }); setClaim(value);
      }, value ? "yes" : "no", claim !== null, claim === value))}</View>
      {claim !== null && copy(say(claim ? model.misconception.feedbackYes : model.misconception.feedbackNo), "vigor-feedback")}{control("showWhy", () => move("reteach"), "reteach", claim === null)}
    </> : cursor.stage === "apply" ? <>
      {copy(say(model.apply.prompt))}{copy(t("notSaved"), `vigor-evidence-${TEACHING_EVIDENCE_KINDS[1]}`)}
      {model.apply.options.map(o => <View key={o.id} style={styles.wrap}>{button(say(o.label), () => setApplyPick(o.id), `apply-${o.id}`, false, applyPick === o.id)}{applyPick === o.id && <VigorSceneNative kind={model.kind} state={display(o.state)} large={large} />}</View>)}
      {model.apply.reflectionStems.map((v, i) => <Text key={i} style={body}>{say(v)}</Text>)}{control("next", () => move("done"), "apply-next", applyPick === null)}
    </> : <>{copy(say(model.evidence.knowledge))}{copy(say(model.evidence.performance))}{control("finish", () => { if (!finished.current && !awaitingNext) { finished.current = true; onDone(); } }, "done", awaitingNext)}{control("again", () => move("model"))}</>}
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 12, minWidth: 0 }, row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  body: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
  button: { minHeight: 48, minWidth: 44, maxWidth: "100%", padding: 12, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, justifyContent: "center", backgroundColor: C.bg },
  disabled: { opacity: 0.5 }, safety: { gap: 8, padding: 12, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md },
});
