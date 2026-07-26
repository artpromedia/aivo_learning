import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, RADIUS, shadow, ART } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, LearnerEngagement, MasteryMap } from "@mobile/shared";
import type { ActivityEvent, Conversation, HomeworkAssignment, Session, Report, IEP } from "@/lib/contracts/types";
import type { NotificationPreferences } from "@/lib/api";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { Card } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import { Skeleton } from "@mobile/components/StateKit";
import { getCaregiverEffective, hasPermission, listCaregiverLearners, type CaregiverLearnerRef } from "@mobile/caregiverScope";
import type { EffectivePermissionResult } from "@/lib/contracts/learner-permissions";
import type { Result } from "@/lib/contracts/types";
import { homeWaveEnabled } from "@mobile/homeFlags";
import {
  AccessRestrictedState,
  HomeContextHeader,
  HomeSectionHeader,
  HomeSkeleton,
  PartialDataState,
  PrimaryActionCard,
} from "@mobile/components/home/HomeKit";
import { isOpenHomework, resolveCaregiverPrimary } from "@/components/home/contract";

/** Role Home Framework wave 5 (board 1k). Build-time constant: Expo inlines
 *  the env read, so branching on it can never change hook order at runtime. */
const HOME_W5 = homeWaveEnabled("w5");

/** Local calendar-day check for the "shared update today" ladder input (same
 *  client-side comparison web CaregiverHomeV2 performs). */
const isToday = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
};

/** The cheer buttons. `key` resolves the caregiver-facing label AND the message
 *  body that is sent, so the family receives it in the caregiver's language
 *  rather than the English literal this used to hardcode. */
const CHEERS = [
  { key: "cheerGreatJob", bg: C.warnWashAmber },
  { key: "cheerKeepGoing", bg: ART.indigo100 },
  { key: "cheerSoProud", bg: ART.pink100 },
  { key: "cheerLoveYou", bg: C.dangerWashStrong },
];

const activityIcon = (kind: ActivityEvent["kind"]) =>
  kind === "lesson" ? "Book" :
  kind === "mastery" ? "Star" :
  kind === "message" ? "Msg" :
  kind === "streak" ? "Run" :
  kind === "iep" ? "IEP" :
  "AI";

import { CaregiverIepAdvisory } from "@mobile/screens/CaregiverIepAdvisory";

