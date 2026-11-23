import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { speak } from "@mobile/speak";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { SparkStateView, type DisplayModel } from "./SparkStateView";
import { FormulaTextNative } from "./FormulaTextNative";
import { useTeachingTelemetry, type TeachingCursorProps } from "../../TeachingTelemetry";

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "done";
interface Cursor { stage: Stage; beat: number }
const CURSORS = new Map<string, Cursor>();
const STAGES: readonly Stage[] = ["model", "guided", "misconception", "reteach", "fresh", "done"];
function restoreCursor(saved: TeachingCursorProps["initialCursor"], model: DisplayModel): Cursor | null {
  if (!saved || !(STAGES as readonly string[]).includes(saved.stage) || !Number.isInteger(saved.beat)) return null;
  const stage = saved.stage as Stage, beats = stage === "reteach" ? model.misconception.reteach : model.beats;
  return { stage, beat: stage === "model" || stage === "reteach" ? Math.max(0, Math.min(saved.beat, beats.length - 1)) : 0 };
}
export function SparkStudioNative({ segment, tutorName, interestSlug, large, awaitingNext, cursorKey, initialCursor, onCursorChange, onDone }: TeachingStudioNativeProps) {
  const t = useTranslations("learner.lesson.teaching"), s = useTranslations("learner.lesson.teaching.domains.spark");
  const model = segment.model as unknown as DisplayModel, telemetry = useTeachingTelemetry(), segmentId = segment.segmentId;
  const [cursor, setCursor] = React.useState<Cursor>(() => (cursorKey ? CURSORS.get(cursorKey) : undefined) ?? restoreCursor(initialCursor, model) ?? { stage: "model", beat: 0 });
  const [plain, setPlain] = React.useState(false), [showAll, setShowAll] = React.useState(false);
  const [pick, setPick] = React.useState<number | null>(null), [fails, setFails] = React.useState(0), [claim, setClaim] = React.useState<boolean | null>(null), [picks, setPicks] = React.useState(0);
  const done = React.useRef(false);
  const theme = plain ? undefined : model.themes?.find(v => v.variant === interestSlug);
  const realize = (text: string) => Object.entries(theme?.nouns ?? {}).reduce((out, [from, to]) => out.split(from).join(to), text);
  const format = (text: string, state: DisplayModel["guided"]["state"]) => <FormulaTextNative text={realize(text)} formulas={"display" in state.derived ? state.derived.display.formulas : undefined} />;
  const display = <T,>(state: T): T => JSON.parse(realize(JSON.stringify(state))) as T;
  const move = (stage: Stage, beat = 0) => { const next = { stage, beat }; setCursor(next); if (cursorKey) CURSORS.set(cursorKey, next); setPick(null); setClaim(null); setFails(0); setPicks(0); };
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach", beat = beats[cursor.beat]!;
  const report = React.useRef(onCursorChange), first = React.useRef(true);
  report.current = onCursorChange;
  React.useEffect(() => { if (first.current) { first.current = false; return; } report.current?.({ stage: cursor.stage, beat: cursor.beat }); }, [cursor.stage, cursor.beat]);
  React.useEffect(() => { if (inPlayer && !showAll && beat) telemetry.beatViewed({ segmentId, beat: cursor.beat, beatId: beat.id, stage: cursor.stage }); }, [inPlayer, showAll, beat, cursor.beat, cursor.stage, segmentId, telemetry]);
  React.useEffect(() => { if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId }); }, [cursor.stage, segmentId, telemetry]);
  const choose = (task: DisplayModel["guided"], i: number) => {
    const correct = i === task.correct;
    telemetry.guidedAttempt({ segmentId, taskId: task.id, pickedCount: picks + 1, correct, hintIndex: correct ? fails : Math.min(fails + 1, task.hints.length) });
    setPicks(n => n + 1); setPick(i); if (!correct) setFails(n => n + 1);
  };
  const answerClaim = (yes: boolean) => { telemetry.misconceptionAnswered({ segmentId, claimId: model.misconception.id, correct: yes === model.misconception.claimHolds }); setClaim(yes); };
  const body = [styles.body, large && styles.large];
  const button = (label: string, fn: () => void, testID?: string, disabled = false, state?: DisplayModel["guided"]["state"]) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} onPress={fn} testID={testID} disabled={disabled} style={[styles.button, disabled && styles.disabled]}><Text style={body}>{state ? format(label, state) : label}</Text></Pressable>;
  return <View style={styles.wrap} testID={showAll ? "teaching-static" : `teaching-studio-${cursor.stage}${inPlayer ? `-${beat.id}` : cursor.stage === "guided" || cursor.stage === "fresh" ? `-${cursor.stage}` : ""}`}>
    <Text style={body} accessibilityRole="header">{t("tutorShowing", { tutor: tutorName })} · {format(model.construct, model.beats[0]!.state)}</Text>
    {model.themes && model.themes.length > 1 && button(s(plain ? "themedVersion" : "plainVersion"), () => setPlain(v => !v), "teaching-use-plain")}
    {showAll ? <>{[...model.beats, ...model.misconception.reteach].map(b => <View key={b.id} style={styles.wrap}><SparkStateView state={display(b.state)} large={large} /><Text style={body}>{format(b.caption, b.state)}</Text>{b.why && <Text style={body}>{format(t("why", { text: b.why }), b.state)}</Text>}</View>)}{button(t("backToPlayer"), () => setShowAll(false))}</> : inPlayer ? <>
      <SparkStateView state={display(beat.state)} large={large} /><Text style={body} accessibilityLiveRegion="polite" testID="teaching-caption">{format(beat.caption, beat.state)}</Text>{beat.why && <Text style={body}>{format(t("why", { text: beat.why }), beat.state)}</Text>}
      <Text style={body}>{t("stepOf", { current: cursor.beat + 1, total: beats.length })}</Text>
      <View style={styles.row}>
        {button(t("back"), () => move(cursor.stage, cursor.beat - 1), undefined, cursor.beat === 0)}
        {button(t("replay"), () => move(cursor.stage), undefined, cursor.beat === 0)}
        {button(t("hearStep"), () => speak(realize(beat.caption)))}
        {button(t("allSteps"), () => setShowAll(true))}
        {cursor.beat < beats.length - 1 ? button(t("next"), () => move(cursor.stage, cursor.beat + 1), "teaching-next") : button(t(cursor.stage === "model" ? "yourTurn" : "tryNewOne"), () => move(cursor.stage === "model" ? "guided" : "fresh"), "teaching-your-turn")}
        {cursor.stage === "model" && button(t("skipToTurn"), () => { telemetry.skipped({ segmentId, stage: "model" }); move("guided"); }, "teaching-skip")}
      </View>
    </> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
      const task = cursor.stage === "guided" ? model.guided : model.misconception.fresh;
      const right = pick === task.correct;
      return <><Text style={body}>{format(task.prompt, task.state)}</Text><SparkStateView state={display(task.state)} task large={large} />
        {task.choices.map((c, i) => <React.Fragment key={i}>{button(realize(c.label), () => choose(task, i), `teaching-choice-${i}`, right, task.state)}</React.Fragment>)}
        {pick !== null && <Text style={body} accessibilityLiveRegion="polite" testID={right ? "teaching-guided-right" : "teaching-hint"}>{format(right ? task.right : task.choices[pick]!.feedback ?? "", task.state)} {right ? t("practiceNote") : format(task.hints[Math.min(fails - 1, task.hints.length - 1)]!, task.state)}</Text>}
        {button(t("next"), () => move(cursor.stage === "guided" ? "misconception" : "done"), "teaching-guided-next", !right)}
      </>;
    })() : cursor.stage === "misconception" ? <>
      <Text style={body}>{format(model.misconception.prompt, model.misconception.state)}</Text><SparkStateView state={display(model.misconception.state)} task large={large} />
      <View style={styles.row}>{button(t("yesItIs"), () => answerClaim(true), "teaching-claim-yes")}{button(t("noItIsNot"), () => answerClaim(false), "teaching-claim-no")}</View>
      {claim !== null && <Text style={body} accessibilityLiveRegion="polite">{format(claim ? model.misconception.feedbackYes : model.misconception.feedbackNo, model.misconception.state)}</Text>}
      {button(t("showWhy"), () => move("reteach"), "teaching-reteach", claim === null)}
    </> : <><Text style={body}>{t("doneNote")}</Text>{button(t("readyToPractice"), () => { if (!done.current && !awaitingNext) { done.current = true; onDone(); } }, "teaching-done", awaitingNext)}{button(t("watchAgain"), () => { done.current = false; move("model"); })}</>}
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 12 }, row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  body: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 20, lineHeight: 30 },
  button: { minHeight: 48, padding: 12, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, justifyContent: "center", backgroundColor: C.bg },
  disabled: { opacity: 0.5 },
});
