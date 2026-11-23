import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";
import { speak } from "@mobile/speak";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import type { TeachingCursorProps } from "../../TeachingTelemetry";
import { CadenceStateView } from "./CadenceStateView";
import { useCadence, type Cursor } from "./useCadence";
import type { Model, State } from "./view-types";
const CURSORS = new Map<string, Cursor>();
export function CadenceStudioNative(props: TeachingStudioNativeProps & TeachingCursorProps) { return <Studio key={props.segment.segmentId} {...props} />; }
function Studio({ segment, tutorName, large, reducedMotion, awaitingNext, cursorKey, initialCursor, onCursorChange, onDone }: TeachingStudioNativeProps) {
  const t = useTranslations("learner.lesson.teaching.domains.cadence"), model = segment.model as unknown as Model;
  const [osReduced, setReduced] = React.useState(true), [plain, setPlain] = React.useState(initialCursor?.variant === "plain");
  const reduced = Boolean(reducedMotion) || osReduced;
  React.useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (alive) setReduced(value); });
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => { alive = false; listener.remove(); };
  }, []);
  const c = useCadence(model, segment.segmentId, initialCursor ?? (cursorKey ? CURSORS.get(cursorKey) : null), cursor => { if (cursorKey) CURSORS.set(cursorKey, cursor); onCursorChange?.({ ...cursor, ...(plain ? { variant: "plain" as const } : {}) }); }, reduced);
  const done = React.useRef(false), body = [styles.body, large && styles.large];
  const button = (key: string, fn: () => void, testID?: string, disabled = false, raw = false) => {
    const label = raw ? key : t(key);
    return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={fn} testID={testID} style={[styles.button, disabled && styles.disabled]}><Text style={body}>{label}</Text></Pressable>;
  };
  const view = (state: State, task = false) => <CadenceStateView kind={model.kind} state={state} task={task} focus={model.focus} />;
  return <View style={styles.wrap} testID={"cadence-studio-" + c.cursor.stage}>
    <Text style={body} accessibilityRole="header">{t("showing", { tutor: tutorName })} · {model.construct}</Text>
    {button(plain ? "themed" : "plain", () => setPlain(v => !v), "cadence-plain")}
    {c.player ? <>
      <Text style={body}>{t("exposureNote")}</Text>
      {c.showAll ? c.beats.map(b => <View key={b.id}>{view(b.state)}<Text style={body}>{b.caption}</Text>{b.why && <Text style={body}>{b.why}</Text>}</View>) : <>{view(c.beat.state)}<Text style={body} accessibilityLiveRegion="polite" testID="cadence-caption">{c.beat.caption}</Text>{c.beat.why && <Text style={body}>{c.beat.why}</Text>}<Text style={body}>{t("step", { current: c.cursor.beat + 1, total: c.beats.length })}</Text></>}
      <View style={styles.row}>
        {button("back", () => c.move(c.cursor.stage, c.cursor.beat - 1), "cadence-back", c.cursor.beat === 0 || c.showAll)}
        {button("replay", () => c.move(c.cursor.stage), "cadence-replay")}
        {button(c.playing ? "pause" : "play", () => c.setPlaying(v => !v), "cadence-play", reduced || c.showAll || c.cursor.beat === c.beats.length - 1)}
        {button(c.showAll ? "player" : "all", () => { c.setPlaying(false); c.setShowAll(v => !v); }, "cadence-all")}
        {button("readCaption", () => speak(c.beat.caption), "cadence-speak")}
        {c.cursor.beat < c.beats.length - 1 ? button("next", () => c.move(c.cursor.stage, c.cursor.beat + 1), "cadence-next") : button("turn", () => c.move(c.cursor.stage === "model" ? "guided" : "fresh"), "cadence-turn")}
        {c.cursor.stage === "model" && button("skip", c.skip, "cadence-skip")}
      </View>
    </> : c.cursor.stage === "guided" || c.cursor.stage === "fresh" ? <>
      <Text style={body}>{t("practiceNote")}</Text><Text style={body}>{c.task.prompt}</Text>{view(c.task.state, c.pick !== c.task.correct)}
      {c.task.choices.map((o, i) => <React.Fragment key={i}>{button(o.label, () => c.choose(i), "cadence-choice-" + i, c.pick === c.task.correct, true)}</React.Fragment>)}
      {c.pick !== null && <Text style={body} accessibilityLiveRegion="polite" testID="cadence-feedback">{c.pick === c.task.correct ? c.task.right : c.task.choices[c.pick]!.feedback} {c.pick !== c.task.correct && (c.task.hints[c.hints - 1] ?? "")}</Text>}
      {button("next", () => c.move(c.cursor.stage === "guided" ? "misconception" : "create"), "cadence-task-next", c.pick !== c.task.correct)}
    </> : c.cursor.stage === "misconception" ? <>
      <Text style={body}>{model.misconception.prompt}</Text>{view(model.misconception.state, true)}
      <View style={styles.row}>{button("yes", () => c.answerClaim(true), "cadence-yes", c.claim !== null)}{button("no", () => c.answerClaim(false), "cadence-no", c.claim !== null)}</View>
      {c.claim !== null && <Text accessibilityLiveRegion="polite" style={body}>{c.claim ? model.misconception.feedbackYes : model.misconception.feedbackNo}</Text>}
      {button("why", () => c.move("reteach"), "cadence-reteach", c.claim === null)}
    </> : c.cursor.stage === "create" ? <>
      <Text style={body}>{t("participationNote")}</Text><Text style={body}>{model.create.prompt}</Text>
      {model.create.options.map(o => <View key={o.id}>{view(o.state, true)}{button(o.label, () => { c.setArtifact(o.id); c.setSaved(false); }, "cadence-create-" + o.id, false, true)}{c.artifact === o.id && <Text style={body}>{t("selected")}</Text>}</View>)}
      <Text style={body}>{t("reflection")}</Text><TextInput accessibilityLabel={t("reflection")} style={[styles.input, ...body]} multiline maxLength={1200} value={c.reflection} onChangeText={value => { c.setReflection(value); c.setSaved(false); }} />
      {model.create.reflectionStems.map(stem => <Text key={stem} style={body}>{stem}</Text>)}
      {button("save", () => c.setSaved(true), "cadence-save", !c.artifact)}{c.saved && <Text accessibilityLiveRegion="polite" style={body}>{t("saved")}</Text>}
      {button("next", () => c.move("done"), "cadence-create-next", !c.saved)}
    </> : <>
      <Text style={body}>{t("done")}</Text>{button("ready", () => { if (!done.current && !awaitingNext) { done.current = true; onDone(); } }, "cadence-done", awaitingNext)}
      {button("again", () => { done.current = false; c.move("model"); }, "cadence-again")}
    </>}
  </View>;
}
const styles = StyleSheet.create({ wrap: { gap: 16, width: "100%", minWidth: 0 }, row: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, body: { color: C.ink, fontSize: 18, lineHeight: 27, flexShrink: 1 }, large: { fontSize: 22, lineHeight: 32 }, button: { borderWidth: 2, borderColor: C.slateInk2, borderRadius: 10, minHeight: 48, padding: 12, justifyContent: "center" }, disabled: { opacity: 0.5 }, input: { borderWidth: 2, padding: 12, minHeight: 96 } });
