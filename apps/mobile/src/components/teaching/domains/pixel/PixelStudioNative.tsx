import { PixelEvalStateView, type PixelEvalState } from "./PixelEvalStateView";
import * as React from "react";
import { useTeachingTelemetry } from "@mobile/components/teaching/TeachingTelemetry";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { speak } from "@mobile/speak";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { PixelStateView, type PixelDisplayModel, type PixelState } from "./PixelStateView";
import { PixelEventStateView, type PixelEventState } from "./PixelEventStateView";
import { PixelTraceStateView, type PixelTraceState } from "./PixelTraceStateView";
import { PixelDebugStateView, type PixelDebugState } from "./PixelDebugStateView";
import { PixelStructureStateView, type PixelStructureState } from "./PixelStructureStateView";
import { PixelAlgorithmStateView, type PixelAlgorithmState } from "./PixelAlgorithmStateView";

import { PixelModuleStateView, type PixelModuleState } from "./PixelModuleStateView";

import { PixelUiStateView, type PixelUiState } from "./PixelUiStateView";
import { PixelDeviceStateView, type PixelDeviceState } from "./PixelDeviceStateView";
import { PixelChangeStateView, type PixelChangeState } from "./PixelChangeStateView";
import { PixelAccessStateView, type PixelAccessState } from "./PixelAccessStateView";
import { PixelNetworkStateView, type PixelNetworkState } from "./PixelNetworkStateView";
import { PixelQueryStateView, type PixelQueryState } from "./PixelQueryStateView";

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "done";
interface Cursor { stage: Stage; beat: number; plain: boolean; segmentId: string }
const cursors = new Map<string, Cursor>();
export function PixelStudioNative(props: TeachingStudioNativeProps) {
  return <CommandGridStudioNative key={props.segment.segmentId} {...props} />;
}
function CommandGridStudioNative({ segment, tutorName, interestSlug, large, reducedMotion, awaitingNext, cursorKey, initialCursor, onCursorChange, onDone }: TeachingStudioNativeProps) {
  const telemetry = useTeachingTelemetry();
  const attempts = React.useRef({ picks: 0, hints: 0 });
  const t = useTranslations("learner.lesson.teaching"), s = useTranslations("learner.lesson.teaching.domains.pixel");
  const model = segment.model as unknown as PixelDisplayModel<PixelState | PixelEventState | PixelTraceState | PixelDebugState | PixelStructureState | PixelAlgorithmState | PixelModuleState | PixelUiState | PixelQueryState | PixelNetworkState | PixelAccessState | PixelChangeState | PixelDeviceState | PixelEvalState>;
  const [cursor, setCursor] = React.useState<Cursor>(() => {
    if (initialCursor) {
      const stage = (["model", "guided", "misconception", "reteach", "fresh", "done"] as string[]).includes(initialCursor.stage) ? initialCursor.stage as Stage : "model";
      const count = stage === "reteach" ? model.misconception.reteach.length : model.beats.length;
      return { stage, beat: stage === initialCursor.stage && Number.isFinite(initialCursor.beat) ? Math.max(0, Math.min(Math.trunc(initialCursor.beat), count - 1)) : 0, plain: initialCursor.variant === "plain", segmentId: segment.segmentId };
    }
    const saved = cursorKey ? cursors.get(cursorKey) : undefined;
    return saved?.segmentId === segment.segmentId ? saved : { stage: "model", beat: 0, plain: false, segmentId: segment.segmentId };
  });
  const [osReduced, setReduced] = React.useState(true), [playing, setPlaying] = React.useState(false), [showAll, setShowAll] = React.useState(false);
  const reduced = Boolean(reducedMotion) || osReduced;
  const [pick, setPick] = React.useState<number | null>(null), [claim, setClaim] = React.useState<boolean | null>(null);
  const done = React.useRef(false);
  const serverRealized = "realization" in segment && segment.realization != null;
  const variant = serverRealized ? undefined : model.themes?.find(v => v.variant === interestSlug && v.variant !== "plain"), theme = cursor.plain ? undefined : variant;
  const realize = (text: string) => Object.entries(theme?.nouns ?? {}).reduce((out, [from, to]) => out.split(from).join(to), text);
  const stateView = (state: PixelState | PixelEventState | PixelTraceState | PixelDebugState | PixelStructureState | PixelAlgorithmState | PixelModuleState | PixelUiState | PixelQueryState | PixelNetworkState | PixelAccessState | PixelChangeState | PixelDeviceState | PixelEvalState) => "device" in state ? <PixelDeviceStateView state={state} large={large} /> : "change" in state ? <PixelChangeStateView state={state} large={large} /> : "evaluation" in state ? <PixelEvalStateView state={state} large={large} /> : "access" in state ? <PixelAccessStateView state={state} large={large} /> : "network" in state ? <PixelNetworkStateView state={state} large={large} /> : "query" in state ? <PixelQueryStateView state={state} large={large} /> : "ui" in state ? <PixelUiStateView state={state} large={large} /> : "module" in state ? <PixelModuleStateView state={state} large={large} /> : "algorithm" in state ? <PixelAlgorithmStateView state={state} large={large} /> : "structure" in state ? <PixelStructureStateView state={state} large={large} /> : "bench" in state ? <PixelDebugStateView state={state} large={large} /> : "language" in state ? <PixelTraceStateView state={state} large={large} /> : "world" in state ? <PixelEventStateView state={state} large={large} /> : <PixelStateView state={state} large={large} />;
  const body = [styles.body, large && styles.large];
  const move = (stage: Stage, beat = 0) => { attempts.current = { picks: 0, hints: 0 }; setCursor(c => ({ ...c, stage, beat })); setPick(null); setClaim(null); setPlaying(false); };
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach", beat = beats[cursor.beat]!;
  React.useEffect(() => {
    if (!inPlayer) return;
    const shown = showAll ? [...model.beats, ...model.misconception.reteach] : [beat];
    shown.forEach(b => {
      const reteach = model.misconception.reteach.includes(b);
      telemetry.beatViewed({ segmentId: segment.segmentId, beat: (reteach ? model.misconception.reteach : model.beats).indexOf(b), beatId: b.id, stage: reteach ? "reteach" : "model" });
    });
  }, [inPlayer, showAll, beat, model, segment.segmentId, telemetry]);
  React.useEffect(() => {
    if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId: segment.segmentId });
  }, [cursor.stage, segment.segmentId, telemetry]);
  const choose = (i: number) => {
    const task = cursor.stage === "guided" ? model.guided : model.misconception.fresh;
    const correct = i === task.correct;
    attempts.current.picks += 1;
    if (!correct) attempts.current.hints = 1;
    telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: attempts.current.picks, correct, hintIndex: attempts.current.hints });
    setPick(i);
  };
  const answerClaim = (answer: boolean) => {
    telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: model.misconception.id, correct: answer === model.misconception.claimHolds });
    setClaim(answer);
  };
  React.useEffect(() => { if (cursorKey) cursors.set(cursorKey, cursor); }, [cursor, cursorKey]);
  const report = React.useRef(onCursorChange);
  report.current = onCursorChange;
  const lastCursor = React.useRef(cursor);
  React.useEffect(() => {
    if (lastCursor.current.stage === cursor.stage && lastCursor.current.beat === cursor.beat && lastCursor.current.plain === cursor.plain) return;
    lastCursor.current = cursor;
    report.current?.({ stage: cursor.stage, beat: cursor.beat, ...(cursor.plain ? { variant: "plain" as const } : {}) });
  }, [cursor]);
  React.useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduced(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  React.useEffect(() => {
    if (!playing || reduced || showAll || !inPlayer || cursor.beat >= beats.length - 1) { setPlaying(false); return; }
    const timer = setTimeout(() => setCursor(c => ({ ...c, beat: c.beat + 1 })), 5000);
    return () => clearTimeout(timer);
  }, [playing, reduced, showAll, inPlayer, cursor.beat, beats.length]);
  const button = (label: string, fn: () => void, id?: string, disabled = false) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={fn} testID={id} style={[styles.button, disabled && styles.disabled]}><Text style={body}>{label}</Text></Pressable>;
  return <View style={styles.wrap} testID={`teaching-studio-${cursor.stage}`}>
    <Text style={body}>{t("tutorShowing", { tutor: tutorName })} · {realize(model.construct)}</Text>
    {variant && button(s(cursor.plain ? "themedVersion" : "plainVersion"), () => setCursor(c => ({ ...c, plain: !c.plain })), "teaching-use-plain")}
    {showAll ? <View style={styles.wrap} testID="teaching-static">{[...model.beats, ...model.misconception.reteach].map(b => <View key={b.id} style={styles.wrap}>{stateView(b.state)}<Text style={body}>{realize(b.caption)}</Text>{b.why && <Text style={body}>{t("why", { text: realize(b.why) })}</Text>}</View>)}{button(t("backToPlayer"), () => setShowAll(false))}</View> : inPlayer ? <>
      {stateView(beat.state)}<Text style={body} accessibilityLiveRegion="polite" testID="teaching-caption">{realize(beat.caption)}</Text>{beat.why && <Text style={body}>{t("why", { text: realize(beat.why) })}</Text>}
      <Text style={body}>{t("stepOf", { current: cursor.beat + 1, total: beats.length })}</Text><View style={styles.row}>
        {button(t("back"), () => move(cursor.stage, cursor.beat - 1), undefined, cursor.beat === 0)}{button(t("replay"), () => move(cursor.stage))}
        {button(t(playing ? "pause" : "play"), () => setPlaying(v => !v), "teaching-play", reduced || cursor.beat === beats.length - 1)}
        {button(t("hearStep"), () => speak(realize(beat.caption)))}{button(t("allSteps"), () => { setPlaying(false); setShowAll(true); }, "teaching-all")}
        {cursor.beat < beats.length - 1 ? button(t("next"), () => move(cursor.stage, cursor.beat + 1), "teaching-next") : button(t(cursor.stage === "model" ? "yourTurn" : "tryNewOne"), () => move(cursor.stage === "model" ? "guided" : "fresh"), "teaching-your-turn")}
        {cursor.stage === "model" && button(t("skipToTurn"), () => { telemetry.skipped({ segmentId: segment.segmentId, stage: "model" }); move("guided"); }, "teaching-skip")}
      </View>
    </> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
      const task = cursor.stage === "guided" ? model.guided : model.misconception.fresh, right = pick === task.correct;
      return <><Text style={body}>{realize(task.prompt)}</Text>{stateView(task.state)}
        {task.choices.map((c, i) => <React.Fragment key={i}>{button(c.label, () => choose(i), `teaching-choice-${i}`, right)}</React.Fragment>)}
        {pick !== null && <Text style={body} accessibilityLiveRegion="polite" testID={right ? "teaching-guided-right" : "teaching-hint"}>{realize(right ? task.right : `${task.choices[pick]!.feedback} ${task.hints[0]}`)} {right && t("practiceNote")}</Text>}
        {button(t("next"), () => move(cursor.stage === "guided" ? "misconception" : "done"), "teaching-guided-next", !right)}</>;
    })() : cursor.stage === "misconception" ? <>
      <Text style={body}>{realize(model.misconception.prompt)}</Text>{stateView(model.misconception.state)}<View style={styles.row}>{button(t("yesItIs"), () => answerClaim(true), "teaching-claim-yes")}{button(t("noItIsNot"), () => answerClaim(false), "teaching-claim-no")}</View>
      {claim !== null && <Text style={body} accessibilityLiveRegion="polite">{realize(claim ? model.misconception.feedbackYes : model.misconception.feedbackNo)}</Text>}{button(t("showWhy"), () => move("reteach"), "teaching-reteach", claim === null)}
    </> : <><Text style={body}>{t("doneNote")}</Text>{button(t("readyToPractice"), () => { if (!done.current && !awaitingNext) { done.current = true; onDone(); } }, "teaching-done", awaitingNext)}{button(t("watchAgain"), () => { done.current = false; move("model"); })}</>}
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 12, minWidth: 0 }, row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
  button: { minHeight: 48, maxWidth: "100%", padding: 12, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, justifyContent: "center", backgroundColor: C.bg }, disabled: { opacity: 0.5 },
});
