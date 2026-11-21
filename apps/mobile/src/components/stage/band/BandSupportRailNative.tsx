import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../ApprovedType";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import type { BandFeedbackTone, BandHelpRung, BandIconName, SupportLadder } from "@/components/learner/stage/band/useSupportLadderCore";

// The shared ladder names its icons; the native rail draws them as glyphs
// (a web lucide `<svg>` inside a native <Text> is a render crash).
const BAND_GLYPH: Record<BandIconName, string> = {
  lightbulb: "💡",
  refresh: "🔄",
  heart: "💜",
  leaf: "🌱",
  handshake: "🤝",
  star: "⭐",
  wifiOff: "📡",
};

const CARD_STYLE: Record<BandHelpRung, { backgroundColor: string; borderColor: string }> = {
  hint: { backgroundColor: C.warnWash, borderColor: C.warnBorder },
  another: { backgroundColor: C.blueWash, borderColor: C.infoBorderSoft },
  encourage: { backgroundColor: C.primaryWash2, borderColor: C.primaryBorderMuted },
};

const CARD_LABEL: Record<BandHelpRung, string> = {
  hint: "hintLabel",
  another: "anotherLabel",
  encourage: "encourageLabel",
};

const FEEDBACK_STYLE: Record<BandFeedbackTone, { backgroundColor: string; borderColor: string; color: string }> = {
  miss: { backgroundColor: C.warnWash, borderColor: C.warnBorder, color: C.warnInkBrown },
  support: { backgroundColor: C.blueWash, borderColor: C.infoBorderSoft, color: C.blue },
  win: { backgroundColor: C.successWash, borderColor: C.successBorder, color: C.green },
  unverified: { backgroundColor: C.primaryWash2, borderColor: C.primaryBorderMuted, color: C.ink2 },
};

const FEEDBACK_LABEL: Record<BandFeedbackTone, string> = {
  miss: "missLabel",
  support: "supportLabel",
  win: "winLabel",
  unverified: "unverifiedLabel",
};

