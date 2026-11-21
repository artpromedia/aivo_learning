import * as React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { SourceEnvelope, TodayPlanItemVM } from "@aivo/adaptive-states";
import { planProgress } from "@aivo/adaptive-states";
import {
  choosePlanOption,
  startPlanItem,
  type DeferredWorkReason,
  type TodayPlanApiVM,
} from "@/lib/api/adaptive-plan";
import { formatDueDateTime, formatPlanDay } from "@/lib/today-plan-display";
import { useApp } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { resolveDeepRoute } from "@mobile/routeParity";
import { useLocale, useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS, WARM_CHROME } from "@mobile/theme";
import { speak } from "@mobile/speak";
import { TodayPlanCard } from "./TodayPlanCard";
import { WhyThisSheet } from "./WhyThisSheet";
import { todayCommandId } from "@/lib/today-command";

export interface TodayScreenProps {
  envelope: SourceEnvelope<TodayPlanApiVM> & { data: TodayPlanApiVM };
  reload: () => void;
  /**
   * GL-F11: the learner's support density (tierTheme a11y), threaded from
   * the gate to every card. Today rendered with no knowledge of it, so the
   * cards used a fixed target regardless of a profile asking for 96px and
   * zero motion. Omitted, the card falls back to the safe-unknown floor.
   */
  density?: { hitTarget: number; motionBudget: number };
}

/**
 * L01 — Today with AIVO — native twin of web TodayScreen (LEARNER-TODAY-01).
 * Renders a SERVER-composed plan envelope; holds zero planning logic itself.
 * Partial/degraded envelopes show an honest banner; progress counts
 * completed plan items, never time-on-task.
 */
