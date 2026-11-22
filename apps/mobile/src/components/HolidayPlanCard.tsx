/**
 * Parent holiday-plan card on the mobile curriculum hub — native twin of
 * the web holiday surface (syllabus-sync S4/S5, compact form).
 *
 * Server truth end to end: the same family-svc lifecycle routes the web
 * page uses. The parent can approve, start, pause, resume, and mark
 * today's items here; the full wizard (day-by-day editing, replan) lives
 * on the web dashboard and the card says so honestly instead of faking
 * it. Flag off (409 feature_disabled), errors, or no eligibility → the
 * card is simply absent; the hub stays exactly as it was.
 */
import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { useData } from "@mobile/useData";
import { C, FONT, RADIUS } from "@mobile/theme";
import {
  activateHolidayPlan,
  approveHolidayPlan,
  getHolidayPlan,
  listHolidayPlans,
  markHolidayPlanItemParent,
  pauseHolidayPlan,
  resumeHolidayPlan,
  type HolidayPlan,
  type HolidayPlanSummaryRow,
} from "@/lib/api/holiday";

const LIVE = new Set(["DRAFT", "APPROVED", "ACTIVE", "PAUSED"]);

export function HolidayPlanCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parent.holiday");
  const errorText = useErrorText();
  const [tick, setTick] = React.useState(0);
  const plans = useData<{ learnerId: string; readOnly: boolean; plans: HolidayPlanSummaryRow[] } | null>(
    () => listHolidayPlans(learnerId),
    [learnerId, tick],
    null as never,
  );
  const live = plans.data?.plans.find((p) => LIVE.has(p.status)) ?? null;
  const detail = useData<HolidayPlan | null>(
    () => (live ? getHolidayPlan(learnerId, live.id) : Promise.resolve({ status: "success" as const, data: null })),
    [learnerId, live?.id, tick],
    null as never,
  );
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);

  // Absent server data (flag off, error, or no plan) → the hub stays calm.
  if (plans.status !== "success" || !live) return null;
  const plan = detail.data;
  if (!plan) return null;
  const readOnly = !!plans.data?.readOnly || !!plan.readOnly;

  const run = async (fn: () => Promise<{ status: string; error?: { message: string } }>) => {
    setBusy(true);
    setFailure(null);
    const r = await fn();
    setBusy(false);
    if (r.status === "success") setTick((n) => n + 1);
    else setFailure(errorText(r.error, t("actionFailedToast")));
  };

  const today = new Date().toISOString().slice(0, 10);
  const todayDay = plan.days.find((d) => d.date === today) ?? null;

  return (
    <View style={s.card} accessibilityLabel={t("title")}>
      <View style={s.headRow}>
        <Text style={s.title}>{t("plan.heading", { breakName: plan.breakRef.name })}</Text>
        <Text style={[s.chip, plan.status === "ACTIVE" ? s.chipOk : plan.status === "PAUSED" ? s.chipWarn : s.chipInfo]}>
          {plan.status === "ACTIVE" ? "●" : plan.status === "PAUSED" ? "▲" : "◆"} {plan.status}
        </Text>
      </View>

      {plan.status === "PAUSED" ? <Text style={s.note}>{t("plan.pausedBody")}</Text> : null}

      {plan.status === "ACTIVE" && todayDay ? (
        <View style={{ gap: 8 }}>
          <Text style={s.eyebrow}>{t("plan.todayHeading")}</Text>
          {todayDay.activities.length === 0 ? (
            <Text style={s.note}>{todayDay.kind === "offline" ? t("day.offline") : t("plan.todayRest")}</Text>
          ) : (
            todayDay.activities.map((a) => (
              <View key={a.id} style={s.itemRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.itemTitle} numberOfLines={2}>{a.objectiveText || a.subject}</Text>
                  <Text style={s.itemMeta}>
                    {t("day.activityMeta", { subject: a.subject, type: a.activityType, minutes: a.minutes })}
                    {a.status !== "planned" ? ` · ${t(`itemStatus.${a.status}`)}` : ""}
                  </Text>
                </View>
                {!readOnly && a.status === "planned" ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() =>
                      run(() =>
                        markHolidayPlanItemParent(learnerId, plan.id, a.id, {
                          action: "complete",
                          idempotencyKey: `parent-complete|${a.id}|${today}`,
                        }),
                      )
                    }
                    style={s.smallBtn}
                  >
                    <Text style={s.smallBtnText}>{t("plan.markDone")}</Text>
                  </Pressable>
                ) : null}
              </View>
            ))
          )}
        </View>
      ) : null}

      {failure ? (
        <Text accessibilityRole="alert" style={s.failure}>{failure}</Text>
      ) : null}

      {!readOnly ? (
        <View style={s.btnRow}>
          {plan.status === "DRAFT" ? (
            <Pressable accessibilityRole="button" disabled={busy} style={s.primaryBtn}
              onPress={() => run(() => approveHolidayPlan(learnerId, plan.id, { expectedVersion: plan.version }))}>
              <Text style={s.primaryBtnText}>{t("plan.approve")}</Text>
            </Pressable>
          ) : null}
          {plan.status === "APPROVED" ? (
            <Pressable accessibilityRole="button" disabled={busy} style={s.primaryBtn}
              onPress={() => run(() => activateHolidayPlan(learnerId, plan.id))}>
              <Text style={s.primaryBtnText}>{t("plan.activate")}</Text>
            </Pressable>
          ) : null}
          {plan.status === "ACTIVE" ? (
            <Pressable accessibilityRole="button" disabled={busy} style={s.smallBtn}
              onPress={() => run(() => pauseHolidayPlan(learnerId, plan.id))}>
              <Text style={s.smallBtnText}>{t("plan.pause")}</Text>
            </Pressable>
          ) : null}
          {plan.status === "PAUSED" ? (
            <Pressable accessibilityRole="button" disabled={busy} style={s.primaryBtn}
              onPress={() => run(() => resumeHolidayPlan(learnerId, plan.id))}>
              <Text style={s.primaryBtnText}>{t("plan.resume")}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Full editing (replan, day-by-day) lives on the web dashboard — said
          plainly instead of pretending here. */}
      <Text style={s.webNote}>{t("mobileWebNote")}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.warnBorder,
    backgroundColor: C.warnWashCream,
    padding: 14,
    gap: 10,
  },
  headRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
  title: { fontFamily: FONT.adultBold, fontSize: 15, color: C.warnInkDeepest, flexShrink: 1 },
  chip: { fontFamily: FONT.adultBold, fontSize: 11.5 },
  chipOk: { color: C.successInkDeep },
  chipWarn: { color: C.warnInkDeep },
  chipInfo: { color: C.calmFg },
  eyebrow: { fontFamily: FONT.adultBold, fontSize: 10.5, color: C.warnInk, textTransform: "uppercase", letterSpacing: 0.4 },
  note: { fontFamily: FONT.adult, fontSize: 12.5, color: C.warnInkDeep, lineHeight: 18 },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.warnWashAmber,
    backgroundColor: C.card,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  itemTitle: { fontFamily: FONT.adultBold, fontSize: 13.5, color: C.ink },
  itemMeta: { fontFamily: FONT.adult, fontSize: 12, color: C.ink2, marginTop: 1 },
  btnRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  primaryBtn: {
    minHeight: 44,
    justifyContent: "center",
    backgroundColor: C.amber,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
  },
  primaryBtnText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.white },
  smallBtn: {
    minHeight: 44,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.warnBorder,
    backgroundColor: C.card,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
  },
  smallBtnText: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.warnInkDeep },
  failure: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.dangerInkDeep },
  webNote: { fontFamily: FONT.adult, fontSize: 11.5, color: C.warnInk },
});
