import * as React from "react";
import { AccessibilityInfo, Animated, Easing, findNodeHandle, I18nManager, ScrollView, View, useWindowDimensions } from "react-native";
import { Text } from "../ApprovedType";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import type { CeremonyState } from "@aivo/tutor-surface-protocol";
import { markCeremonyPresented, shouldPlayCeremony } from "@aivo/stage-runtime/learner/recognition";
import { useCompletionRecognition } from "@/hooks/useCompletionRecognition";
import type { CompleteLessonShellResult } from "@/lib/api/lesson-shell";
import { getLearnerRecognition } from "@/lib/api/learner-recognition";
import { useData } from "@mobile/useData";
import { useLocale, useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { recognitionMarkerStore } from "@mobile/lib/recognitionStorage";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { StageAction } from "./StageAction.native";

export function MasteryCeremony({ state, accountId, early = false, quiet = false, reducedMotion = false, minimumTarget = 56, onDone, onReview, onCollection }: {
  state: CeremonyState; accountId: string; early?: boolean; quiet?: boolean; reducedMotion?: boolean; minimumTarget?: number;
  onDone: () => void; onReview?: () => void; onCollection: () => void;
}) {
  const t = useTranslations("learner.recognition.ceremony");
  const { locale } = useLocale();
  const { width } = useWindowDimensions();
  const heading = React.useRef<Text>(null);
  const opacity = React.useRef(new Animated.Value(1)).current;
  const [announcement, setAnnouncement] = React.useState("");
  const [details, setDetails] = React.useState(false);
  const receipt = state.kind === "granted" || state.kind === "received" ? state.receipt : null;
  const completionId = receipt?.completionId;
  const outcome = state.kind === "saving" ? state.queued ? t("local") : t("saving")
    : state.kind === "resume-needed" ? t("resume")
    : state.kind === "received" && state.grant === "pending" ? t("pending")
    : receipt?.masteryStatus === "mastered" ? t("mastered") : receipt?.masteryStatus === "pending" ? t("practicePending") : t("practice");
  const latest = React.useRef({ outcome, quiet, reducedMotion });
  latest.current = { outcome, quiet, reducedMotion };
  React.useEffect(() => {
    const node = findNodeHandle(heading.current);
    if (node != null) AccessibilityInfo.setAccessibilityFocus(node);
  }, []);
  React.useEffect(() => {
    if (quiet || reducedMotion) { opacity.stopAnimation(); opacity.setValue(1); }
  }, [quiet, reducedMotion, opacity]);
  React.useEffect(() => {
    let cancelled = false;
    if (!completionId) return;
    const store = recognitionMarkerStore(accountId);
    void (async () => {
      const fresh = await shouldPlayCeremony(store, accountId, completionId);
      if (cancelled || !fresh) return;
      const marked = await markCeremonyPresented(store, accountId, completionId);
      if (cancelled || !marked) return;
      setAnnouncement(latest.current.outcome);
      AccessibilityInfo.announceForAccessibilityWithOptions(latest.current.outcome, { queue: true });
      if (!latest.current.quiet && !latest.current.reducedMotion) {
        opacity.setValue(0);
        Animated.timing(opacity, { toValue: 1, duration: T.motion.panel, easing: Easing.bezier(.2, .8, .2, 1), useNativeDriver: true }).start();
      }
    })();
    return () => { cancelled = true; opacity.stopAnimation(); opacity.setValue(1); };
  }, [accountId, completionId, opacity]);
  const target = Math.max(minimumTarget, early ? T.geometry.earlyPrimary : T.geometry.target);
  const preferences = { theme: "light" as const, band: early ? "early" as const : "middle" as const, reducedMotion, quiet, soundEnabled: false, hapticsEnabled: false, dir: I18nManager.isRTL ? "rtl" as const : "ltr" as const };
  const text = { color: C.ink, fontFamily: FONT.body, fontSize: T.type.control, lineHeight: T.type.controlLine };
  return <ScrollView testID="mastery-ceremony" contentContainerStyle={{ width: "100%", maxWidth: 640, alignSelf: "center", padding: width >= 768 ? T.geometry.inset : T.geometry.compactInset }}>
    <Animated.View style={{ opacity, gap: T.geometry.gap, backgroundColor: C.card, borderRadius: RADIUS.card }}>
      {!quiet && <Icon name="check" size={T.geometry.target} color={C.primary} />}
      <Text ref={heading} accessible accessibilityRole="header" style={{ ...text, fontSize: width >= 768 ? T.type.todayTitle : T.type.prompt, lineHeight: width >= 768 ? T.type.todayTitleLine : T.type.earlyBodyLine }}>{t("title")}</Text>
      <Text style={text}>{outcome}</Text>
      <View testID="ceremony-announcement" accessibilityLabel={announcement} accessible={false} />
      {state.kind === "granted" && <View style={{ gap: T.geometry.gap }}>
        <Text style={text}>{t("stars", { count: state.grant.effortStars })}</Text>
        {!early && state.grant.xpAwarded !== undefined && <Text style={text}>{t("xp", { count: state.grant.xpAwarded })}</Text>}
        {state.grant.earnedCardIds.length ? <Text style={text}>{t("card")}</Text> : state.grant.avatarUnlockIds.length ? <Text style={text}>{t("avatar")}</Text> : null}
      </View>}
      <StageAction preferences={preferences} actionId="ceremony-done" label={t("done")} primary minimumTarget={target} onPress={onDone}>{t("done")}</StageAction>
      {onReview && <StageAction preferences={preferences} actionId="ceremony-review" label={t("review")} minimumTarget={target} onPress={onReview}>{t("review")}</StageAction>}
      <StageAction preferences={preferences} actionId="ceremony-collection" label={t("collection")} minimumTarget={target} onPress={onCollection}>{t("collection")}</StageAction>
      {receipt && <StageAction preferences={preferences} actionId="ceremony-details" label={t("receipt")} expanded={details} minimumTarget={target} onPress={() => setDetails(!details)}>{t("receipt")}</StageAction>}
      {details && receipt && <View testID="ceremony-receipt" style={{ gap: T.geometry.gap }}>
        <View><Text style={text}>{t("completedAtLabel")}</Text><Text style={text}>{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(receipt.completedAt))}</Text></View>
        <View><Text style={text}>{t("outcomeLabel")}</Text><Text style={text}>{outcome}</Text></View>
        {state.kind === "granted" && <>
          <View><Text style={text}>{t("starsLabel")}</Text><Text style={text}>{state.grant.effortStars}</Text></View>
          {!early && state.grant.xpAwarded !== undefined && <View><Text style={text}>{t("xpLabel")}</Text><Text style={text}>{state.grant.xpAwarded}</Text></View>}
          <View><Text style={text}>{t("cardsLabel")}</Text><Text style={text}>{state.grant.earnedCardIds.length}</Text></View>
          <View><Text style={text}>{t("avatarsLabel")}</Text><Text style={text}>{state.grant.avatarUnlockIds.length}</Text></View>
        </>}
      </View>}
    </Animated.View>
  </ScrollView>;
}

export function CompletionCeremony({ accountId, learnerId, sessionId, result, ...props }: {
  accountId: string; learnerId: string; sessionId: string; result?: CompleteLessonShellResult | null; early?: boolean; minimumTarget?: number; reducedMotion?: boolean;
  onDone: () => void; onReview?: () => void; onCollection: () => void;
}) {
  const { lowStimulation, quietCelebration, a11y } = useLearnerProfile();
  const state = useCompletionRecognition(accountId, learnerId, sessionId, result);
  const recognition = useData(() => getLearnerRecognition(learnerId), [accountId, learnerId], undefined as never);
  const [reduceMotion, setReduceMotion] = React.useState(true);
  React.useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (live) setReduceMotion(value); });
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => { live = false; listener.remove(); };
  }, []);
  return <MasteryCeremony key={`${accountId}:${sessionId}`} {...props} accountId={accountId} state={state} quiet={lowStimulation || quietCelebration || recognition.status !== "success" || recognition.data?.quietMode !== false} reducedMotion={reduceMotion || lowStimulation || a11y.reduceMotion || props.reducedMotion} />;
}
