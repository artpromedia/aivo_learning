import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import Svg, { Circle } from "react-native-svg";
import { C, FONT } from "@mobile/theme";
import { lastLessonCompletion, lastLessonRewards, type LessonCompletionRecap } from "@mobile/lib/lastLessonRewards";
import { useApp } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useTranslations } from "@mobile/i18n";
import { Icon } from "@mobile/icons";
import { MobileButton, MobileCard, MobileHeader, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { getLearnerStageEnabled } from "@/lib/api/learner-stage";

export function Complete({ tablet }: { tablet?: boolean }) {
  const { navigate, currentUser } = useApp();
  const [flag, setFlag] = React.useState<{ accountId: string | undefined; enabled: boolean } | null>(null);
  const stageEnabled = flag?.accountId === currentUser?.userId ? flag?.enabled : null;
  React.useEffect(() => {
    let live = true;
    setFlag(null);
    void getLearnerStageEnabled().then((enabled) => { if (live) setFlag({ accountId: currentUser?.userId, enabled }); });
    return () => { live = false; };
  }, [currentUser?.userId]);
  React.useEffect(() => { if (stageEnabled) navigate("home"); }, [stageEnabled, navigate]);
  return stageEnabled === false ? <LegacyComplete tablet={tablet} /> : null;
}

/** Growth ring (the tablet panel), drawn with an SVG stroke arc. */
function GrowthRing({ pct }: { pct: number }) {
  const t = useTranslations("mobile.learner.complete");
  const size = 150, stroke = 19, r = (size - stroke) / 2, circ = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.borderSoft} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.primary} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${(circ * pct) / 100} ${circ}`} />
      </Svg>
      <View style={s.ringInner}>
        <Text style={{ fontFamily: FONT.heading, fontWeight: "700", fontSize: 28, color: C.primary }}>{pct}%</Text>
        <Text style={{ fontSize: 12, color: C.muted, fontWeight: "700" }}>{t("growth")}</Text>
      </View>
    </View>
  );
}

/**
 * Lesson celebration — REAL: awards XP for "lesson_completed" on mount (engagement-svc) and shows
 * the actual stars earned, level, and any new badges. (Re-awards on remount; the backend tracks
 * totals — a per-lessonRun idempotency key is a follow-up.)
 */
function LegacyComplete({ tablet }: { tablet?: boolean }) {
  const { setScreen, navigate, currentUser, activeLearnerId, intent } = useApp();
  const { theme, lowStimulation, quietCelebration } = useLearnerProfile();
  const quiet = lowStimulation || quietCelebration;
  const t = useTranslations("mobile.learner.complete");
  const tp = useTranslations("learner.progress");
  const foundation = useTranslations("mobileFoundation");
  const accountId = currentUser?.userId ?? null;
  const learnerId = (intent?.params?.learnerId as string | undefined) ?? activeLearnerId ?? accountId;
  const sessionId = (intent?.params?.sessionId ?? intent?.query?.sessionId) as string | undefined;
  const [xp] = React.useState(() => lastLessonRewards({ accountId, learnerId, sessionId }));
  const [completion] = React.useState(() => lastLessonCompletion({ accountId, learnerId, sessionId }));
  const learnerName = completion?.learnerName ?? (currentUser?.role === "learner" ? currentUser.firstName?.trim() || null : null);
  const homework = completion?.mode === "homework";
  const title = learnerName
    ? t(homework ? "titleHomeworkNamed" : "titleLessonNamed", { name: learnerName })
    : t(homework ? "titleHomework" : "titleLesson");
  const recap = completion ? recapLines(completion, t) : [];
  const rewardAvailable = !!xp && Number.isFinite(xp.xpAwarded);
  const level = xp?.level;
  const newBadges = xp?.newBadges ?? [];
  let ringPct: number | null = null;
  if (xp && rewardAvailable && typeof xp.totalXp === "number" && typeof xp.xpForNext === "number" && xp.xpForNext > 0) {
    ringPct = Math.min(100, Math.max(8, Math.round((100 * xp.totalXp) / Math.max(1, xp.totalXp + xp.xpForNext))));
  }

  const rewardLine = (
    rewardAvailable ? (
      <Text style={{ fontWeight: "700", fontSize: 16, color: theme.text, marginTop: 8, textAlign: "center" }}>
        {t("starsEarned", { stars: xp.xpAwarded })}{Number.isFinite(level) ? ` · ${tp("levelNow", { level })}` : ""}
      </Text>
    ) : (
      <Text style={s.stateText} testID="complete-rewards-unavailable">{foundation("unavailableBody")}</Text>
    )
  );
  const badgesLine = newBadges.length ? (
    <Text style={{ fontWeight: "800", fontSize: 16, color: C.teal, marginTop: 4, textAlign: "center" }}>
      {newBadges.length > 1
        ? t("newBadges", { names: newBadges.join(", ") })
        : t("newBadge", { names: newBadges.join(", ") })}
    </Text>
  ) : null;

  const recapCard = recap.length ? (
    <MobileCard title={t("recapTitle")} testID="complete-recap" style={{ width: "100%" }}>
      {recap.map((line, i) => (
        <View key={i} style={[s.recapRow, i < recap.length - 1 && s.divider]}>
          <Icon name="check" size={18} color={C.teal} />
          <Text style={{ fontSize: 16, fontWeight: "600", color: theme.text, flex: 1 }}>{line}</Text>
        </View>
      ))}
    </MobileCard>
  ) : null;

  return (
    <MobileThemeProvider tone="learner">
      <View
        style={[s.root, lowStimulation && { backgroundColor: C.lowstimPage }]}
        testID="learner-session-complete"
      >
        <MobileHeader title={title} />
        {!quiet ? (
          <View style={s.celebrationIcon} accessible={false}>
            <Icon name="complete" size={32} color={theme.accent} />
          </View>
        ) : null}
        <Text style={[s.subtitle, { color: theme.textMuted }]}>{t("sub")}</Text>
        {tablet ? (
          <View style={s.row}>
            <View style={s.column}>{recapCard}</View>
            <MobileCard title={t("growth")} style={s.column} testID="complete-progress">
              {ringPct !== null ? <GrowthRing pct={ringPct} /> : <Text style={s.stateText}>{foundation("unavailableBody")}</Text>}
              {rewardLine}
              {badgesLine}
            </MobileCard>
          </View>
        ) : (
          <>
            <MobileCard title={t("recapTitle")} testID="complete-recap-summary">
              {rewardLine}
              {badgesLine}
            </MobileCard>
            {recapCard}
          </>
        )}
        <MobileButton label={t("backToToday")} onPress={() => navigate("home")} testID="complete-back-to-today" />
        <MobileButton label={t("seeRewards")} onPress={() => setScreen("rewards")} variant="outline" />
        <MobileButton label={t("calmBreak")} onPress={() => setScreen("calm")} variant="outline" />
      </View>
    </MobileThemeProvider>
  );
}

/** Recap lines from the REAL session only; an empty list renders no recap card. */
function recapLines(c: LessonCompletionRecap, t: (key: string, values?: Record<string, string | number>) => string): string[] {
  const lines: string[] = [];
  if (c.goal) lines.push(t("recapGoal", { goal: c.goal }));
  if (c.independent) lines.push(t("recapIndependent", { solo: c.independent.solo, total: c.independent.total }));
  if (c.mins > 0) lines.push(t("recapMinutes", { count: c.mins }));
  lines.push(c.hintsUsed > 0 ? t("recapHints", { count: c.hintsUsed }) : t("recapNoHints"));
  if (c.breaks > 0) lines.push(t("recapBreaks", { count: c.breaks }));
  return lines;
}

const s = StyleSheet.create({
  root: { width: "100%", gap: 12, alignItems: "stretch" },
  subtitle: { fontSize: 16, fontFamily: FONT.body, textAlign: "center" },
  stateText: { fontSize: 16, lineHeight: 24, fontFamily: FONT.body, color: C.muted, textAlign: "center" },
  celebrationIcon: { width: 64, height: 64, alignSelf: "center", borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: C.primaryWash },
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start", width: "100%" },
  column: { flex: 1 },
  ringInner: { width: 112, height: 112, borderRadius: 56, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  recapRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 9 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
});