export function CaregiverHome({ tablet }: { tablet?: boolean }) {
  const tc = useTranslations("common");
  const tx = useTranslations("mobile.caregiverExtras");
  const t = useTranslations("mobile.pages.caregiverHome");
  // Shared web catalog keys (caregiver.home.*) — e.g. the no-thread cheer copy.
  const tch = useTranslations("caregiver.home");
  const { navigate } = useApp();
  const caregiverId = useSessionUserId();
  // CGV-01: a caregiver's learners come from their ACCEPTED access grants —
  // the same resolver web's CaregiverScope uses — never from a parent-style
  // roster read. The grant list is re-fetched on every mount, so a revoked or
  // suspended grant disappears at the next read (no client-cached authority).
  const grantRefs = useData<CaregiverLearnerRef[]>(() => listCaregiverLearners(), [caregiverId], []);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const list = grantRefs.data ?? [];
  // Canonical selection policy (same as useGuardianLearners): an explicit
  // choice wins; a SINGLE grant auto-selects; MULTIPLE grants with no explicit
  // choice select NOTHING — the switcher above the fold forces a deliberate
  // pick, so no cross-learner read is ever implicit (PR3-P1-07). An empty
  // grant list renders the honest ask-the-family empty state below.
  const learnerId = activeId ?? (list.length === 1 ? list[0].learnerId : null);
  const mustChoose = !activeId && list.length > 1;
  // CGV-03: per-learner sections render only what this caregiver's grants
  // allow — the same permission keys web's PermissionGuarded checks.
  const effective = useData<EffectivePermissionResult | null>(
    () => (learnerId ? getCaregiverEffective(learnerId) : Promise.resolve({ status: "success" as const, data: null })),
    [learnerId],
    null,
  );
  const can = (key: string) => hasPermission(effective.data ?? undefined, key);
  const withLearner = <T,>(fetcher: (id: string) => Promise<Result<T>>, empty: T) =>
    learnerId ? fetcher(learnerId) : Promise.resolve({ status: "success" as const, data: empty });
  const learner = useData<Learner | undefined>(() => withLearner((id) => api.getLearner(id), undefined), [learnerId], undefined);
  const engagement = useData<LearnerEngagement>(() => withLearner((id) => api.getLearnerEngagement(id), undefined as never), [learnerId], undefined as never);
  const mastery = useData<MasteryMap>(() => withLearner((id) => api.getMasteryMap(id), undefined as never), [learnerId], undefined as never);
  const activity = useData<ActivityEvent[]>(() => withLearner((id) => api.getActivityFeed(id), []), [learnerId], []);
  const conversations = useData<Conversation[]>(() => api.listConversations(), [], []);
  // Care-team parity with web /caregiver: the same homework / sessions / reports
  // / IEP reads the web learner page shows, surfaced as compact summaries here.
  const homework = useData<HomeworkAssignment[]>(() => withLearner((id) => api.listHomework(id), []), [learnerId], []);
  const sessions = useData<Session[]>(() => withLearner((id) => api.listSessions(id), []), [learnerId], []);
  const reports = useData<Report[]>(() => withLearner((id) => api.listReports(id), []), [learnerId], []);
  const iep = useData<IEP>(() => withLearner((id) => api.getIEPForLearner(id), undefined as never), [learnerId], undefined as never);
  const notifPrefs = useData<NotificationPreferences>(() => api.getNotificationPreferences(caregiverId), [caregiverId], undefined as never);
  const [sent, setSent] = React.useState<Set<string>>(new Set());
  const [banner, setBanner] = React.useState<string | null>(null);
  const timers = React.useRef<ReturnType<typeof setTimeout>[]>([]);

  React.useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  const name = learner.data?.firstName ?? tc("aLearner");
  const e = engagement.data;
  const kpis = [
    { label: "Day streak", value: String(e?.currentStreakDays ?? 0), color: C.primary },
    { label: "Lessons today", value: String(e?.lessonsToday ?? 0), color: C.teal },
    { label: "Stars earned", value: String(e?.stars ?? 0), color: C.amber },
    { label: "Reading mastery", value: `${mastery.data?.overallPct ?? 0}%`, color: C.blue },
  ];

  const cheer = async (label: string) => {
    if (sent.has(label)) return;
    const firstThread = conversations.data?.[0];
    if (!firstThread) {
      // Localized via the SAME catalog key web's cheer flow uses — this used
      // to be a hardcoded English literal.
      setBanner(tch("cheerNoThread"));
      return;
    }
    const res = await api.sendMessage(firstThread.id, label);
    if (res.status === "success") {
      setSent((s) => new Set(s).add(label));
      setBanner(t("sentBanner", { label, name }));
      timers.current.push(setTimeout(() => setSent((s) => { const n = new Set(s); n.delete(label); return n; }), 2000));
    } else {
      setBanner(res.error?.message ?? t("sendFailed"));
    }
  };

  if (HOME_W5) {
    // Board 1k: a permission-aware SUPPORT view, not a smaller parent
    // dashboard. The grant policy above is untouched: explicit pick when >1
    // grant, no learner-scoped read before the pick (withLearner guard).
    const canProgress = can("caregiver.progress.view");
    const canAssignments = can("caregiver.assignments.view");
    const canSchedule = can("caregiver.schedule.view");
    const canReports = can("caregiver.reports.view");
    const canMessage = can("caregiver.message.teacher") || can("caregiver.message.therapist");
    const permsReady = effective.status === "success" && !!effective.data;

    const scopeLabels = [
      canProgress ? t("scope.progress") : null,
      canAssignments ? t("scope.assignments") : null,
      canSchedule ? t("scope.schedule") : null,
      canReports ? t("scope.reports") : null,
    ].filter((v): v is string => v !== null);

    // "Today's shared assignment to support" (doc 08): only OPEN assignments
    // created today drive the rung — never COMPLETED/FAILED or last week's.
    const hwList = (homework.data ?? []).filter(
      (a) => isOpenHomework(a.status) && isToday(a.createdAt),
    );
    const nextSession = (sessions.data ?? [])
      .filter((ss) => new Date(ss.startsAt).getTime() >= Date.now())
      .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0];
    const todaysUpdate = (activity.data ?? []).find((u) => isToday(u.occurredAt));

    const primaryKind = resolveCaregiverPrimary({
      // G2d: observation requests are not on the wire yet — this rung stays
      // honestly unreachable rather than fabricating a task.
      observationRequested: false,
      sharedAssignmentToday: canAssignments && hwList.length > 0,
      upcomingSession: canSchedule && !!nextSession,
      unreadSharedUpdate: canProgress && !!todaysUpdate,
    });

    const primary =
      primaryKind === "sharedAssignment" && hwList[0] ? (
        <PrimaryActionCard
          icon="📚"
          title={t("primaryAssignmentTitle", { name })}
          why={`${hwList[0].subject} · ${t("primaryAssignmentWhy", { count: hwList.length })}`}
          ctaLabel={t("primaryAssignmentCta")}
          onAct={() => navigate("assignments")}
        />
      ) : primaryKind === "upcomingSession" && nextSession ? (
        <PrimaryActionCard
          icon="🗣️"
          title={nextSession.title}
          why={new Date(nextSession.startsAt).toLocaleString()}
          ctaLabel={t("primarySessionCta")}
          onAct={() => navigate("sessions")}
        />
      ) : primaryKind === "sharedUpdate" && todaysUpdate ? (
        <PrimaryActionCard
          icon="📖"
          title={t("primaryUpdateTitle", { name })}
          why={todaysUpdate.text}
          ctaLabel={t("primaryUpdateCta")}
          onAct={() => navigate("progress")}
        />
      ) : (
        <PrimaryActionCard
          icon="💛"
          title={t("primaryCheerTitle", { name })}
          why={t("primaryCheerWhy")}
          ctaLabel={t("primaryCheerCta")}
          onAct={() => navigate("messages")}
        />
      );

    return (
      <View>
        <HomeContextHeader greeting={t("hi")} />

        {/* Grant chips: the existing explicit-pick mechanism (PR3-P1-07). */}
        {list.length > 1 ? (
          <View style={s.switchRow} accessibilityRole="tablist">
            {list.map((l) => (
              <LearnerChip
                key={l.learnerId}
                learnerId={l.learnerId}
                active={l.learnerId === learnerId}
                onPress={() => setActiveId(l.learnerId)}
              />
            ))}
          </View>
        ) : null}

        {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>{banner}</Text></View> : null}

        {/* No ACCEPTED grants → the honest ask-the-family state. */}
        {grantRefs.status === "success" && list.length === 0 ? (
          <Card style={{ marginTop: 4 }}>
            <Text style={s.cardHead}>{tx("noneSharedTitle")}</Text>
            <Text style={s.cardSub}>{tx("noneSharedBody")}</Text>
          </Card>
        ) : null}

        {/* Multiple grants, none chosen: force the explicit pick — nothing
            learner-scoped mounts until the caregiver selects. */}
        {mustChoose ? (
          <Card style={{ marginTop: 4 }}>
            <Text style={s.cardHead}>{tx("chooseLearnerTitle")}</Text>
            <Text style={s.cardSub}>{tx("chooseLearnerBody")}</Text>
          </Card>
        ) : null}

        {grantRefs.status === "loading" || (learnerId && effective.status === "loading") ? <HomeSkeleton /> : null}

        {/* The effective-permission read failed: an honest degraded state with
            retry — never a guessed scope and never silently empty. */}
        {learnerId && effective.status === "error" ? (
          <PartialDataState message={t("accessUnavailable")} onRetry={effective.reload} />
        ) : null}

        {learnerId && permsReady ? (
          <>
            {/* Scope chip (audit C1): ONE quiet pill naming what IS shared,
                built from the REAL granted keys — the permanent amber banner
                is gone (this screen models no suspended/revoked state; a
                revoked grant simply disappears from the grant list). */}
            {scopeLabels.length > 0 ? (
              <View style={s.scopeChip} accessibilityRole="text">
                <Text style={s.scopeChipText}>🛡 {t("scope.summary", { list: scopeLabels.join(" · ") })}</Text>
              </View>
            ) : null}

            {primary}

            {/* Week summary — narrative from REAL engagement fields only.
                Replaces the legacy zero-defaulted KPI grid (audit C2): a
                failed read degrades in place, never renders `?? 0`. */}
            {canProgress ? (
              <Card style={{ marginTop: 14 }}>
                <HomeSectionHeader title={t("weekTitle")} />
                {engagement.status === "loading" ? (
                  <Skeleton lines={2} card={false} />
                ) : engagement.status === "success" && e ? (
                  <Text style={s.weekNarrative}>
                    {t("weekNarrative", { name, days: e.week.filter((d) => d.active).length })}
                  </Text>
                ) : (
                  <PartialDataState message={t("weekUnavailable")} onRetry={engagement.reload} />
                )}
              </Card>
            ) : null}

            {/* Upcoming session row — only when permitted, one exists, and it
                was not already promoted to L1. */}
            {canSchedule && nextSession && primaryKind !== "upcomingSession" ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${nextSession.title} — ${new Date(nextSession.startsAt).toLocaleString()}`}
                onPress={() => navigate("sessions")}
                style={({ pressed }) => [s.upcomingRow, pressed && { opacity: 0.9 }]}
              >
                <Text style={s.upcomingText} numberOfLines={1}>
                  🗣️ {nextSession.title} — {new Date(nextSession.startsAt).toLocaleString()}
                </Text>
              </Pressable>
            ) : null}

            {/* Cheers: exactly TWO chips on the recomposed home; same real
                send mechanics (listConversations → sendMessage). */}
            {canMessage ? (
              <Card style={{ marginTop: 14 }}>
                <Text style={s.cardHead}>{t("sendEncouragement")}</Text>
                <Text style={s.cardSub}>{t("encouragementSub")}</Text>
                <View style={s.cheers}>
                  {CHEERS.slice(0, 2).map((c) => {
                    const label = t(c.key);
                    const isSent = sent.has(label);
                    return (
                      <Pressable
                        key={c.key}
                        onPress={() => void cheer(label)}
                        disabled={isSent}
                        style={[s.cheer, { backgroundColor: c.bg }, isSent && s.cheerSent]}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: isSent }}
                        accessibilityLabel={isSent ? t("cheerSentA11y", { label }) : t("cheerSendA11y", { label })}
                      >
                        <Text style={s.cheerText}>{isSent ? t("sent") : label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </Card>
            ) : null}

            {/* Restricted modules are ABSENT (board 1m) — at most this ONE
                consolidated row, which never enumerates what is hidden. */}
            {!(canProgress && canAssignments && canSchedule && canReports) ? (
              <View style={{ marginTop: 14 }}>
                <AccessRestrictedState message={t("restrictedMessage")} detail={t("restrictedDetail")} />
              </View>
            ) : null}
          </>
        ) : null}
        {/* The recomposed home is a short stack: reports, IEP goals, the
            notifications note and the full activity feed live in their tabs /
            More — not here. The IEP advisory composer stays on the IEP
            surfaces (observation requests themselves are G2d — not on the
            wire yet). */}
      </View>
    );
  }

  return (
    <View>
      <LinearGradient colors={[C.warnWashPeach, C.primaryWash9]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
        <Text style={s.hi}>{t("hi")}</Text>
        <Text style={s.heroTitle}>{t("heroTitle", { name })}</Text>
        <Text style={s.heroSub}>{t("heroSub", { name })}</Text>
      </LinearGradient>

      {list.length > 1 ? (
        <View style={s.switchRow} accessibilityRole="tablist">
          {list.map((l) => (
            <LearnerChip
              key={l.learnerId}
              learnerId={l.learnerId}
              active={l.learnerId === learnerId}
              onPress={() => setActiveId(l.learnerId)}
            />
          ))}
        </View>
      ) : null}

      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>{banner}</Text></View> : null}

      {/* ADR 0010: advisory IEP participation — observation composer +
          acknowledge (explicitly NOT approval/consent; no such controls exist
          for the caregiver role). */}
      {learnerId ? <CaregiverIepAdvisory learnerId={learnerId} /> : null}

      {/* No ACCEPTED grants → no learner and no fabricated one: the honest
          state tells the caregiver how access actually works. */}
      {grantRefs.status === "success" && list.length === 0 ? (
        <Card style={{ marginTop: 4 }}>
          <Text style={s.cardHead}>{tx("noneSharedTitle")}</Text>
          <Text style={s.cardSub}>{tx("noneSharedBody")}</Text>
        </Card>
      ) : null}

      {/* Multiple grants, none chosen: force the explicit pick — the per-
          learner sections below stay empty until the caregiver selects. */}
      {mustChoose ? (
        <Card style={{ marginTop: 4 }}>
          <Text style={s.cardHead}>{tx("chooseLearnerTitle")}</Text>
          <Text style={s.cardSub}>{tx("chooseLearnerBody")}</Text>
        </Card>
      ) : null}

      {/* CGV-03: every per-learner section is gated on the caregiver's REAL
          effective permissions for the ACTIVE learner — same keys as web's
          PermissionGuarded. An un-granted section is absent, not greyed. */}
      {learnerId && can("caregiver.progress.view") ? (
        <>
          <Text style={s.section}>{t("atAGlance", { name })}</Text>
          <View style={s.kpiRow}>
            {kpis.map((k) => (
              <View key={k.label} style={[s.kpi, tablet && { flexBasis: "22%" }]}>
                <Text style={s.kpiLabel}>{k.label}</Text>
                <Text style={[s.kpiValue, { color: k.color }]}>{k.value}</Text>
              </View>
            ))}
          </View>

          <Card style={{ marginTop: 14 }}>
            <View style={s.liveHead}>
              <Text style={s.cardHead}>{t("liveUpdates")}</Text>
              <View style={s.liveDot}><View style={s.dot} /><Text style={s.liveText}>{t("live")}</Text></View>
            </View>
            {(activity.data ?? []).slice(0, 5).map((u, i, rows) => (
              <View key={u.id} style={[s.update, i < rows.length - 1 && s.divider]}>
                <View style={s.activityIcon}><Text style={s.activityIconText}>{activityIcon(u.kind)}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.updateText}>{u.text}</Text>
                  <Text style={s.updateWhen}>{new Date(u.occurredAt).toLocaleString()}</Text>
                </View>
              </View>
            ))}
            {activity.status === "success" && !(activity.data ?? []).length ? <Text style={s.updateWhen}>{t("noActivity")}</Text> : null}
          </Card>
        </>
      ) : null}

      {learnerId && can("caregiver.assignments.view") ? (
      <Card style={{ marginTop: 14 }}>
        <Text style={s.cardHead}>{t("homework")}</Text>
        {(homework.data ?? []).length === 0 ? (
          <Text style={s.updateWhen}>{t("noHomework")}</Text>
        ) : (homework.data ?? []).slice(0, 3).map((h, i, l) => (
          <View key={h.id} style={[s.update, i < l.length - 1 && s.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={s.updateText}>{h.subject}</Text>
              <Text style={s.updateWhen}>{t("homeworkStatus", { count: h.problemCount, status: h.status })}</Text>
            </View>
          </View>
        ))}
      </Card>
      ) : null}

      {learnerId && can("caregiver.schedule.view") ? (
      <Card style={{ marginTop: 14 }}>
        <Text style={s.cardHead}>{t("upcomingSessions")}</Text>
        {(sessions.data ?? []).length === 0 ? (
          <Text style={s.updateWhen}>{t("noSessions")}</Text>
        ) : (sessions.data ?? []).slice(0, 3).map((ss, i, l) => (
          <View key={ss.id} style={[s.update, i < l.length - 1 && s.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={s.updateText}>{ss.title}</Text>
              <Text style={s.updateWhen}>{new Date(ss.startsAt).toLocaleString()}</Text>
            </View>
          </View>
        ))}
      </Card>
      ) : null}

      {learnerId && can("caregiver.goals.view") ? (
      <Card style={{ marginTop: 14 }}>
        <Text style={s.cardHead}>{t("iepGoals")}</Text>
        {iep.data && iep.data.goals.length ? (
          <>
            <Text style={s.updateText}>
              {t("goalsOnTrack", { onTrack: iep.data.goals.filter((g) => g.status === "on_track").length, total: iep.data.goals.length })}
            </Text>
            {iep.data.goals.slice(0, 2).map((g) => (
              <View key={g.id} style={s.update}>
                <View style={{ flex: 1 }}>
                  <Text style={s.updateText}>{g.title}</Text>
                  <Text style={s.updateWhen}>{g.progressPct}% · {g.status.replace("_", " ")}</Text>
                </View>
              </View>
            ))}
          </>
        ) : (
          <Text style={s.updateWhen}>{t("noIep")}</Text>
        )}
      </Card>
      ) : null}

      {learnerId && can("caregiver.reports.view") ? (
      <Card style={{ marginTop: 14 }}>
        <Text style={s.cardHead}>{t("reports")}</Text>
        {(reports.data ?? []).length === 0 ? (
          <Text style={s.updateWhen}>{t("noReports")}</Text>
        ) : (reports.data ?? []).slice(0, 3).map((rp, i, l) => (
          <View key={rp.id} style={[s.update, i < l.length - 1 && s.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={s.updateText}>{rp.title}</Text>
              <Text style={s.updateWhen}>{rp.type} · {new Date(rp.generatedAt).toLocaleDateString()}</Text>
            </View>
          </View>
        ))}
        {notifPrefs.data ? (
          <Text style={[s.updateWhen, { marginTop: 8 }]}>
            {notifPrefs.data.email?.enabled ? t("notificationsOn") : t("notificationsOff")}
          </Text>
        ) : null}
      </Card>
      ) : null}

      {learnerId && (can("caregiver.message.teacher") || can("caregiver.message.therapist")) ? (
      <Card style={{ marginTop: 14 }}>
        <Text style={s.cardHead}>{t("sendEncouragement")}</Text>
        <Text style={s.cardSub}>{t("encouragementSub")}</Text>
        <View style={s.cheers}>
          {CHEERS.map((c) => {
            const label = t(c.key);
            const isSent = sent.has(label);
            return (
              <Pressable
                key={c.key}
                onPress={() => void cheer(label)}
                disabled={isSent}
                style={[s.cheer, { backgroundColor: c.bg }, isSent && s.cheerSent]}
                accessibilityRole="button"
                accessibilityState={{ disabled: isSent }}
                accessibilityLabel={isSent ? t("cheerSentA11y", { label }) : t("cheerSendA11y", { label })}
              >
                <Text style={s.cheerText}>{isSent ? t("sent") : label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>
      ) : null}

      <View style={s.note}>
        <Text style={s.noteText}>{tx("accessNote")}</Text>
      </View>
    </View>
  );
}

/** Learner-switch chip that resolves its own display name (grants carry only
 *  ids; the name read is re-authorized server-side like every learner read). */
function LearnerChip({ learnerId, active, onPress }: { learnerId: string; active: boolean; onPress: () => void }) {
  const tc = useTranslations("common");
  const learner = useData<Learner | undefined>(() => api.getLearner(learnerId), [learnerId], undefined);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={[s.switchChip, active && s.switchChipActive]}
    >
      <Text style={[s.switchChipText, active && s.switchChipTextActive]}>
        {learner.data?.firstName ?? tc("aLearner")}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  hero: { borderRadius: RADIUS.card, padding: 20, marginBottom: 14 },
  hi: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15, color: C.ink2 },
  heroTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.ink, marginTop: 4 },
  heroSub: { fontSize: 13.5, color: C.muted, marginTop: 6, lineHeight: 19, fontFamily: FONT.adultRegular },
  switchRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  switchChip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  switchChipActive: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  switchChipText: { fontWeight: "800", fontSize: 13, color: C.muted },
  switchChipTextActive: { color: C.primary },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  section: { fontSize: 11, fontWeight: "800", color: C.slateMutedLight, letterSpacing: 0.8, marginBottom: 10 },
  kpiRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { flexGrow: 1, flexBasis: "47%", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 14, ...shadow(2) },
  kpiLabel: { fontSize: 11.5, fontWeight: "800", color: C.muted },
  kpiValue: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, marginTop: 3 },
  cardHead: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink },
  cardSub: { fontSize: 13, color: C.muted, marginTop: 2, marginBottom: 10, fontFamily: FONT.adultRegular },
  liveHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  liveDot: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.teal },
  liveText: { fontSize: 12, fontWeight: "800", color: C.teal },
  update: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 11 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  activityIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  activityIconText: { color: C.primary, fontSize: 10.5, fontWeight: "900" },
  updateText: { fontSize: 14, color: C.ink2, fontWeight: "700" },
  updateWhen: { fontSize: 11.5, color: C.muted, marginTop: 1 },
  cheers: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cheer: { flexGrow: 1, flexBasis: "45%", alignItems: "center", justifyContent: "center", borderRadius: RADIUS.md, paddingVertical: 14 },
  cheerSent: { opacity: 0.65 },
  cheerText: { fontWeight: "800", fontSize: 14, color: C.ink2 },
  note: { backgroundColor: C.warnWashPeach, borderRadius: RADIUS.md, padding: 13, marginTop: 16 },
  noteText: { fontSize: 12.5, color: C.warnInk, fontWeight: "600", lineHeight: 18 },
  // W5 recomposition (board 1k)
  scopeChip: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8, marginBottom: 12 },
  scopeChipText: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.ink2 },
  weekNarrative: { fontFamily: FONT.adultRegular, fontSize: 13.5, color: C.ink2, lineHeight: 19 },
  upcomingRow: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: 12, marginTop: 14, minHeight: 48, justifyContent: "center" },
  upcomingText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.ink },
});