export function TodayScreen({ envelope, reload, density }: TodayScreenProps) {
  const t = useTranslations("learner.today");
  const { locale } = useLocale();
  const tm = useTranslations("mobile.pages.learnerHome");
  const { role, navigate } = useApp();
  const { presentationMode, theme, scanning, audioFirst } = useLearnerProfile();
  const warm = presentationMode === "standard" && !theme.dark && !scanning && !audioFirst ? WARM_CHROME : null;
  const [whyItem, setWhyItem] = React.useState<TodayPlanItemVM | null>(null);
  const [receipt, setReceipt] = React.useState<{ message: string; id: string } | null>(null);
  const plan = envelope.data;

  React.useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setReceipt(null), 4000);
    return () => clearTimeout(timer);
  }, [receipt]);

  const startLocked = React.useRef(false);
  const startCommands = React.useRef(new Map<string, string>());
  const onStart = React.useCallback(
    async (item: TodayPlanItemVM) => {
      if (!item.href) return;
      if (item.kind === "choice") {
        setWhyItem(item);
        return;
      }
      const href = item.href;
      if (startLocked.current) return;
      startLocked.current = true;
      const url = new URL(href, "https://aivo.local");
      const resolved = resolveDeepRoute(role, url.pathname.split("/").filter(Boolean), { source: "internal_link", query: Object.fromEntries(url.searchParams.entries()) });
      if (resolved && resolved.status === "match") {
        const key = `${plan.planId}:${item.id}`;
        const id = startCommands.current.get(key) ?? todayCommandId();
        startCommands.current.set(key, id);
        navigate(resolved.intent.screen, { intent: resolved.intent, stageTutor: resolved.intent.params.tutorId });
        void startPlanItem(plan.planId, item.id, id).catch(() => undefined);
      } else { startLocked.current = false; reload(); }
    },
    [plan.planId, role, navigate, reload],
  );

  const onHowMade = React.useCallback(() => {
    setWhyItem(plan.items.find((i) => i.whyThis) ?? null);
  }, [plan.items]);

  const onChoose = React.useCallback(
    async (item: TodayPlanItemVM, choiceId: string) => {
      const result = await choosePlanOption(plan.planId, item.id, choiceId);
      setWhyItem(null);
      if (result.ok) {
        setReceipt({ message: t("choiceSaved"), id: result.receipt.id });
        reload();
      } else {
        setReceipt({ message: t("planUnavailableBody"), id: "" });
      }
    },
    [plan.planId, reload, t],
  );

  // Localized fallback address (never a hardcoded English "friend") until the
  // server-composed plan carries a greeting name.
  const name = plan.greetingName || tm("friendFallback");
  const greeting =
    plan.ageBand === "younger"
      ? t("greetingYoung", { name })
      : name
        ? t("greeting", { name })
        : t("greetingNoName");
  // An unknown total renders no duration at all, and a total that covers only
  // part of the plan says so rather than reading as the whole day.
  const totalMinutes =
    typeof plan.estMinutesTotal === "number" && plan.estMinutesTotal > 0 ? plan.estMinutesTotal : null;
  const coverage = plan.estMinutesKnownOf;
  const subline =
    totalMinutes === null
      ? t("madeForYouNoEstimate")
      : coverage && coverage.known < coverage.total
        ? t("madeForYouPartial", { minutes: totalMinutes })
        : t("madeForYou", { minutes: totalMinutes });
  const { done, total } = planProgress(plan.items);
  const banner =
    envelope.state === "partial" ? t("partialBanner") : envelope.state === "degraded" ? t("degradedBanner") : null;
  const deferredReasons = new Map(
    (plan.workload?.deferred ?? []).map(({ id, reason }) => [id, reason]),
  );
  const canWaitItems = [
    ...(plan.optionalItems ?? []),
    ...(plan.deferredItems ?? []),
  ].filter((item, index, items) => items.findIndex((candidate) => candidate.id === item.id) === index);
  const reasonCopy = (reason: DeferredWorkReason | undefined) => {
    if (reason === "time_budget") return t("savedForAnotherDay");
    if (reason === "rest_day" || reason === "offline_day") return t("restDay");
    return t("fitWhenWeKnowMore");
  };
  const planDay = formatPlanDay(plan.day, plan.timezone, locale);

  return (
    <View style={{ gap: 14 }} testID="today-plan-root">
      {banner ? (
        <View style={s.banner} accessibilityRole="summary" accessibilityLiveRegion="polite">
          <Text style={s.bannerText}>{banner}</Text>
        </View>
      ) : null}
      {receipt ? (
        <View style={s.receipt} accessibilityRole="summary" accessibilityLiveRegion="polite" testID="today-receipt">
          <Text style={s.receiptText}>
            {receipt.message}
            {receipt.id ? " · " + receipt.id : ""}
          </Text>
        </View>
      ) : null}
      <View style={s.headerRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.h1, warm && { fontFamily: warm.titleFont, fontSize: 28, fontWeight: "normal" }]}>{greeting}</Text>
          <Text style={[s.sub, warm && { fontFamily: warm.bodyFont, fontSize: 16, fontWeight: "normal" }]}>
            {subline}
            {"  "}
            <Text
              accessibilityRole="button"
              accessibilityLabel={t("howMade")}
              onPress={onHowMade}
              style={s.howMade}
            >
              {t("howMade")}
            </Text>
          </Text>
        </View>
        {plan.ageBand === "younger" ? null : (
          <Text style={s.progress} accessibilityLiveRegion="polite">
            {t("progress", { done, total })}
          </Text>
        )}
        <Pressable
          onPress={() => speak(greeting + ". " + subline)}
          accessibilityRole="button"
          accessibilityLabel={t("readAloud")}
          style={s.roundBtn}
        >
          <Text accessibilityElementsHidden style={{ fontSize: 17 }}>
            🔊
          </Text>
        </Pressable>
      </View>
      {planDay ? <Text style={s.planDay}>{t("planDay", { date: planDay })}</Text> : null}
      {!plan.workload?.conflict && typeof plan.workload?.remainingMinutes === "number" ? (
        <Text style={s.infoLine}>{t("remainingToday", { minutes: plan.workload.remainingMinutes })}</Text>
      ) : null}
      {plan.workloadSourceState && plan.workloadSourceState !== "live" ? (
        <Text style={s.infoLine} accessibilityRole="summary">{t("planMayBeIncomplete")}</Text>
      ) : null}
      {plan.workload?.conflict ? (
        <View style={s.conflict}><Text style={s.conflictText}>{t("adultWillHelp")}</Text></View>
      ) : null}
      {plan.requiredWork?.some((item) => item.requiredToday) ? (
        <View>
          <Text style={s.sectionHeading}>{t("neededToday")}</Text>
          {plan.requiredWork.filter((item) => item.requiredToday).map((item) => {
            const due = formatDueDateTime(item.dueAt, plan.timezone, locale);
            return (
              <View key={item.id} style={s.requiredItem}>
                <Text style={s.requiredTitle}>{item.title}</Text>
                {due ? <Text style={s.infoLine}>{t("dueAt", { date: due })}</Text> : null}
              </View>
            );
          })}
        </View>
      ) : null}
      <View>
        <Text style={s.sectionHeading}>{t("todayPlan")}</Text>
      <View style={{ gap: 10 }} testID="plan-list">
        {plan.items.map((item) => (
          <TodayPlanCard
            key={item.id}
            item={item}
            onStart={onStart}
            onWhyThis={setWhyItem}
            density={density}
            warm={warm}
          />
        ))}
      </View>
      </View>
      {canWaitItems.length ? (
        <View>
          <Text style={s.sectionHeading}>{t("canWait")}</Text>
          <View style={{ gap: 12 }}>
            {canWaitItems.map((item) => (
              <View key={item.id}>
                <TodayPlanCard item={item} onStart={onStart} onWhyThis={setWhyItem} density={density} warm={warm} />
                <Text style={s.reason}>{reasonCopy(deferredReasons.get(item.id))}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      <Text style={s.footer}>{t("noTimers")}</Text>
      <WhyThisSheet item={whyItem} onClose={() => setWhyItem(null)} onStart={onStart} onChoose={onChoose} />
    </View>
  );
}

const s = StyleSheet.create({
  banner: {
    borderWidth: 1,
    borderColor: C.warnBorderTan,
    backgroundColor: C.warnWash,
    borderRadius: RADIUS.lg,
    padding: 12,
  },
  bannerText: { fontFamily: FONT.body, fontWeight: "800", fontSize: 13, color: C.warnInk },
  receipt: {
    borderRadius: RADIUS.pill,
    backgroundColor: C.slateInkDeep,
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignSelf: "flex-start",
  },
  receiptText: { color: C.white, fontFamily: FONT.body, fontWeight: "700", fontSize: 12.5 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  h1: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink },
  sub: { marginTop: 3, fontFamily: FONT.body, fontWeight: "700", fontSize: 13, color: C.muted },
  howMade: { color: C.primary, fontWeight: "800" },
  progress: { fontFamily: FONT.body, fontWeight: "800", fontSize: 12, color: C.muted },
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.card,
    borderWidth: 1.5,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: { fontFamily: FONT.body, fontWeight: "700", fontSize: 11.5, color: C.muted },
  planDay: { fontFamily: FONT.body, fontWeight: "700", fontSize: 13, color: C.muted, marginTop: -8 },
  infoLine: { fontFamily: FONT.body, fontWeight: "700", fontSize: 12, color: C.muted },
  sectionHeading: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 17, color: C.ink, marginBottom: 8 },
  requiredItem: { borderWidth: 1, borderColor: C.border, backgroundColor: C.bg, borderRadius: RADIUS.lg, padding: 12, marginBottom: 8 },
  requiredTitle: { fontFamily: FONT.body, fontWeight: "800", fontSize: 14, color: C.ink },
  reason: { fontFamily: FONT.body, fontWeight: "600", fontSize: 12, color: C.muted, marginTop: 4, marginHorizontal: 8 },
  conflict: { backgroundColor: C.primaryWash, borderRadius: RADIUS.lg, padding: 12 },
  conflictText: { fontFamily: FONT.body, fontWeight: "700", fontSize: 13, color: C.primaryDeep },
});
