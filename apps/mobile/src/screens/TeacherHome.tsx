import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Conversation, Kpi, RosterStudent, TeacherRosterEntry } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { KpiStrip, RosterList } from "@mobile/components/RoleBits";
import { GradientButton, Card } from "@mobile/components/ui";
import { homeWaveEnabled } from "@mobile/homeFlags";
import {
  HomeContextHeader,
  HomeMobileSection,
  HomeSkeleton,
  PrimaryActionCard,
  PriorityInbox,
} from "@mobile/components/home/HomeKit";
import { resolveTeacherPrimary, type HomeTask } from "@/components/home/contract";

/** Role Home Framework wave 4 (board 1i). Build-time constant: Expo inlines the
 *  env read, so gating fetchers on it can never change hook order at runtime. */
const HOME_W4 = homeWaveEnabled("w4");

/** Teacher home / class roster — REAL: getTeacherKpis + listStudentsForTeacher → LearnerDetail.
 *  On the roster (students) view, "Add learner" opens the provisioning screen
 *  (api.provisionLearner) — single entry point, mirroring the web Students page.
 *
 *  Behind HOME_W4 the home view recomposes per board 1i (context header → L1
 *  primary action → L2 priority inbox → class snapshot); the roster view and
 *  the legacy composition stay byte-identical for rollback. */