export function BandSupportRailNative({
  ladder,
  tutor,
  online,
}: {
  ladder: SupportLadder;
  tutor: TutorShellIdentity;
  online?: boolean;
}) {
  const t = useTranslations("learner.lesson.stage.band");
  const tStage = useTranslations("learner.lesson.stage");
  const [reduceMotion, setReduceMotion] = React.useState(false);

  React.useEffect(() => {
    let mounted = true;
    const motionQuery = AccessibilityInfo.isReduceMotionEnabled?.();
    if (motionQuery) void motionQuery.then((value) => { if (mounted) setReduceMotion(value); });
    const subscription = AccessibilityInfo.addEventListener?.("reduceMotionChanged", setReduceMotion);
    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, []);

  const feedback = ladder.feedback;
  const unverifiedCopy = online === true ? t("unverifiedOnline") : ladder.unverifiedMessage;

  return (
    <View style={styles.container}>
      <View
        accessibilityLiveRegion="polite"
        style={[styles.announcements, reduceMotion && styles.reducedMotion]}
      >
        {ladder.cards.map((card, index) => (
          <View key={`${card.rung}-${index}`} style={[styles.card, CARD_STYLE[card.rung]]}>
            <Text accessibilityElementsHidden style={styles.icon}>{BAND_GLYPH[card.icon]}</Text>
            <Text style={styles.cardText}>
              {t(CARD_LABEL[card.rung])}: {card.text}
            </Text>
          </View>
        ))}
        {feedback ? (
          <View style={[styles.feedback, FEEDBACK_STYLE[feedback.tone]]} testID="band-feedback">
            <Text accessibilityElementsHidden style={styles.feedbackIcon}>{BAND_GLYPH[feedback.icon]}</Text>
            <View style={styles.feedbackCopy}>
              <Text style={[styles.feedbackLabel, { color: FEEDBACK_STYLE[feedback.tone].color }]}>
                {t(FEEDBACK_LABEL[feedback.tone])}
              </Text>
              <Text style={[styles.feedbackText, { color: FEEDBACK_STYLE[feedback.tone].color }]}>
                {feedback.tone === "unverified" ? unverifiedCopy : feedback.message}
              </Text>
              {feedback.tone === "support" && feedback.revealed ? (
                <Text style={styles.revealed} testID="band-revealed-answer">
                  {tStage("revealedAnswer", { value: feedback.revealed })}
                </Text>
              ) : null}
            </View>
            {feedback.tone === "unverified" && feedback.retry ? (
              <ScanTarget
                onActivate={feedback.retry}
                label={t("retrySend")}
                enabled={!ladder.pending}
                radius={RADIUS.pill}
              >
                <Pressable
                  testID="band-retry"
                  onPress={feedback.retry}
                  disabled={ladder.pending}
                  accessibilityRole="button"
                  accessibilityLabel={t("retrySend")}
                  accessibilityState={{ disabled: ladder.pending }}
                  style={[styles.retry, { backgroundColor: tutor.color }, ladder.pending && styles.disabled]}
                >
                  <Text style={styles.retryText}>{t("retrySend")}</Text>
                </Pressable>
              </ScanTarget>
            ) : null}
          </View>
        ) : ladder.pending ? (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.pending}>
            {t("checking")}
          </Text>
        ) : null}
      </View>
      <ScanTarget
        onActivate={() => void ladder.stuck()}
        label={t("imStuck")}
        enabled={!ladder.resolved}
        radius={RADIUS.pill}
      >
        <Pressable
          testID="band-stuck"
          onPress={() => void ladder.stuck()}
          disabled={ladder.resolved}
          accessibilityRole="button"
          accessibilityLabel={t("imStuck")}
          accessibilityState={{ disabled: ladder.resolved }}
          style={[styles.stuck, { backgroundColor: tutor.tint, borderColor: tutor.border }, ladder.resolved && styles.disabled]}
        >
          <Text style={[styles.stuckText, { color: tutor.color }]}>{`💡 ${t("imStuck")}`}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10, marginTop: 12, width: "100%" },
  announcements: { gap: 8, width: "100%" },
  reducedMotion: { opacity: 1 },
  card: { alignItems: "flex-start", borderRadius: RADIUS.md, borderWidth: 1, flexDirection: "row", gap: 8, padding: 12 },
  icon: { fontSize: 18 },
  cardText: { color: C.ink, flex: 1, flexShrink: 1, fontFamily: FONT.body, fontSize: 15, fontWeight: "700", lineHeight: 22 },
  feedback: { alignItems: "flex-start", borderRadius: RADIUS.lg, borderWidth: 1, flexDirection: "row", flexWrap: "wrap", gap: 10, padding: 14 },
  feedbackIcon: { fontSize: 22 },
  feedbackCopy: { flex: 1, flexBasis: 150, flexShrink: 1 },
  feedbackLabel: { fontFamily: FONT.heading, fontSize: 13, fontWeight: "900", marginBottom: 3 },
  feedbackText: { fontFamily: FONT.body, fontSize: 15, fontWeight: "700", lineHeight: 22 },
  revealed: { color: C.ink2, fontFamily: FONT.body, fontSize: 14, fontWeight: "700", lineHeight: 20, marginTop: 5 },
  retry: { alignItems: "center", borderRadius: RADIUS.pill, justifyContent: "center", minHeight: TARGET.min, minWidth: TARGET.min, paddingHorizontal: 14, paddingVertical: 8 },
  retryText: { color: C.white, fontFamily: FONT.heading, fontSize: 14, fontWeight: "900", textAlign: "center" },
  pending: { color: C.muted, fontSize: 15, fontWeight: "800" },
  stuck: { alignSelf: "flex-start", borderRadius: RADIUS.pill, borderWidth: 1, justifyContent: "center", minHeight: TARGET.min, paddingHorizontal: 16, paddingVertical: 9 },
  stuckText: { fontFamily: FONT.heading, fontSize: 15, fontWeight: "900" },
  disabled: { opacity: 0.48 },
});
