import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../ApprovedType";
import type { SourceEnvelope, TodayPlanItemVM } from "@aivo/adaptive-states";
import { planProgress } from "@aivo/adaptive-states";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import {
  choosePlanOption,
  startPlanItem,
  type DeferredWorkReason,
  type TodayPlanApiVM,
} from "@/lib/api/adaptive-plan";
import { formatDueDateTime } from "@/lib/today-plan-display";
import { useApp } from "@mobile/AppContext";
import { resolveDeepRoute } from "@mobile/routeParity";
import { useLocale, useTranslations } from "@mobile/i18n";
import { FONT, RADIUS } from "@mobile/theme";
import { speak } from "@mobile/speak";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { Icon } from "@mobile/icons";
import { TodayPlanCard } from "./TodayPlanCard";
import { WhyThisSheet } from "./WhyThisSheet";
import { todayCommandId } from "@/lib/today-command";

export interface TodayScreenProps {
  envelope: SourceEnvelope<TodayPlanApiVM> & { data: TodayPlanApiVM };
  reload: () => void;
  /**
   * GL-F11: the learner's support density (tierTheme a11y), threaded from
   * the gate to every card.
   */
  density?: { hitTarget: number; motionBudget: number };
}

function isDiscoveryItem(item: TodayPlanItemVM): boolean {
  const targetKind = (item as { target?: { kind?: string } }).target?.kind;
  return (
    targetKind === "discovery" ||
    item.id === "discovery:baseline" ||
    Boolean(item.titleKey && item.titleKey.startsWith("discovery"))
  );
}

/**
 * L01 — Today with AIVO — native twin of web TodayScreen (LEARNER-TODAY-01, P4, P7).
 * Renders a SERVER-composed plan envelope using Stage tokens and >=64dp targets.
 */
