import * as React from "react";
import { AccessibilityInfo, Animated, Easing, View, useWindowDimensions } from "react-native";
import { Text } from "../ApprovedType";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { canRestoreOriginalView } from "@aivo/stage-runtime/learner";
import type { LearnerStagePresentation } from "@/lib/lesson-shell/useLearnerStageSession";
import { useTranslations } from "@mobile/i18n";
import { C, RADIUS } from "@mobile/theme";
import { StageAction } from "./StageAction.native";

export function ScaffoldCoach({ presentation, preferences, onReturnFocus, onReplay, announcedIds }: {
  presentation: LearnerStagePresentation;
  preferences: React.ComponentProps<typeof StageAction>["preferences"];
  onReturnFocus(): void;
  announcedIds?: Set<string>;
  onReplay?: (cue: { id: string; text: string; lang: string }) => void;
}) {
  const t = useTranslations("learnerScaffold");
  const { width, height, fontScale } = useWindowDimensions();
  const shortLandscape = width > height && height < T.geometry.tall && fontScale < 2;
  const { state } = presentation;
  const ref = state.snapshot?.ref;
  const step = state.phase === "walkthrough" ? state.walkthrough[state.walkthroughIndex] : undefined;
  const offered = state.patches[0];
  const announced = React.useRef(announcedIds ?? new Set<string>());
  const [announcement, setAnnouncement] = React.useState({ id: "", text: "" });
  const [reduceMotion, setReduceMotion] = React.useState<boolean | null>(null);
  const fade = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (active) setReduceMotion(value); }).catch(() => { if (active) setReduceMotion(true); });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);
  const reduced = preferences.reducedMotion || reduceMotion !== false;
  React.useEffect(() => {
    if (reduceMotion === null) return;
    const animation = Animated.timing(fade, { toValue: 1, duration: reduced ? 80 : 180, easing: Easing.bezier(.2, .8, .2, 1), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [fade, reduced, reduceMotion]);
  React.useEffect(() => {
    const restored = state.announcementId?.startsWith("original-view:");
    if (!state.announcementId || (!state.activePatch && !restored) || announced.current.has(state.announcementId)) return;
    announced.current.add(state.announcementId);
    setAnnouncement({ id: state.announcementId, text: t(restored ? "originalRestored" : "approved") });
    if (restored) onReturnFocus();
  }, [state.announcementId, state.activePatch, t, onReturnFocus]);
  React.useEffect(() => {
    if (!state.activePatch) return;
    presentation.supportTiming?.visible(state.activePatch.patchId);
    if (step && state.walkthroughIndex === 0) presentation.supportTiming?.announced(state.activePatch.patchId);
  }, [state.activePatch, state.walkthroughIndex, step, presentation.supportTiming]);
  const early = preferences.band === "early";
  const text = { color: C.ink, fontSize: early ? T.type.earlyBody : T.type.body, lineHeight: early ? T.type.earlyBodyLine : T.type.bodyLine, fontFamily: "DMSans_400Regular" };
  const action = (id: string, key: string, onPress: () => void, disabled = false, primary = false) => <StageAction actionId={`stage-coach-${id}`} label={t(key)} preferences={preferences} minimumTarget={early ? 64 : 56} onPress={onPress} disabled={disabled} primary={primary}>{t(key)}</StageAction>;
  const practice = () => { if (ref) { presentation.dispatch({ type: "PRACTICE_REQUESTED", ref }); onReturnFocus(); } };
  return <Animated.View testID="stage-coach-panel" style={{ gap: T.geometry.gap, padding: T.geometry.gap, backgroundColor: C.bg, borderRadius: RADIUS.lg, opacity: fade, transform: reduced ? [] : [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }) }] }}>
    <Text testID="stage-coach-announcement" accessibilityLiveRegion="polite" style={[text, shortLandscape && { position: "absolute", width: 1, height: 1, overflow: "hidden" }]}>{announcement.id === state.announcementId ? announcement.text : ""}</Text>
    {state.checkingVisible && !!state.pending && <Text testID="stage-coach-checking" accessibilityLiveRegion="polite" style={text}>{t("checking")}</Text>}
    {presentation.returning && <View><Text accessibilityLiveRegion="polite" style={text}>{t("checking")}</Text>{action("return-retry", "retry", presentation.recover)}</View>}
    {state.support.status === "unavailable" && <Text testID="stage-coach-unavailable" accessibilityLiveRegion="polite" style={text}>{t("unavailable")}{state.support.practiceOnly ? ` ${t("practiceOnly")}` : ""}</Text>}
    {state.recoveryAvailable && state.pending?.command.payload.kind === "request-support" && <><Text style={text}>{t("timeout")}</Text>{action("retry", "retry", presentation.recover)}</>}
    {state.recheckRequired && <Text style={text}>{t("recheck")}</Text>}
    {canRestoreOriginalView(state) && ref && action("original", "originalView", () => presentation.dispatch({ type: "ORIGINAL_VIEW_RESTORED", ref }), state.restoreOriginalQueued || !!presentation.returning)}
    {offered && <View style={{ gap: T.geometry.gap }}><Text style={text}>{t("parked")}</Text>{action("accept", "useView", () => { if (ref) presentation.dispatch({ type: "REPRESENTATION_ACCEPTED", ref, patchId: offered.patchId }); }, !!state.pending || !!state.interactions.length, true)}{action("keep", "keepAnswer", practice, !!state.pending || !!state.interactions.length)}</View>}
    {step && ref && <>
      <Text testID="stage-coach-cue" accessibilityLiveRegion="polite" style={{ ...text, fontSize: early ? T.type.earlyPrompt : T.type.prompt, lineHeight: early ? T.type.earlyPromptLine : T.type.promptLine }}>{step.cue.text}</Text>
      {(!shortLandscape || state.walkthrough.length > 1) && <Text style={text}>{t("counter", { current: state.walkthroughIndex + 1, total: state.walkthrough.length })}</Text>}
      {step.model?.kind === "fraction-bars" && <View testID={`stage-coach-whole-${step.model.wholeId}`} style={{ gap: T.geometry.gap, flexDirection: shortLandscape ? "row" : "column", flexWrap: "wrap" }}>{step.model.bars.map((bar) => <View key={bar.id} testID={`stage-coach-bar-${bar.id}`} style={shortLandscape ? { flexBasis: `${T.geometry.coachPercent}%`, minWidth: 0 } : undefined}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: "100%", height: shortLandscape ? T.geometry.inset : 48, flexDirection: "row", borderWidth: 2, borderColor: C.ink }}>{Array.from({ length: bar.den }, (_, index) => <View key={index} style={{ flex: 1, borderRightWidth: index === bar.den - 1 ? 0 : 1, borderColor: C.ink, backgroundColor: index < bar.fill ? C.primary : C.bg }} />)}</View>
        <Text style={text}>{bar.label ? `${bar.label}: ` : ""}{t("shaded", { fill: bar.fill, den: bar.den })}</Text>
      </View>)}</View>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: T.geometry.gap }}>
        {(!shortLandscape || state.walkthrough.length > 1) && <>{action("previous", "previous", () => presentation.dispatch({ type: "WALKTHROUGH_STEP_RETREATED", ref, cueId: step.cue.id }), state.walkthroughIndex === 0)}
        {action("next", "next", () => presentation.dispatch({ type: "WALKTHROUGH_STEP_ADVANCED", ref, cueId: step.cue.id }), state.walkthroughIndex === state.walkthrough.length - 1)}</>}
        {action("replay", "replay", () => { if (onReplay) onReplay(step.cue); else AccessibilityInfo.announceForAccessibility(step.cue.text); })}
        {action("return", "return", practice, !!state.pending, true)}
      </View>
    </>}
  </Animated.View>;
}