export function TeacherHome() {
  const { screen, setScreen, setDetail, navigate } = useApp();
  const t = useTranslations("mobile.pages.teacherHome");
  const th = useTranslations("teacher.home");
  const hc = useTranslations("home.common");
  // The signed-in teacher is resolved from the Bearer token server-side; no id is passed.
  // W4 retires the KPI strip from the recomposed home (doc 06): the read is
  // not performed at all behind the flag — decision chips, not vanity numbers.
  const kpis = useData<Kpi[]>(() => (HOME_W4 ? present<Kpi[]>([]) : api.getTeacherKpis()), [], []);
  const students = useData<RosterStudent[]>(() => api.listStudentsForTeacher(), [], []);
  // Web parity (teacher/students): alongside the roster we read the enrollment
  // entries so the roster shows how each learner reached this class (district vs
  // parent invite). Surface a one-line source breakdown on the roster view.
  const roster = useData<TeacherRosterEntry[]>(() => api.listTeacherRoster(), [], []);
  // W4-only read: unread family messages feed the primary-action ladder and the
  // priority inbox (web TeacherHomeV2 performs the same read).
  const convos = useData<Conversation[]>(() => (HOME_W4 ? api.listConversations() : present<Conversation[]>([])), [], []);
  const rosterView = screen === "students";
  const sourceCounts = (roster.data ?? []).reduce<Record<string, number>>((acc, e) => {
    acc[e.source] = (acc[e.source] ?? 0) + 1;
    return acc;
  }, {});
  const sourceLabel: Record<string, string> = { classroom: t("sourceDistrict"), parent_invite: t("sourceParentInvite"), both: t("sourceDistrictParent") };
  const rosterSummary = Object.entries(sourceCounts).map(([src, n]) => `${n} ${sourceLabel[src] ?? src}`).join(" · ");
  const open = (st: RosterStudent) => { setDetail({ kind: "learner", id: st.id, title: st.name }); setScreen("learner-detail"); };

  if (HOME_W4 && !rosterView) {
    // Known flag kinds render the catalog translation; unknown kinds fall back
    // to the server-provided tag/note (same rule as web TeacherHomeV2).
    const flagCopy = (flag: NonNullable<RosterStudent["flag"]>) => {
      const known = flag.kind === "not_started" || flag.kind === "low_mastery";
      return known
        ? { tag: th(`flags.${flag.kind}.tag`), note: th(`flags.${flag.kind}.note`) }
        : { tag: flag.tag, note: flag.note };
    };

    const header = (
      <HomeContextHeader
        greeting={t("welcomeBack")}
        // Freshness only reflects the roster read: fresh on success,
        // unavailable on failure — never a badge beside data that isn't there.
        // No class switcher: no multi-class read exists (one context only).
        freshness={
          students.status === "success"
            ? { justNow: true }
            : students.status === "error"
              ? { unavailable: true }
              : undefined
        }
      />
    );

    if (students.status === "loading") {
      return (
        <View>
          {header}
          <HomeSkeleton />
        </View>
      );
    }

    const list = students.data ?? [];
    const flagged = list.filter((st) => st.flag);
    const warn = flagged.filter((st) => st.flag!.tone === "warn");
    const unread = (convos.data ?? []).filter((c) => c.unread > 0 && !c.archived);
    const iepCount = list.filter((st) => st.hasIep).length;

    const primaryKind = resolveTeacherPrimary({
      rosterError: students.status === "error",
      // G3a: no grading/review-queue read exists yet — the reviewQueue rung
      // stays dormant rather than fabricating a count.
      reviewQueueCount: 0,
      supportIntervention: warn.length > 0,
      unreadFamilyMessages: unread.length > 0,
      // G5c: no class-schedule/assignments-due read exists — classStartingSoon
      // cannot fire, and there is deliberately NO "Today's teaching" section.
      classStartingSoon: false,
    });

    if (primaryKind === "rosterError") {
      // The roster is the page-critical read: an honest retry card, never
      // empty KPI or roster shells rendered from a failure.
      return (
        <View>
          {header}
          <PrimaryActionCard icon="⚠️" title={th("errorTitle")} ctaLabel={hc("tryAgain")} onAct={students.reload} />
        </View>
      );
    }

    if (list.length === 0) {
      // No-class guidance (board 1i): header + ONE guidance card.
      return (
        <View>
          {header}
          <Card>
            <Text style={s.guideTitle}>{t("noClassTitle")}</Text>
            <Text style={s.guideBody}>{t("noClassBody")}</Text>
          </Card>
        </View>
      );
    }

    let primary: React.ReactNode;
    if (primaryKind === "supportIntervention" && warn[0]) {
      const stu = warn[0];
      const { tag, note } = flagCopy(stu.flag!);
      primary = (
        <PrimaryActionCard
          icon="⚠️"
          title={`${stu.name} · ${tag}`}
          why={note}
          ctaLabel={t("supportCta")}
          onAct={() => navigate("students")}
        />
      );
    } else if (primaryKind === "familyMessage" && unread[0]) {
      primary = (
        <PrimaryActionCard
          icon="💬"
          title={t("messageTitle", { name: unread[0].name })}
          why={unread[0].preview}
          ctaLabel={t("messageCta")}
          onAct={() => navigate("messages")}
        />
      );
    } else {
      primary = (
        <PrimaryActionCard
          icon="🧭"
          title={t("snapshotTitle")}
          why={t("snapshotWhy")}
          ctaLabel={t("snapshotCta")}
          onAct={() => navigate("students")}
        />
      );
    }

    // L2 — real task sources only; anything promoted to L1 is not repeated.
    const promotedStudentId = primaryKind === "supportIntervention" ? warn[0]?.id : undefined;
    const promotedConvoId = primaryKind === "familyMessage" ? unread[0]?.id : undefined;
    const tasks: HomeTask[] = [
      ...flagged
        .filter((st) => st.id !== promotedStudentId && st.flag!.tone !== "ok")
        .map((st): HomeTask => {
          const { tag, note } = flagCopy(st.flag!);
          return {
            id: `flag:${st.id}`,
            category: "intervention",
            icon: st.flag!.tone === "warn" ? "⚠️" : "👀",
            title: `${st.name} · ${tag}`,
            // Freshness only when the server actually provided a label.
            context: st.lastActive ? `${note} · ${st.lastActive}` : note,
            actionLabel: t("inboxOpen"),
            screen: "students",
          };
        }),
      ...unread
        .filter((c) => c.id !== promotedConvoId)
        .map((c): HomeTask => ({
          id: `msg:${c.id}`,
          category: "communication",
          icon: "💬",
          title: t("messageTitle", { name: c.name }),
          context: c.preview,
          actionLabel: t("inboxReply"),
          screen: "messages",
        })),
    ];

    return (
      <View>
        {header}
        {primary}
        <HomeMobileSection>
          <PriorityInbox
            tasks={tasks}
            visibleCount={2}
            onOpenTask={(task) => { if (task.screen) navigate(task.screen); }}
            onOpenAll={() => navigate("students")}
          />
        </HomeMobileSection>
        {/* Class snapshot: one line of real counts from the roster read only
            (students + IEP workload) with the IEP workspace link. */}
        <HomeMobileSection>
          <Card>
            <View style={s.snapRow}>
              <Text style={s.snapLine} numberOfLines={2}>
                🧑‍🏫 {t("snapshotStudents", { count: list.length })} · 📋 {t("snapshotIeps", { count: iepCount })}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t("iepLink")} onPress={() => navigate("iep")} hitSlop={8}>
                <Text style={s.snapLink}>{t("iepLink")} →</Text>
              </Pressable>
            </View>
          </Card>
        </HomeMobileSection>
        {/* G5c: no class-schedule read exists — a "Today's teaching" section
            would be fabricated, so it does not exist here. */}
      </View>
    );
  }

  return (
    <View>
      <Text style={s.title}>{rosterView ? t("myClass") : t("welcomeBack")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {rosterView && rosterSummary ? <Text style={s.strip}>{rosterSummary}</Text> : null}
      {rosterView ? (
        <View style={{ marginBottom: 14 }}>
          <GradientButton label={t("addLearner")} icon="students" onPress={() => setScreen("provision")} />
        </View>
      ) : null}
      {!rosterView ? <DataState<Kpi[]> r={kpis} isEmpty={(d) => !d || d.length === 0}>{(k) => <KpiStrip kpis={k} />}</DataState> : null}
      <DataState<RosterStudent[]> r={students} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <RosterList students={list} onOpen={open} />}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  strip: { fontSize: 12.5, color: C.primary, fontWeight: "700", marginTop: -8, marginBottom: 12 },
  // W4 recomposition (board 1i)
  guideTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink },
  guideBody: { fontSize: 13, color: C.muted, marginTop: 4, lineHeight: 19, fontFamily: FONT.adultRegular },
  snapRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  snapLine: { flex: 1, minWidth: 0, fontFamily: FONT.adultBold, fontSize: 13, color: C.ink },
  snapLink: { fontFamily: FONT.adultExtraBold, fontSize: 12.5, color: C.primary },
});