export function TodayScreen({ envelope, reload, density }: TodayScreenProps) {
  const t = useTranslations("learner.today");
  const tDiscovery = useTranslations("discoveryHold");
  const { locale } = useLocale();
  const tm = useTranslations("mobile.pages.learnerHome");
  const { role, navigate } = useApp();
  const [whyItem, setWhyItem] = React.useState<TodayPlanItemVM | null>(null);
  const [receipt, setReceipt] = React.useState<{ message: string; id: string } | null>(null);
  const plan = envelope.data;
  const palette = T.themes.light;

  React.useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setReceipt(null), 4000);
    return () => clearTimeout(timer);
  }, [receipt]);

  const startLocked = React.useRef(false);
  const startCommands = React.useRef(new Map<string, string>());
  const onStart = React.useCallback(
    async (item: TodayPlanItemVM) => {
      if (item.kind === "choice") {
        setWhyItem(item);
        return;
      }
      if (!item.href) return;
      const href = item.href;
      if (startLocked.current) return;
      startLocked.current = true;
      const url = new URL(href, "https://aivo.local");
      const resolved = resolveDeepRoute(role, url.pathname.split("/").filter(Boolean), {
        source: "internal_link",
        query: Object.fromEntries(url.searchParams.entries()),
      });
      if (resolved && resolved.status === "match") {
        const key = `${plan.planId}:${item.id}`;
        const id = startCommands.current.get(key) ?? todayCommandId();
        startCommands.current.set(key, id);
        navigate(resolved.intent.screen, {
          intent: resolved.intent,
          stageTutor: resolved.intent.params.tutorId,
        });
        void startPlanItem(plan.planId, item.id, id).catch(() => undefined);
      } else {
        startLocked.current = false;
        reload();
      }
    },
    [plan.planId, role, navigate, reload],
  );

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

  const name = plan.greetingName || tm("friendFallback");
  const greeting =
    plan.ageBand === "younger"
      ? t("greetingYoung", { name })
      : name
        ? t("greeting", { name })
        : t("greetingNoName");
  const subline = t("madeForYouNoEstimate");
  const { done, total } = planProgress(plan.items);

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

  const waitingRequiredItems = plan.items.filter(
    (item) => item.required && item.itemState === "unavailable",
  );
  const waitingIds = new Set(waitingRequiredItems.map((item) => item.id));
  const activePlanItems = plan.items.filter((item) => !waitingIds.has(item.id));
  const readAloudSize = Math.max(64, density?.hitTarget ?? 64);

  return (
    <View style={{ gap: 14 }} testID="today-plan-root">
      {receipt ? (
        <View
          style={[s.receipt, { backgroundColor: palette.ink }]}
          accessibilityRole="summary"
          accessibilityLiveRegion="polite"
          testID="today-receipt"
        >
          <Text style={[s.receiptText, { color: palette.onAccent }]}>
            {receipt.message}
            {receipt.id ? " · " + receipt.id : ""}
          </Text>
        </View>
      ) : null}
      <View style={s.headerRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.h1, { color: palette.ink }]}>{greeting}</Text>
          <Text style={[s.sub, { color: palette.muted }]}>{subline}</Text>
        </View>
        {plan.ageBand === "younger" ? null : (
          <Text style={[s.progress, { color: palette.muted }]} accessibilityLiveRegion="polite">
            {t("progress", { done, total })}
          </Text>
        )}
        <ScanTarget onActivate={() => speak(greeting + ". " + subline)} label={t("readAloud")} radius={readAloudSize / 2}>
          <Pressable
            onPress={() => speak(greeting + ". " + subline)}
            accessibilityRole="button"
            accessibilityLabel={t("readAloud")}
            style={[
              s.roundBtn,
              {
                width: readAloudSize,
                height: readAloudSize,
                borderRadius: readAloudSize / 2,
                backgroundColor: palette.card,
                borderColor: palette.border,
              },
            ]}
          >
            <Icon name="mic" size={22} color={palette.ink} />
          </Pressable>
        </ScanTarget>
      </View>
      {waitingRequiredItems.map((item) => {
        const discovery = isDiscoveryItem(item);
        const heading = discovery
          ? tDiscovery("waitingTitle")
          : item.title ?? (item.titleKey ? t("titles." + item.titleKey, item.titleParams ?? {}) : t("preparing"));
        const body = discovery ? tDiscovery("waitingBody") : t("preparing");
        return (
          <View
            key={item.id}
            testID="today-waiting-state"
            style={[s.waitingCard, { backgroundColor: palette.card, borderColor: palette.line }]}
            accessibilityRole="summary"
          >
            <Icon name="compass" size={24} color={palette.accent} />
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Text style={[s.waitingTitle, { color: palette.ink }]}>{heading}</Text>
              <Text style={[s.waitingBody, { color: palette.muted }]}>{body}</Text>
            </View>
          </View>
        );
      })}
      {!plan.workload?.conflict && typeof plan.workload?.remainingMinutes === "number" ? (
        <Text style={[s.infoLine, { color: palette.muted }]}>
          {t("remainingToday", { minutes: plan.workload.remainingMinutes })}
        </Text>
      ) : null}
      {plan.workload?.conflict ? (
        <View style={[s.conflict, { backgroundColor: palette.coach, borderColor: palette.coachBorder }]}>
          <Text style={[s.conflictText, { color: palette.ink }]}>{t("adultWillHelp")}</Text>
        </View>
      ) : null}
      {plan.requiredWork?.some((item) => item.requiredToday) ? (
        <View>
          <Text style={[s.sectionHeading, { color: palette.ink }]}>{t("neededToday")}</Text>
          {plan.requiredWork
            .filter((item) => item.requiredToday)
            .map((item) => {
              const due = formatDueDateTime(item.dueAt, plan.timezone, locale);
              return (
                <View
                  key={item.id}
                  style={[s.requiredItem, { borderColor: palette.line, backgroundColor: palette.card }]}
                >
                  <Text style={[s.requiredTitle, { color: palette.ink }]}>{item.title}</Text>
                  {due ? <Text style={[s.infoLine, { color: palette.muted }]}>{t("dueAt", { date: due })}</Text> : null}
                </View>
              );
            })}
        </View>
      ) : null}
      <View>
        <Text style={[s.sectionHeading, { color: palette.ink }]}>{t("todayPlan")}</Text>
        <View style={{ gap: 10 }} testID="plan-list">
          {activePlanItems.map((item) => (
            <TodayPlanCard
              key={item.id}
              item={item}
              onStart={onStart}
              density={density}
            />
          ))}
        </View>
      </View>
      {canWaitItems.length ? (
        <View>
          <Text style={[s.sectionHeading, { color: palette.ink }]}>{t("canWait")}</Text>
          <View style={{ gap: 12 }}>
            {canWaitItems.map((item) => (
              <View key={item.id}>
                <TodayPlanCard item={item} onStart={onStart} density={density} />
                <Text style={[s.reason, { color: palette.muted }]}>
                  {reasonCopy(deferredReasons.get(item.id))}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      <WhyThisSheet item={whyItem} onClose={() => setWhyItem(null)} onStart={onStart} onChoose={onChoose} />
    </View>
  );
}

const s = StyleSheet.create({
  receipt: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignSelf: "flex-start",
  },
  receiptText: { fontFamily: FONT.body, fontWeight: "700", fontSize: 12.5 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  h1: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23 },
  sub: { marginTop: 3, fontFamily: FONT.body, fontWeight: "600", fontSize: 13 },
  progress: { fontFamily: FONT.body, fontWeight: "700", fontSize: 12 },
  roundBtn: {
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  waitingCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderWidth: 1,
    borderRadius: RADIUS.card,
    padding: 16,
  },
  waitingTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 17 },
  waitingBody: { fontFamily: FONT.body, fontWeight: "600", fontSize: 14, lineHeight: 20 },
  infoLine: { fontFamily: FONT.body, fontWeight: "600", fontSize: 12 },
  sectionHeading: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 17, marginBottom: 8 },
  requiredItem: { borderWidth: 1, borderRadius: RADIUS.lg, padding: 12, marginBottom: 8 },
  requiredTitle: { fontFamily: FONT.body, fontWeight: "700", fontSize: 14 },
  reason: { fontFamily: FONT.body, fontWeight: "600", fontSize: 12, marginTop: 4, marginHorizontal: 8 },
  conflict: { borderWidth: 1, borderRadius: RADIUS.lg, padding: 12 },
  conflictText: { fontFamily: FONT.body, fontWeight: "700", fontSize: 13 },
});
