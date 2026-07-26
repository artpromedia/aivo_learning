import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, LearnerUsageInfo, LearnerEntitlementSnapshot, Session, Conversation } from "@mobile/shared";
import type { Recommendation } from "@/lib/contracts/types";
import type { BrainTask, TaskCenter } from "@/lib/api/main-brain";
import { listAdaptationExplainability, type AdaptationExplainabilityEvent } from "@/lib/api/adaptive-learning";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import type { DetailRef } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations, type TFn } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { Avatar, Tag, Card } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { LearnerSwitcher } from "@mobile/components/LearnerPicker";
import { homeWaveEnabled } from "@mobile/homeFlags";
import {
  CompactEmptyState,
  HomeContextHeader,
  HomeMobileSection,
  HomeSectionHeader,
  HomeSkeleton,
  MetricChipRow,
  PartialDataState,
  PrimaryActionCard,
  PriorityInbox,
  type MetricChipData,
} from "@mobile/components/home/HomeKit";
import {
  isOpenHomework,
  resolveParentPrimary,
  type HomeTask,
  type ParentPrimaryKind,
} from "@/components/home/contract";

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
 *
 * Role Home Framework W2 (board 1g, docs 03/04): behind `homeWaveEnabled("w2")`
 * the HOME view recomposes into the ladder home — context header → L1
 * PrimaryActionCard (doc-04 ladder via the shared resolver) → L2 PriorityInbox
 * → Today chips → insight. The roster view (`screen === "learners"`, the
 * Learners tab) and the entire flag-off path keep the legacy composition —
 * rollback is a build with the flag unset.
 */

/* A brain task that still needs the parent (task-center statuses). */
const OPEN_TASK_STATUSES = new Set(["pending", "delivered", "failed", "read"]);
const openBrainTasks = (tasks: BrainTask[] | null | undefined): BrainTask[] =>
  (tasks ?? []).filter((task) => OPEN_TASK_STATUSES.has(task.status));

const W2 = homeWaveEnabled("w2");

