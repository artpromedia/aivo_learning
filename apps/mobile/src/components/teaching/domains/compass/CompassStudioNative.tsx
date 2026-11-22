import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../../../ApprovedType";
import { TEACHING_VARIANT_IDS } from "@aivo/lesson-shell/client";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { speak } from "@mobile/speak";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { useTeachingTelemetry, type TeachingCursorProps } from "../../TeachingTelemetry";
import { CompassStateView, type CompassDisplayModel } from "./CompassStateView";

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "apply" | "done";
interface Cursor { stage: Stage; beat: number; variant: string }
const STAGES: readonly Stage[] = ["model", "guided", "misconception", "reteach", "fresh", "apply", "done"];
const CURSORS = new Map<string, Cursor>();
function restore(value: TeachingCursorProps["initialCursor"] | Cursor, model: CompassDisplayModel, fallback: string): Cursor | null {
  if (!value || !STAGES.includes(value.stage as Stage) || !Number.isInteger(value.beat) || value.beat < 0) return null;
  const max = value.stage === "model" ? model.beats.length : value.stage === "reteach" ? model.misconception.reteach.length : 1;
  if (value.beat >= max) return null;
  return { stage: value.stage as Stage, beat: value.beat, variant: model.themes?.some(theme => theme.variant === value.variant) ? value.variant! : fallback };
}
export function CompassStudioNative(props: TeachingStudioNativeProps) { return <CompassSession key={props.segment.segmentId} {...props} />; }
function CompassSession({ segment, tutorName, interestSlug, allowPictureChange = true, large, reducedMotion, awaitingNext, cursorKey, initialCursor, onCursorChange, onDone }: TeachingStudioNativeProps) {
  const t = useTranslations("learner.lesson.teaching"), s = useTranslations("learner.lesson.teaching.domains.compass"), telemetry = useTeachingTelemetry();
  const model = segment.model as unknown as CompassDisplayModel;
  const themes = model.themes ?? [{ variant: "plain", label: s("plain"), nouns: {} }];
  const key = cursorKey ? `${cursorKey}\u0000${segment.segmentId}` : null;
  const [cursor, setCursor] = React.useState<Cursor>(() => {
    const variant = themes.find(theme => theme.variant === interestSlug)?.variant ?? "plain";
    return (key && restore(CURSORS.get(key), model, variant)) || restore(initialCursor, model, variant) || { stage: "model", beat: 0, variant };
  });
  const report = React.useRef(onCursorChange); report.current = onCursorChange;
  const commit = (next: Cursor) => {
    setCursor(next); if (key) CURSORS.set(key, next);
    const variant = TEACHING_VARIANT_IDS.find(value => value === next.variant);
    report.current?.({ stage: next.stage, beat: next.beat, ...(variant ? { variant } : {}) });
  };
  const [showAll, setShowAll] = React.useState(false), [pick, setPick] = React.useState<number | null>(null), [fails, setFails] = React.useState(0);
  const [claim, setClaim] = React.useState<boolean | null>(null), [applyPick, setApplyPick] = React.useState<number | null>(null), [reflection, setReflection] = React.useState("");
  const [osReduced, setReduced] = React.useState(true);
  const reduced = Boolean(reducedMotion) || osReduced;
  const attempts = React.useRef(0), done = React.useRef(false), previousStage = React.useRef<Stage | null>(null);
  React.useEffect(() => {
    let active = true, changed = false;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active && !changed) setReduced(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", value => { changed = true; if (active) setReduced(value); });
    return () => { active = false; subscription.remove(); };
  }, []);
  const theme = themes.find(item => item.variant === cursor.variant);
  const text = (value: string) => Object.entries(theme?.nouns ?? {}).reduce((out, [from, to]) => from ? out.split(from).join(to) : out, value);
  const extra = segment as unknown as { adultTransition?: boolean; spec?: { adultTransition?: boolean } };
  const adult = extra.adultTransition || extra.spec?.adultTransition || model.adultTransition || model.spec?.adultTransition;
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach";
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats, beat = beats[cursor.beat]!;
  const move = (stage: Stage, index = 0) => { commit({ ...cursor, stage, beat: index }); setPick(null); setClaim(null); setFails(0); attempts.current = 0; };
  React.useEffect(() => {
    const viewed = (stage: "model" | "reteach", index: number) => {
      const item = (stage === "model" ? model.beats : model.misconception.reteach)[index]!;
      telemetry.beatViewed({ segmentId: segment.segmentId, beat: index + (stage === "reteach" ? model.beats.length : 0), beatId: item.id, stage });
    };
    if (showAll) { model.beats.forEach((_, i) => viewed("model", i)); model.misconception.reteach.forEach((_, i) => viewed("reteach", i)); }
    else if (cursor.stage === "model" || cursor.stage === "reteach") viewed(cursor.stage, cursor.beat);
  }, [cursor.stage, cursor.beat, model, segment.segmentId, showAll, telemetry]);
  React.useEffect(() => {
    if (cursor.stage === "reteach" && previousStage.current !== "reteach") telemetry.reteachViewed({ segmentId: segment.segmentId });
    previousStage.current = cursor.stage;
  }, [cursor.stage, segment.segmentId, telemetry]);
  const body = [styles.body, large && styles.large];
  const button = (label: string, action: () => void, testID?: string, disabled = false) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} style={[styles.button, disabled && styles.disabled]} disabled={disabled} onPress={action} testID={testID}><Text style={body}>{label}</Text></Pressable>;
  const choices = (labels: string[], selected: number | null, choose: (index: number) => void, label: string, prefix: string, locked = false) => <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.stack}>{labels.map((value, i) => <Pressable key={i} accessibilityRole="radio" accessibilityLabel={value} accessibilityState={{ checked: selected === i, selected: selected === i, disabled: locked }} disabled={locked} style={[styles.button, selected === i && styles.selected]} onPress={() => { if (!locked) choose(i); }} testID={`${prefix}-${i}`}><Text style={body}>{value}</Text></Pressable>)}</View>;
  const workspace = (state: typeof model.guided.state, task = false) => <CompassStateView state={state} focus={model.focus} task={task} large={large} text={text} />;
  return <View style={styles.wrap} testID="compass-studio">
    <View testID={reduced ? "compass-motion-reduced" : "compass-motion-manual"} style={styles.stack}>
      <Text style={body}>{t("tutorShowing", { tutor: tutorName })}</Text><Text style={[body, styles.title]} accessibilityRole="header">{text(model.construct)}</Text>
      {adult && <Text style={[body, styles.bold]} testID="compass-adult">{s("adultTransition")}</Text>}<Text style={[body, styles.bold]} testID="compass-stage">{s(cursor.stage)}</Text>
      <Text style={body}>{s(cursor.stage === "apply" ? "participationNote" : "supportNote")}</Text>
      {allowPictureChange && <View style={styles.stack}><Text style={[body, styles.bold]}>{s("theme")}</Text>{choices(themes.map(item => item.variant === "plain" ? s("plain") : item.label), themes.findIndex(item => item.variant === cursor.variant), index => commit({ ...cursor, variant: themes[index]!.variant }), s("theme"), "compass-theme")}</View>}
      {showAll ? <View style={styles.stack} testID="teaching-static"><Text style={[body, styles.bold]}>{t("allSteps")}</Text>{[...model.beats, ...model.misconception.reteach].map(item => <View key={item.id} style={styles.stack}>{workspace(item.state)}<Text style={body}>{text(item.caption)}</Text>{item.why && <Text style={body}>{t("why", { text: text(item.why) })}</Text>}</View>)}{button(t("backToPlayer"), () => setShowAll(false), "compass-back-player")}</View> : inPlayer ? <View style={styles.stack}>
        {workspace(beat.state)}<Text style={body} accessibilityLiveRegion="polite" testID="teaching-caption">{text(beat.caption)}</Text>{beat.why && <Text style={body}>{t("why", { text: text(beat.why) })}</Text>}<Text style={body}>{t("stepOf", { current: cursor.beat + 1, total: beats.length })}</Text>
        <View style={styles.row}>{button(t("back"), () => move(cursor.stage, cursor.beat - 1), "compass-back", cursor.beat === 0)}{button(t("replay"), () => move(cursor.stage), "compass-replay")}{button(t("hearStep"), () => speak(text(beat.caption)), "compass-hear")}{button(t("allSteps"), () => setShowAll(true), "compass-all")}
          {cursor.beat < beats.length - 1 ? button(t("next"), () => move(cursor.stage, cursor.beat + 1), "teaching-next") : button(t(cursor.stage === "model" ? "yourTurn" : "tryNewOne"), () => move(cursor.stage === "model" ? "guided" : "fresh"), "teaching-your-turn")}
          {cursor.stage === "model" && button(t("skipToTurn"), () => { telemetry.skipped({ segmentId: segment.segmentId, stage: "model" }); move("guided"); }, "teaching-skip")}
        </View>
      </View> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
        const task = cursor.stage === "guided" ? model.guided : model.misconception.fresh, right = pick === task.correct;
        return <View style={styles.stack}><Text style={[body, styles.bold]}>{text(task.prompt)}</Text>{workspace(task.state, true)}
          {choices(task.choices.map(choice => text(choice.label)), pick, index => {
            const correct = index === task.correct, hintIndex = Math.min(fails + (correct ? 0 : 1), task.hints.length);
            attempts.current++; telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: attempts.current, correct, hintIndex });
            setPick(index); if (!correct) setFails(value => value + 1);
          }, s("choices"), "teaching-choice", right)}
          {pick !== null && <View style={styles.feedback} testID="compass-feedback"><Text style={body} accessibilityLiveRegion="polite">{text(right ? task.right : task.choices[pick]!.feedback ?? "")}</Text>{!right && task.hints.length > 0 && <Text style={body}>{text(task.hints[Math.min(fails - 1, task.hints.length - 1)]!)}</Text>}</View>}
          {button(t("next"), () => move(cursor.stage === "guided" ? "misconception" : "apply"), "teaching-guided-next", !right)}
        </View>;
      })() : cursor.stage === "misconception" ? <View style={styles.stack}>
        <Text style={[body, styles.bold]}>{text(model.misconception.prompt)}</Text>{workspace(model.misconception.state, true)}
        {choices([t("yesItIs"), t("noItIsNot")], claim === null ? null : claim ? 0 : 1, index => { const yes = index === 0; telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: model.misconception.id, correct: yes === model.misconception.claimHolds }); setClaim(yes); }, s("claimChoices"), "teaching-claim")}
        {claim !== null && <Text style={body} accessibilityLiveRegion="polite">{text(claim ? model.misconception.feedbackYes : model.misconception.feedbackNo)}</Text>}
        {button(t("showWhy"), () => move("reteach"), "teaching-reteach", claim === null)}
      </View> : cursor.stage === "apply" ? <View style={styles.stack}><Text style={body}>{text(model.apply.prompt)}</Text>
        {choices(model.apply.options.map(option => text(option.label)), applyPick, setApplyPick, s("applyChoices"), "compass-apply")}
        {applyPick !== null && workspace(model.apply.options[applyPick]!.state, true)}
        {model.apply.reflectionStems.map(stem => <Text key={stem} style={body}>{text(stem)}</Text>)}
        <Text style={[body, styles.bold]}>{s("reflection")}</Text><TextInput accessibilityLabel={s("reflection")} multiline maxLength={1200} value={reflection} onChangeText={setReflection} style={[styles.input, ...body]} />
        {button(t("next"), () => move("done"), "compass-apply-next")}
      </View> : <View style={styles.stack}><Text style={body}>{s("doneNote")}</Text>{button(t("readyToPractice"), () => { if (!done.current && !awaitingNext) { done.current = true; onDone(); } }, "teaching-done", awaitingNext)}{button(t("watchAgain"), () => { done.current = false; move("model"); }, "compass-watch")}</View>}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  wrap: { minWidth: 0, alignSelf: "stretch", padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg },
  stack: { minWidth: 0, gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  body: { flexShrink: 1, color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24 },
  title: { fontSize: 20, lineHeight: 30, fontWeight: "700" },
  large: { fontSize: 20, lineHeight: 30 },
  bold: { fontWeight: "700" },
  button: { minHeight: 48, minWidth: 48, maxWidth: "100%", flexShrink: 1, justifyContent: "center", borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 },
  selected: { borderColor: C.badge },
  disabled: { opacity: 0.5 },
  feedback: { borderWidth: 2, borderColor: C.badge, borderRadius: RADIUS.md, padding: 12, gap: 8 },
  input: { minHeight: 112, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, padding: 12, textAlignVertical: "top" },
});
