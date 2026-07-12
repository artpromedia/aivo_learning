import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { IEP, MasteryMap, Session, Report } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Card } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import { listCaregiverLearners, type CaregiverLearnerRef } from "@mobile/caregiverScope";

/**
 * Resolve the caregiver's first granted learner — from the caregiver's
 * ACCEPTED access grants (CGV-01), never a parent-roster read. Empty when
 * nothing is shared; the screens' DataState renders an honest empty state.
 */
function useActiveLearnerId(): string {
  const { currentUser } = useApp();
  const grants = useData<CaregiverLearnerRef[]>(() => listCaregiverLearners(), [currentUser?.userId], []);
  return grants.data?.[0]?.learnerId ?? "";
}

/**
 * Shared caregiver-scope reads. The web caregiver surface (CaregiverViews.tsx)
 * loads the learner's mastery map, scheduled sessions, shared reports and the
 * caregiver's notification preferences to drive the various caregiver views;
 * we mirror the same reads here so the phone shows a consistent context strip
 * (mastery %, session/report counts) above the per-screen list.
 */
function useCaregiverContext(learnerId: string, userId: string) {
  const mastery = useData<MasteryMap | undefined>(
    () => (learnerId ? api.getMasteryMap(learnerId) : present<MasteryMap | undefined>(undefined)),
    [learnerId],
    undefined as never,
  );
  const sessions = useData<Session[]>(
    () => (learnerId ? api.listSessions(learnerId) : present<Session[]>([])),
    [learnerId],
    [],
  );
  const reports = useData<Report[]>(
    () => (learnerId ? api.listReports(learnerId) : present<Report[]>([])),
    [learnerId],
    [],
  );
  const prefs = useData<any>(
    () => (userId ? (api.getNotificationPreferences(userId) as any) : present<any>(undefined)),
    [userId],
    undefined as never,
  );
  const skills = ((mastery.data as any)?.skills ?? (mastery.data as any)?.subjects ?? []) as any[];
  const masteryPct = skills.length
    ? Math.round(skills.reduce((sum, sk) => sum + (Number(sk.mastery ?? sk.level ?? sk.score) || 0), 0) / skills.length)
    : null;
  const digest = (prefs.data as any)?.channels?.email ?? (prefs.data as any)?.email ?? null;
  return {
    masteryPct,
    sessionCount: sessions.data?.length ?? 0,
    reportCount: reports.data?.length ?? 0,
    emailDigest: digest,
  };
}

/** Small context strip mirroring the web caregiver scope reads. */
function CaregiverContextStrip({ ctx }: { ctx: ReturnType<typeof useCaregiverContext> }) {
  const bits = [
    ctx.masteryPct != null ? `${ctx.masteryPct}% mastery` : null,
    ctx.sessionCount ? `${ctx.sessionCount} session${ctx.sessionCount === 1 ? "" : "s"}` : null,
    ctx.reportCount ? `${ctx.reportCount} report${ctx.reportCount === 1 ? "" : "s"}` : null,
    ctx.emailDigest ? "email digest on" : null,
  ].filter(Boolean);
  if (bits.length === 0) return null;
  return <Text style={s.strip}>{bits.join(" · ")}</Text>;
}

/** Caregiver → learner assignments (web parity: CaregiverAssignmentsView → api.listHomework). */
export function CaregiverAssignments() {
  const { currentUser } = useApp();
  const t = useTranslations("mobile.caregiverExtras");
  const id = useActiveLearnerId();
  const ctx = useCaregiverContext(id, currentUser?.userId ?? "");
  const hw = useData<any[]>(() => api.listHomework(id) as any, [id], []);
  return (
    <View>
      <Text style={s.title}>{t("assignmentsTitle")}</Text>
      <Text style={s.sub}>{t("assignmentsSub")}</Text>
      <CaregiverContextStrip ctx={ctx} />
      <DataState<any[]> r={hw} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={{ gap: 10 }}>
            {list.map((a) => (
              <Card key={a.id}>
                <Text style={s.itemTitle}>{a.title ?? t("assignmentFallback")}</Text>
                <Text style={s.itemSub}>{[a.subject, a.dueDate ? t("due", { date: a.dueDate }) : null].filter(Boolean).join(" · ")}</Text>
              </Card>
            ))}
          </View>
        )}
      </DataState>
    </View>
  );
}

/** Caregiver → learner IEP goals (web parity: CaregiverGoalsView → api.getIEPForLearner). */
export function CaregiverGoals() {
  const { currentUser } = useApp();
  const t = useTranslations("mobile.caregiverExtras");
  const id = useActiveLearnerId();
  const ctx = useCaregiverContext(id, currentUser?.userId ?? "");
  const iep = useData<IEP | undefined>(() => api.getIEPForLearner(id), [id], undefined as never);
  const goals = ((iep.data as any)?.goals ?? []) as any[];
  return (
    <View>
      <Text style={s.title}>{t("goalsTitle")}</Text>
      <Text style={s.sub}>{t("goalsSub")}</Text>
      <CaregiverContextStrip ctx={ctx} />
      <DataState<IEP | undefined> r={iep} isEmpty={() => goals.length === 0}>
        {() => (
          <View style={{ gap: 10 }}>
            {goals.map((g) => (
              <Card key={g.id}>
                <Text style={s.itemTitle}>{g.title ?? g.area ?? t("goalFallback")}</Text>
                <Text style={s.itemSub}>{[g.area, typeof g.progressPct === "number" ? `${g.progressPct}%` : null].filter(Boolean).join(" · ")}</Text>
              </Card>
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
  strip: { fontSize: 12.5, color: C.primary, fontWeight: "700", marginTop: -8, marginBottom: 12 },
  itemTitle: { fontWeight: "800", fontSize: 14, color: C.ink },
  itemSub: { fontSize: 12.5, color: C.muted, marginTop: 3 },
});
