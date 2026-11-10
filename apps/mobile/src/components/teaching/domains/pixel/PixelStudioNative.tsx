import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";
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

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "done";
interface Cursor { stage: Stage; beat: number; plain: boolean; segmentId: string }
const cursors = new Map<string, Cursor>();
export function PixelStudioNative(props: TeachingStudioNativeProps) {
  return <CommandGridStudioNative key={props.segment.segmentId} {...props} />;
}
function CommandGridStudioNative({ segment, tutorName, interestSlug, large, awaitingNext, cursorKey, onDone }: TeachingStudioNativeProps) {
  const t = useTranslations("learner.lesson.teaching"), s = useTranslations("learner.lesson.teaching.domains.pixel");
  const model = segment.model as unknown as PixelDisplayModel<PixelState | PixelEventState | PixelTraceState | PixelDebugState | PixelStructureState | PixelAlgorithmState | PixelModuleState | PixelUiState>;
  const [cursor, setCursor] = React.useState<Cursor>(() => {
    const saved = cursorKey ? cursors.get(cursorKey) : undefined;
    return saved?.segmentId === segment.segmentId ? saved : { stage: "model", beat: 0, plain: false, segmentId: segment.segmentId };
  });
  const [reduced, setReduced] = React.useState(true), [playing, setPlaying] = React.useState(false), [showAll, setShowAll] = React.useState(false);
  const [pick, setPick] = React.useState<number | null>(null), [claim, setClaim] = React.useState<boolean | null>(null);
  const done = React.useRef(false);
  const serverRealized = "realization" in segment && segment.realization != null;
  const variant = serverRealized ? undefined : model.themes?.find(v => v.variant === interestSlug && v.variant !== "plain"), theme = cursor.plain ? undefined : variant;
  const realize = (text: string) => Object.entries(theme?.nouns ?? {}).reduce((out, [from, to]) => out.split(from).join(to), text);
  const stateView = (state: PixelState | PixelEventState | PixelTraceState | PixelDebugState | PixelStructureState | PixelAlgorithmState | PixelModuleState | PixelUiState) => "ui" in state ? <PixelUiStateView state={state} large={large} /> : "module" in state ? <PixelModuleStateView state={state} large={large} /> : "algorithm" in state ? <PixelAlgorithmStateView state={state} large={large} /> : "structure" in state ? <PixelStructureStateView state={state} large={large} /> : "bench" in state ? <PixelDebugStateView state={state} large={large} /> : "language" in state ? <PixelTraceStateView state={state} large={large} /> : "world" in state ? <PixelEventStateView state={state} large={large} /> : <PixelStateView state={state} large={large} />;
  const body = [styles.body, large && styles.large];
  const move = (stage: Stage, beat = 0) => { setCursor(c => ({ ...c, stage, beat })); setPick(null); setClaim(null); setPlaying(false); };
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach", beat = beats[cursor.beat]!;
  React.useEffect(() => { if (cursorKey) cursors.set(cursorKey, cursor); }, [cursor, cursorKey]);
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
        {cursor.stage === "model" && button(t("skipToTurn"), () => move("guided"), "teaching-skip")}
      </View>
    </> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
      const task = cursor.stage === "guided" ? model.guided : model.misconception.fresh, right = pick === task.correct;
      return <><Text style={body}>{realize(task.prompt)}</Text>{stateView(task.state)}
        {task.choices.map((c, i) => <React.Fragment key={i}>{button(c.label, () => setPick(i), `teaching-choice-${i}`, right)}</React.Fragment>)}
        {pick !== null && <Text style={body} accessibilityLiveRegion="polite" testID={right ? "teaching-guided-right" : "teaching-hint"}>{realize(right ? task.right : `${task.choices[pick]!.feedback} ${task.hints[0]}`)} {right && t("practiceNote")}</Text>}
        {button(t("next"), () => move(cursor.stage === "guided" ? "misconception" : "done"), "teaching-guided-next", !right)}</>;
    })() : cursor.stage === "misconception" ? <>
      <Text style={body}>{realize(model.misconception.prompt)}</Text>{stateView(model.misconception.state)}<View style={styles.row}>{button(t("yesItIs"), () => setClaim(true), "teaching-claim-yes")}{button(t("noItIsNot"), () => setClaim(false), "teaching-claim-no")}</View>
      {claim !== null && <Text style={body} accessibilityLiveRegion="polite">{realize(claim ? model.misconception.feedbackYes : model.misconception.feedbackNo)}</Text>}{button(t("showWhy"), () => move("reteach"), "teaching-reteach", claim === null)}
    </> : <><Text style={body}>{t("doneNote")}</Text>{button(t("readyToPractice"), () => { if (!done.current && !awaitingNext) { done.current = true; onDone(); } }, "teaching-done", awaitingNext)}{button(t("watchAgain"), () => { done.current = false; move("model"); })}</>}
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 12, minWidth: 0 }, row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 }, large: { fontSize: 20, lineHeight: 30 },
  button: { minHeight: 48, maxWidth: "100%", padding: 12, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, justifyContent: "center", backgroundColor: C.bg }, disabled: { opacity: 0.5 },
});