export function ParentHome({ tablet }: { tablet?: boolean }) {
  const { currentUser, screen, setScreen, setDetail, navigate } = useApp();
  const t = useTranslations("mobile.pages.parentHome");
  const tp = useTranslations("parent.home");
  const th = useTranslations("home.common");
  const tf = useTranslations("home.freshness");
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
  const recs = useData<Recommendation[]>(
    () => (activeLearnerId ? (api.listRecommendations(activeLearnerId) as any) : present<Recommendation[]>([])),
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

  // ── W2 reads (ParentHomeV2 parity; gated so the legacy build issues no new
  // fetches). All keyed to the resolved activeLearnerId like everything above.
  const brainTasks = useData<TaskCenter | null>(
    () => (W2 && activeLearnerId ? api.listBrainTasks("active") : present<TaskCenter | null>(null)),
    [activeLearnerId],
    null,
  );
  const sessions = useData<Session[]>(
    () => (W2 && activeLearnerId ? api.listSessions(activeLearnerId) : present<Session[]>([])),
    [activeLearnerId],
    [],
  );
  const convos = useData<Conversation[]>(
    () => (W2 && activeLearnerId ? api.listConversations() : present<Conversation[]>([])),
    [activeLearnerId],
    [],
  );
  const insight = useData<AdaptationExplainabilityEvent[]>(
    () =>
      W2 && activeLearnerId
        ? listAdaptationExplainability(activeLearnerId)
        : present<AdaptationExplainabilityEvent[]>([]),
    [activeLearnerId],
    [],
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

  // ── W2 home composition (board 1g) ────────────────────────────────────────
  if (W2 && !rosterView) {
    const greeting = t("greeting", { name: currentUser?.firstName ?? t("there") });
    const switcher = <LearnerSwitcher list={list} activeId={activeLearnerId} onPick={setActiveLearnerId} />;

    // Roster still resolving — structure-true skeleton under the one greeting.
    if (r.status === "loading") {
      return (
        <View>
          <HomeContextHeader greeting={greeting} />
          <HomeSkeleton />
        </View>
      );
    }

    if (active) {
      const activeDetail: DetailRef = {
        kind: "learner",
        id: active.id,
        title: `${active.firstName} ${active.lastName}`,
      };
      const name = active.firstName;

      // First-run (board 1b): the baseline card IS the home — no zeros, no
      // stats, one quiet line where the story will grow.
      if (active.status === "setup_needed") {
        return (
          <View>
            <HomeContextHeader greeting={greeting} switcher={switcher} />
            <PrimaryActionCard
              icon="🌱"
              eyebrow={tp("firstRun.eyebrow")}
              title={tp("firstRun.title", { name })}
              why={tp("firstRun.body", { name })}
              ctaLabel={tp("firstRun.startBaseline")}
              onAct={() => navigate("onboarding", { detail: activeDetail })}
              reassurance={tp("firstRun.stepBaselineWhy")}
            />
            <HomeMobileSection>
              <CompactEmptyState icon="🌱" message={tp("story.noActivity", { name })} />
            </HomeMobileSection>
          </View>
        );
      }

      // Only the composite dashboard read gates the skeleton (web parity);
      // everything else degrades module-level.
      if (dash.status === "loading") {
        return (
          <View>
            <HomeContextHeader greeting={greeting} switcher={switcher} />
            <HomeSkeleton />
          </View>
        );
      }

      const dashFailed = dash.status === "error";
      const engagement = dashFailed ? undefined : (dash.data as any)?.engagement;
      const runs: { status: string; title: string }[] = dashFailed ? [] : ((dash.data as any)?.lessonRuns ?? []);

      // Invariant 3: the task-center feed is account-wide — only this
      // learner's tasks (or truly learner-less account tasks) may drive the
      // active learner's home (same filter as web ParentHomeV2).
      const openTasks = openBrainTasks(brainTasks.data?.tasks).filter((task) => {
        const owner = task.learnerId ?? task.deepLink?.learnerId ?? null;
        return owner === null || owner === activeLearnerId;
      });
      const brainReviewTask = openTasks.find((task) => task.kind === "brain_review");
      const profileAckTask = openTasks.find((task) => task.kind === "profile_change");
      const pendingRecs = (recs.data ?? []).filter((rec) => rec.status === "pending");
      const upcoming = nextUpcomingSession(sessions.data ?? []);
      const meetingSoon =
        upcoming?.kind === "meeting" &&
        minutesUntil(upcoming.startsAt) !== null &&
        (minutesUntil(upcoming.startsAt) as number) <= 60;

      const primaryKind = resolveParentPrimary({
        brainReviewPending: Boolean(brainReviewTask),
        profileAckPending: Boolean(profileAckTask),
        recommendationPending: pendingRecs.length > 0,
        // G2a: no signature/consent task exists on the wire yet — safe state.
        iepSignatureRequired: false,
        meetingWithinHour: Boolean(meetingSoon),
        lessonActiveOrReady: runs.some((run) => run.status === "in_progress" || run.status === "ready"),
      });

      const primary = primaryContent({
        kind: primaryKind,
        tp,
        name,
        brainTask: brainReviewTask ?? profileAckTask,
        firstRec: pendingRecs[0],
        meeting: meetingSoon ? upcoming : undefined,
        lessonActive: runs.some((run) => run.status === "in_progress"),
      });

      const inboxTasks = buildInboxTasks({
        tp,
        primaryKind,
        openTasks,
        pendingRecs,
        upcoming,
        unread: (convos.data ?? []).filter((c) => c.unread > 0 && !c.archived),
      });

      // Genuine numbers only: a failed dashboard renders the labeled partial
      // state below, never zero-defaulted chips.
      const metrics: MetricChipData[] = engagement
        ? [
            {
              key: "streak",
              icon: "🔥",
              value: tp("today.streakValue", { count: engagement.currentStreakDays }),
              label: tp("today.streakLabel"),
              a11yLabel: tp("today.streakAria", { count: engagement.currentStreakDays }),
            },
            {
              key: "lessons",
              value: String(engagement.lessonsToday),
              label: tp("today.lessonsLabel"),
              a11yLabel: tp("today.lessonsAria", { count: engagement.lessonsToday }),
            },
            {
              key: "minutes",
              value: String(engagement.minutesToday),
              label: tp("today.minutesLabel"),
              a11yLabel: tp("today.minutesAria", { count: engagement.minutesToday }),
            },
          ]
        : [];
      const activeRun = runs.find((run) => run.status === "in_progress");
      // Only workable assignments count as "to support" (doc 13).
      const hwCount = (homework.data ?? []).filter((h) => isOpenHomework(h.status)).length;

      // Insight (L3): only when the task center surfaced nothing — an open
      // brain task already IS the insight, promoted to L1/L2.
      const latestInsight =
        openTasks.length === 0 ? (insight.data ?? []).find((e) => e.parentFacingSummary) : undefined;
      const activeDays: number = engagement ? engagement.week.filter((d: any) => d.active).length : 0;
      const hasActivity = activeDays > 0 || runs.some((run) => run.status === "completed");

      const openInboxTask = (task: HomeTask) => {
        if (!task.screen) return;
        // Learner-scoped destinations carry the active learner's detail ref so
        // popping back restores the learner the entry was rendered for.
        navigate(
          task.screen,
          task.screen === "brain" || task.screen === "learner-detail" ? { detail: activeDetail } : undefined,
        );
      };

      // NOTE (board 1g): no summaryBits sentence, no roster list, no
      // add-learner CTA here — those live in the Learners tab (rosterView) and
      // the legacy path. The weekly tutor-time meter is deliberately OUT of the
      // recomposed home: plan usage is L4 and the mobile quiet meter ships with
      // the billing surface.
      return (
        <View>
          <HomeContextHeader
            greeting={greeting}
            switcher={switcher}
            freshness={dashFailed ? { unavailable: true } : { justNow: true }}
          />

          <PrimaryActionCard
            icon={primary.icon}
            title={primary.title}
            why={primary.why}
            ctaLabel={primary.ctaLabel}
            onAct={() => navigate(primary.screen, primary.withDetail ? { detail: activeDetail } : undefined)}
            reassurance={primary.reassurance}
          />

          <HomeMobileSection>
            <PriorityInbox
              tasks={inboxTasks}
              visibleCount={2}
              onOpenTask={openInboxTask}
              onOpenAll={() => navigate("notifications")}
            />
          </HomeMobileSection>

          <HomeMobileSection>
            <HomeSectionHeader title={th("today")} />
            {dashFailed ? (
              <PartialDataState message={tf("unavailable")} onRetry={dash.reload} />
            ) : (
              <>
                <MetricChipRow metrics={metrics} />
                {activeRun ? (
                  <View style={s.inLessonRow}>
                    <View style={s.inLessonDot} />
                    <Text style={s.inLessonText} numberOfLines={1}>
                      {tp("today.inLessonNow", { title: activeRun.title })}
                    </Text>
                  </View>
                ) : null}
                {hwCount > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    // Route parity: /parent/learners/[id]/homework → the
                    // LearnerDetail surface (its Progress tab carries the rows).
                    onPress={() => navigate("learner-detail", { detail: activeDetail })}
                    style={({ pressed }) => [s.hwRow, pressed && { opacity: 0.9 }]}
                  >
                    <Text style={s.hwText} numberOfLines={1}>
                      📸 {tp("today.homeworkRow", { count: hwCount })}
                    </Text>
                    <Icon name="chevron" size={16} color={C.primary} />
                  </Pressable>
                ) : null}
              </>
            )}
          </HomeMobileSection>

          {latestInsight ? (
            <HomeMobileSection>
              <View style={s.insightCard}>
                <Text style={s.insightText}>✦ {tp("story.noticed", { text: latestInsight.parentFacingSummary })}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => navigate("brain", { detail: activeDetail })}
                  hitSlop={8}
                >
                  <Text style={s.insightLink}>{tp("story.seeEvidence")}</Text>
                </Pressable>
              </View>
            </HomeMobileSection>
          ) : openTasks.length === 0 && hasActivity ? (
            <HomeMobileSection>
              <CompactEmptyState icon="✨" message={th("stillGatheringEvidence")} />
            </HomeMobileSection>
          ) : null}
        </View>
      );
    }
    // No resolvable learner (empty roster or a failed roster read): fall
    // through to the legacy composition — its DataState carries the honest
    // error/empty states and the one allowed onboarding action (add learner).
  }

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

/* ------------------------------------------------------------------ */
/* W2 builders — web ParentHomeV2 parity, native screen ids            */
/* ------------------------------------------------------------------ */

interface PrimaryContent {
  icon: string;
  title: string;
  why?: string;
  ctaLabel: string;
  reassurance?: string;
  /** Native destination (web uses hrefs). */
  screen: string;
  /** Carry the active learner's DetailRef into the entry (learner-scoped screens). */
  withDetail?: boolean;
}

/**
 * L1 ladder → card content + native destination (web buildPrimaryCard parity).
 *
 * Screen-id mapping, resolved against the parent nav registry + route-parity
 * table (all ids below are navigable for the parent role):
 *   · brainReview / profileAck / recommendation → "brain" (ParentBrain — the
 *     mobile twin of /parent/learners/[id]/brain, where reviews and pending
 *     recommendations are acted on).
 *   · meetingSoon → "sessions" (ParentSessions ↔ /parent/sessions).
 *   · openLearning → "learner-detail": web's CTA hands the device over via
 *     /onboarding/pin-gate, which has no parent-side mobile screen (the PIN
 *     gate is the signed-out learner entry). Route parity maps the learner's
 *     learning surfaces (…/gradebook, …/homework, …/work) onto LearnerDetail,
 *     so that is the honest in-role destination for "a lesson is active/ready".
 *   · seeProgress → "progress" (GuardianProgress ↔ /parent/progress, scoped to
 *     the active learner).
 */
function primaryContent({
  kind,
  tp,
  name,
  brainTask,
  firstRec,
  meeting,
  lessonActive,
}: {
  kind: ParentPrimaryKind;
  tp: TFn;
  name: string;
  brainTask?: BrainTask;
  firstRec?: Recommendation;
  meeting?: Session;
  lessonActive: boolean;
}): PrimaryContent {
  switch (kind) {
    case "brainReview":
    case "profileAck":
      return {
        icon: "🧠",
        title: brainTask?.title || tp("primary.brainReview.title", { name }),
        why: brainTask?.body || tp("primary.brainReview.why"),
        ctaLabel: kind === "brainReview" ? tp("primary.brainReview.cta") : tp("primary.profileAck.cta"),
        reassurance: tp("primary.brainReview.reassurance"),
        screen: "brain",
        withDetail: true,
      };
    case "recommendation":
      return {
        icon: "💡",
        title: tp("primary.recommendation.title", { title: firstRec?.title ?? "" }),
        why: firstRec?.summary,
        ctaLabel: tp("primary.recommendation.cta"),
        screen: "brain",
        withDetail: true,
      };
    case "meetingSoon":
      return {
        icon: "🗓",
        title: tp("primary.meetingSoon.title", { title: meeting?.title ?? "" }),
        why: meeting ? tp("primary.meetingSoon.why", { time: timeLabel(meeting.startsAt) }) : undefined,
        ctaLabel: tp("primary.meetingSoon.cta"),
        screen: "sessions",
      };
    case "openLearning":
      return {
        icon: "🛡",
        title: tp("openLearning", { learner: name }),
        why: lessonActive
          ? tp("primary.openLearning.whyActive", { name })
          : tp("primary.openLearning.whyReady", { name }),
        ctaLabel: tp("primary.openLearning.cta"),
        screen: "learner-detail",
        withDetail: true,
      };
    default:
      return {
        icon: "📈",
        title: tp("primary.seeProgress.title", { name }),
        why: tp("primary.seeProgress.why"),
        ctaLabel: tp("primary.seeProgress.cta"),
        screen: "progress",
      };
  }
}

/** L2 builder — real task sources only (G1 aggregate not yet on wire). */
function buildInboxTasks({
  tp,
  primaryKind,
  openTasks,
  pendingRecs,
  upcoming,
  unread,
}: {
  tp: TFn;
  primaryKind: ParentPrimaryKind;
  openTasks: BrainTask[];
  pendingRecs: Recommendation[];
  upcoming: Session | undefined;
  unread: Conversation[];
}): HomeTask[] {
  const tasks: HomeTask[] = [];

  // Brain/profile tasks not already promoted to L1.
  const promoted = new Set<string>();
  if (primaryKind === "brainReview" || primaryKind === "profileAck") {
    const first = openTasks.find(
      (task) => task.kind === (primaryKind === "brainReview" ? "brain_review" : "profile_change"),
    );
    if (first) promoted.add(first.id);
  }
  for (const task of openTasks) {
    if (promoted.has(task.id)) continue;
    tasks.push({
      id: `brain:${task.id}`,
      category: task.kind === "recommendation_ready_for_review" ? "intervention" : "required",
      icon: task.kind === "recommendation_ready_for_review" ? "💡" : "🧠",
      title: task.title,
      context: task.body || undefined,
      // Due renders ONLY from the server-provided expiry.
      dueLabel: task.expiresAt ? tp("inbox.due", { date: dateLabel(task.expiresAt) }) : undefined,
      actionLabel: tp("inbox.open"),
      screen: "brain",
    });
  }

  if (primaryKind !== "recommendation") {
    for (const rec of pendingRecs.slice(0, 2)) {
      tasks.push({
        id: `rec:${rec.id}`,
        category: "intervention",
        icon: "💡",
        title: tp("inbox.recommendation", { title: rec.title }),
        context: rec.summary,
        actionLabel: tp("inbox.review"),
        screen: "brain",
      });
    }
  }

  if (upcoming && primaryKind !== "meetingSoon" && isToday(upcoming.startsAt)) {
    tasks.push({
      id: `session:${upcoming.id}`,
      category: "due",
      icon: "🗓",
      title: tp("inbox.sessionToday", { title: upcoming.title }),
      context: timeLabel(upcoming.startsAt),
      actionLabel: tp("inbox.see"),
      screen: "sessions",
    });
  }

  for (const convo of unread.slice(0, 2)) {
    tasks.push({
      id: `msg:${convo.id}`,
      category: "communication",
      icon: "💬",
      title: tp("inbox.message", { name: convo.name }),
      context: convo.preview,
      actionLabel: tp("inbox.reply"),
      screen: "messages",
    });
  }

  return tasks;
}

/* ------------------------------------------------------------------ */
/* Small date helpers (client-side rendering of server-provided times) */
/* ------------------------------------------------------------------ */

function minutesUntil(iso: string): number | null {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  const mins = Math.round((at - Date.now()) / 60000);
  return mins >= -15 ? mins : null; // still "now" a few minutes in
}

function nextUpcomingSession(sessions: Session[]): Session | undefined {
  const now = Date.now();
  return [...sessions]
    .filter((sess) => Date.parse(sess.endsAt ?? sess.startsAt) >= now - 15 * 60000)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
}

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function timeLabel(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(
    new Date(iso),
  );
}

function dateLabel(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(
    new Date(iso),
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

  // W2 home (board 1g)
  inLessonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    alignSelf: "flex-start",
    backgroundColor: C.successWash,
    borderWidth: 1,
    borderColor: C.successBorder,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 10,
  },
  inLessonDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.green },
  inLessonText: { fontFamily: FONT.adultExtraBold, fontSize: 12.5, color: C.successInkDeep, flexShrink: 1 },
  hwRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginTop: 10,
    minHeight: 48,
  },
  hwText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.ink, flexShrink: 1 },
  insightCard: {
    backgroundColor: C.primaryWash2,
    borderWidth: 1,
    borderColor: C.primaryLight,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  insightText: { fontFamily: FONT.adult, fontSize: 13, color: C.ink, lineHeight: 19 },
  insightLink: { fontFamily: FONT.adultExtraBold, fontSize: 12.5, color: C.primary, marginTop: 6 },
});
