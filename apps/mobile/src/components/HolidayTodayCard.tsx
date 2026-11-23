/**
 * Learner "Today" holiday card — native twin of the web HolidayTodayCard
 * (syllabus-sync S5). Renders ONLY while the server says a parent-approved
 * plan is ACTIVE with items for today; no plan, a paused plan, or a load
 * failure renders nothing — the home stays calm, the surface is absent,
 * never a dead button. Launching goes through the canonical TutorStage
 * with the item pinned (?holidayItem), and "done" comes back from the
 * durable server marks — never optimistic.
 */
import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { useApp } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { useTranslations } from "@mobile/i18n";
import { useData } from "@mobile/useData";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { getHolidayToday, type HolidayTodayCard as HolidayTodayData } from "@/lib/api/holiday";
import { ScanTarget } from "@mobile/components/SwitchScan";

export function HolidayTodayCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.holiday");
  const { navigate } = useApp();
  const today = useData<HolidayTodayData | null>(
    () => getHolidayToday(learnerId),
    [learnerId],
    null as never,
  );

  const data = today.data;
  if (!data?.plan || data.plan.status !== "ACTIVE") return null;
  const items = data.today ?? [];
  if (items.length === 0) return null;
  const done = items.filter((i) => i.status === "completed").length;
  const { plan } = data;

  const launch = (item: (typeof items)[number]) => {
    if (!item.tutorSlug) return;
    navigate("stage", {
      intent: navIntent({
        canonicalPath: `/learner/stage/${item.tutorSlug}?holidayItem=${encodeURIComponent(item.id)}`,
        role: "learner",
        screen: "stage",
        params: { tutorId: item.tutorSlug },
        query: { holidayItem: item.id },
        parentDestination: "home",
      }),
      stageTutor: item.tutorSlug,
    });
  };

  return (
    <View style={s.card} accessibilityLabel={t("cardTitle")}>
      <View style={s.headRow}>
        <Text style={s.title}>
          {plan.planDay
            ? t("cardTitleWithDay", { day: plan.planDay, length: plan.planLength })
            : t("cardTitle")}
        </Text>
        <Text style={s.progress}>{t("progress", { done, total: items.length })}</Text>
      </View>
      {items.map((item) => {
        const finished = item.status === "completed";
        const launchable = !finished && item.status !== "skipped" && !!item.tutorSlug;
        return (
          <View key={item.id} style={[s.row, finished && s.rowDone]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.rowTitle} numberOfLines={2}>
                {item.objectiveText ?? item.subject}
              </Text>
              <Text style={s.rowMeta}>
                {t("itemMeta", { minutes: item.minutes })}
                {item.optional ? ` · ${t("optional")}` : ""}
              </Text>
            </View>
            {finished ? (
              <Text style={s.doneChip}>✓ {t("done")}</Text>
            ) : launchable ? (
              <ScanTarget onActivate={() => launch(item)}>
                <Pressable
                  onPress={() => launch(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`${t("start")} — ${item.objectiveText ?? item.subject}`}
                  style={s.startBtn}
                >
                  <Text style={s.startText}>{t("start")}</Text>
                </Pressable>
              </ScanTarget>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.warnBorder,
    backgroundColor: C.warnWashCream,
    padding: 16,
    gap: 10,
    ...shadow,
  },
  headRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
  title: { fontFamily: FONT.heading, fontSize: 16.5, color: C.warnInkDeepest },
  progress: { fontFamily: FONT.bodyBold, fontSize: 12.5, color: C.warnInk },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.warnWashAmber,
    backgroundColor: C.card,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  rowDone: { borderColor: C.successBorderMint },
  rowTitle: { fontFamily: FONT.bodyBold, fontSize: 14.5, color: C.ink },
  rowMeta: { fontFamily: FONT.body, fontSize: 12.5, color: C.ink2, marginTop: 1 },
  doneChip: {
    fontFamily: FONT.bodyBold,
    fontSize: 12.5,
    color: C.successInkDeep,
    backgroundColor: C.successWash,
    borderRadius: 99,
    paddingHorizontal: 11,
    paddingVertical: 7,
    overflow: "hidden",
  },
  startBtn: {
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: C.amber,
    borderRadius: 99,
    paddingHorizontal: 19,
    paddingVertical: 9,
  },
  startText: { fontFamily: FONT.heading, fontSize: 14, color: C.white },
});
