import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, LearnerUsageInfo, LearnerEntitlementSnapshot } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { Avatar, Tag, Card } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { LearnerSwitcher } from "@mobile/components/LearnerPicker";

/**
 * Parent home / learners roster — REAL data via api.listLearnersForParent().
 * Tapping a learner opens LearnerDetail with the real learner id.
 *
 * The at-a-glance strip follows the ACTIVE learner. It used to read
 * `learners[0]` unconditionally: a parent of two who selected their second
 * child anywhere else in the app — Progress, Sessions, Calendar, Reports and
 * Notifications all honour the selection — came back to a home screen still
 * summarising the first child, under that child's name. One roster, two
 * different answers to "whose data am I looking at". The selection lives in
 * AppContext and is resolved here through the same `useGuardianLearners` hook
 * every other guardian surface uses, so there is now one answer.
 */
export function ParentHome({ tablet }: { tablet?: boolean }) {
  const { currentUser, screen, setScreen, setDetail } = useApp();
  const t = useTranslations("mobile.pages.parentHome");
  const parentId = useSessionUserId();
  const r = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);
  const rosterView = screen === "learners";
  const { activeLearnerId: selectedId, setActiveLearnerId } = useApp();
  const list = r.data ?? [];
  // Explicit choice wins; the first learner is the initial fallback only (a
  // parent owns their whole roster, so there is no "must choose" state here).
  // Re-resolved against the roster on every read, so a learner that is no
  // longer returned — removed, or access changed — cannot stay selected.
  const active = list.find((l) => l.id === selectedId) ?? list[0];
  const activeLearnerId = active?.id ?? "";
  const activeLearnerName = active?.firstName;

  // Web parity: the parent home (ParentHomeView) + learners overview (LearnersView)
  // read the selected learner's dashboard, IEP, activity feed, homework, mastery,
  // team members and family recommendations to build the at-a-glance summary.
  const dash = useData<any>(
    () => (activeLearnerId ? (api.getLearnerDashboard(activeLearnerId) as any) : present<any>(undefined)),
    [activeLearnerId],
    undefined as never,
  );
  const iep = useData<any>(
    () => (activeLearnerId ? (api.getIEPForLearner(activeLearnerId) as any) : present<any>(undefined)),
    [activeLearnerId],
    undefined as never,
  );
  const activity = useData<any[]>(
    () => (activeLearnerId ? (api.getActivityFeed(activeLearnerId) as any) : present<any[]>([])),
    [activeLearnerId],
    [],
  );
  const homework = useData<any[]>(
    () => (activeLearnerId ? (api.listHomework(activeLearnerId) as any) : present<any[]>([])),
    [activeLearnerId],
    [],
  );
  const mastery = useData<any>(
    () => (activeLearnerId ? (api.getMasteryMap(activeLearnerId) as any) : present<any>(undefined)),
    [activeLearnerId],
    undefined as never,
  );
  const team = useData<any[]>(
    () => (activeLearnerId ? (api.listTeamMembers(activeLearnerId) as any) : present<any[]>([])),
    [activeLearnerId],
    [],
  );
  const recs = useData<any[]>(
    () => (activeLearnerId ? (api.listRecommendations(activeLearnerId) as any) : present<any[]>([])),
    [activeLearnerId],
    [],
  );
  // Web parity (ParentHomeView TutorTimeCard): the Free-plan weekly tutor-time
  // meter reads the REAL usage + entitlement snapshots for the primary learner.
  const usage = useData<LearnerUsageInfo | undefined>(
    () => (activeLearnerId ? api.getLearnerUsage(activeLearnerId) : present<LearnerUsageInfo | undefined>(undefined)),
    [activeLearnerId],
    undefined,
  );
  const ents = useData<LearnerEntitlementSnapshot | undefined>(
    () => (activeLearnerId ? api.getLearnerEntitlements(activeLearnerId) : present<LearnerEntitlementSnapshot | undefined>(undefined)),
    [activeLearnerId],
    undefined,
  );

  const summaryBits = [
    (dash.data as any)?.lessonRuns?.length ? t("recentLessonsCount", { count: (dash.data as any).lessonRuns.length }) : null,
    ((iep.data as any)?.goals?.length) ? t("iepGoalsCount", { count: (iep.data as any).goals.length }) : null,
    homework.data?.length ? t("homeworkCount", { count: homework.data.length }) : null,
    activity.data?.length ? t("updatesCount", { count: activity.data.length }) : null,
    ((mastery.data as any)?.skills?.length ?? (mastery.data as any)?.subjects?.length)
      ? t("skillsTrackedCount", { count: (mastery.data as any).skills?.length ?? (mastery.data as any).subjects?.length })
      : null,
    team.data?.length ? t("careTeamCount", { count: team.data.length }) : null,
    recs.data?.length ? t("tipsCount", { count: recs.data.length }) : null,
  ].filter(Boolean);

  const open = (l: Learner) => {
    setActiveLearnerId(l.id);
    setDetail({ kind: "learner", id: l.id, title: `${l.firstName} ${l.lastName}` });
    setScreen("learner-detail");
  };

  // Weekly tutor-time meter (web TutorTimeCard parity): only metered (Free) plans
  // render it; unlimited plans stay quiet. When usage is unreachable but the
  // entitlement snapshot says Free, show an honest "unavailable" hint instead of
  // fabricated numbers.
  const metered =
    usage.status === "success" && usage.data?.usageLimited === true && usage.data.weeklyLimitSeconds != null;
  const freeByEntitlements = ents.status === "success" && ents.data?.planId === "free";
  const showTutorTime =
    usage.status !== "loading" && (metered || (usage.status === "error" && freeByEntitlements));
  const includedTutors: string[] = [];
  if (ents.status === "success" && ents.data) {
    const seen = new Set<string>();
    for (const subj of ents.data.subjects) {
      if (!subj.allowed || seen.has(subj.tutorKey)) continue;
      seen.add(subj.tutorKey);
      includedTutors.push(`${subj.tutorKey.charAt(0).toUpperCase() + subj.tutorKey.slice(1)} — ${subj.subjectName}`);
    }
  }
  const limitMins = metered ? Math.round((usage.data!.weeklyLimitSeconds ?? 0) / 60) : null;
  const usedMins = metered ? Math.round((usage.data!.usedSeconds + usage.data!.reservedSeconds) / 60) : null;
  const remainingMins =
    metered && usage.data!.remainingSeconds != null ? Math.max(0, Math.floor(usage.data!.remainingSeconds / 60)) : null;
  const usedPct =
    limitMins && usedMins != null ? Math.min(100, Math.round((usedMins / limitMins) * 100)) : 0;
  const resetDate =
    metered && usage.data!.resetsAt ? new Date(usage.data!.resetsAt).toLocaleDateString() : null;

  return (
    <View>
      <Text style={s.title}>{rosterView ? t("yourLearners") : t("greeting", { name: currentUser?.firstName ?? t("there") })}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {/* Multi-learner families: the same chip row every other guardian surface
          renders, so "whose data is this?" is answered on the screen itself. */}
      <LearnerSwitcher list={list} activeId={activeLearnerId} onPick={setActiveLearnerId} />
      {!rosterView && summaryBits.length > 0 ? (
        <Card>
          <Text style={s.summaryHeading}>{t("atAGlance", { name: activeLearnerName ?? t("yourLearner") })}</Text>
          <Text style={s.summaryBits}>{summaryBits.join(" · ")}</Text>
        </Card>
      ) : null}

      {!rosterView && showTutorTime ? (
        <Card>
          <View style={s.tutorTimeHead}>
            <Text style={s.summaryHeading}>{t("weeklyTutorTime")}</Text>
            <Pressable
              onPress={() => setScreen("billing")}
              accessibilityRole="button"
              accessibilityLabel={t("upgradeA11y")}
              style={s.upgradeBtn}
            >
              <Text style={s.upgradeText}>{t("upgrade")}</Text>
            </Pressable>
          </View>
          {metered ? (
            <>
              <Text style={s.tutorTimeUsed}>
                {t("usedThisWeek", { used: usedMins ?? 0, limit: limitMins ?? 0 })}
                {remainingMins != null ? ` · ${t("minLeft", { mins: remainingMins })}` : ""}
                {resetDate ? ` · ${t("resets", { date: resetDate })}` : ""}
              </Text>
              <View style={s.meterTrack} accessibilityRole="progressbar">
                <View style={[s.meterFill, { width: `${usedPct}%` }]} />
              </View>
            </>
          ) : (
            <Text style={s.tutorTimeUsed}>{t("usageUnavailable")}</Text>
          )}
          {includedTutors.length > 0 ? (
            <Text style={s.summaryBits}>{t("includedTutors", { list: includedTutors.join(" · ") })}</Text>
          ) : null}
        </Card>
      ) : null}

      <Pressable onPress={() => setScreen("onboarding")} accessibilityRole="button" style={s.addBtn}>
        <Text style={s.addPlus}>＋</Text>
        <Text style={s.addText}>{t("addLearner")}</Text>
      </Pressable>

      <DataState<Learner[]> r={r} isEmpty={(d) => !d || d.length === 0}>
        {(learners) => (
          <View style={[{ gap: 12, marginTop: 4 }, tablet && { flexDirection: "row", flexWrap: "wrap" }]}>
            {learners.map((l) => (
              <Pressable
                key={l.id}
                onPress={() => open(l)}
                accessibilityRole="button"
                accessibilityLabel={t("openLearner", { name: `${l.firstName} ${l.lastName}` })}
                style={tablet ? { flexBasis: "48%", flexGrow: 1 } : undefined}
              >
                <Card>
                  <View style={s.row}>
                    <Avatar text={`${l.firstName[0]}${l.lastName[0]}`} size={46} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text style={s.name} numberOfLines={1}>{l.firstName} {l.lastName}</Text>
                        {l.hasIep ? <Tag label={t("iepTag")} tone="info" /> : null}
                      </View>
                      <Text style={s.meta} numberOfLines={1}>{t("learnerMeta", { age: l.age, grade: l.gradeBand, streak: l.streakDays })}</Text>
                    </View>
                    {l.status === "active" ? <Tag label={t("active")} tone="ok" /> : l.status === "setup_needed" ? <Tag label={t("setup")} tone="warn" /> : null}
                    <Icon name="chevron" size={16} color={C.muted} />
                  </View>
                </Card>
              </Pressable>
            ))}
          </View>
        )}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink },
  meta: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  addBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1.5, borderColor: C.primaryLight, borderStyle: "dashed", borderRadius: 14, paddingVertical: 13, marginBottom: 14 },
  addPlus: { color: C.primary, fontWeight: "800", fontSize: 18, lineHeight: 20 },
  addText: { color: C.primary, fontWeight: "800", fontSize: 14.5 },
  summaryHeading: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  summaryBits: { fontSize: 12.5, color: C.muted, marginTop: 4 },
  tutorTimeHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  tutorTimeUsed: { fontSize: 12.5, color: C.ink, fontWeight: "700", marginTop: 6 },
  meterTrack: { height: 8, borderRadius: 4, backgroundColor: C.borderSoft, marginTop: 6, overflow: "hidden" },
  meterFill: { height: 8, borderRadius: 4, backgroundColor: C.primary },
  upgradeBtn: { backgroundColor: C.primary, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  upgradeText: { color: "#fff", fontWeight: "800", fontSize: 12.5 },
});

