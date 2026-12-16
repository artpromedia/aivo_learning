"use client";

import { CapabilityLinks } from "@/components/learning-experience/CapabilityLinks";
import { ParentLiveLessonCard } from "@/components/learning-experience/ParentCoLearning";
import { DEFAULT_LEARNING_EXPERIENCE_FLAGS, type LearningExperienceFlags } from "@/lib/learning-experience/feature-disabled";
/**
 * Parent home — Role Home Framework recomposition (boards 1a active,
 * 1b first-run; docs 03/04). The only parent home — the legacy KPI-grid
 * composition was retired in the W6 cleanup.
 *
 * Composition: context header (one greeting, one switcher, freshness) →
 * L1 PrimaryActionCard resolved by the doc-04 ladder → L2 PriorityInbox
 * (≤3, real task sources only) → L3 progress story + Today strip → rail
 * (learner context, next session, Living IEP, plan-usage quiet meter) →
 * L4 quick actions. Every visible value maps to doc 12; the IEP signature
 * task reads the server-computed approval state and the story bars read the
 * per-outcome mastery split — remaining gaps (G1/G5/G6) fall to their
 * documented safe states, nothing is invented.
 */

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { initialsFrom } from "@aivo/identity-display";
import {
  BarChart3,
  Bell,
  BookOpen,
  Brain,
  CalendarDays,
  Camera,
  Compass,
  Flame,
  Library,
  Lightbulb,
  Lock,
  MessageCircle,
  PenLine,
  Shield,
  ShieldCheck,
  Sparkles,
  Sprout,
  Users,
} from "lucide-react";
import type { IEP, Learner, Recommendation, Session } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import type { LearnerDashboard } from "@/lib/api";
import {
  getProgressToGradeLevel,
  listAdaptationExplainability,
  type ProgressToGradeLevel,
} from "@/lib/api/adaptive-learning";
import { getAdaptiveOnboardingProjection, type AdaptiveOnboardingProjectionV1 } from "@/lib/api/onboarding-projection";
import { SetupHomeStation } from "@/components/journey";
import type { BrainTask, MainBrainFinding } from "@/lib/api/main-brain";
import { useResult } from "@/lib/api/useResult";
import { discoveryAwaitingApproval } from "@/lib/discovery-hold";
import { cn } from "@/lib/cn";
import { learnerGradeText, unknownPlacementText } from "@/lib/family/learner-placement-text";
import { Button } from "@/components/primitives/Button";
import { ErrorState } from "@/components/states/ErrorState";
import { readAccessIssue } from "@/components/states/ReadAccess";
import { EmptyState } from "@/components/states/EmptyState";
import { HomePrimaryAction } from "@/components/home/HomePrimaryAction";
import {
  CompactEmptyState,
  CompactMetricStrip,
  ContextSwitcher,
  ForwardArrow,
  HomeContextHeader,
  HomeSectionHeader,
  HomeSkeleton,
  NextSessionCard,
  PartialDataState,
  PrimaryActionCard,
  PriorityInbox,
  RoleHomeShell,
  RoleQuickActions,
  dateLabel,
  dateTimeLabel,
  isOpenHomework,
  isToday,
  nextUpcomingSession,
  resolveNeedsBaseline,
  timeLabel,
  trackHomeEvent,
  type ContextOption,
  type HomeTask,
  type MetricPillData,
  type ParentPrimaryKind,
} from "@/components/home";
import { FamilyHome } from "./FamilyHome";
import { useParentLearners } from "./ParentLearnerContext";
import { LearnerDetailsCard } from "./LearnerDetailsCard";
import { DiscoveryResultsReadyCard } from "./DiscoveryResultsReadyCard";

/* A brain task that still needs the parent (task-center statuses). */
const OPEN_TASK_STATUSES = new Set(["pending", "delivered", "failed", "read"]);
const openBrainTasks = (tasks: BrainTask[] | null | undefined): BrainTask[] =>
  (tasks ?? []).filter((t) => OPEN_TASK_STATUSES.has(t.status));

export function ParentHomeV2({
  parentName,
  familyHome = false,
  learningExperienceFlags = DEFAULT_LEARNING_EXPERIENCE_FLAGS,
}: {
  parentName: string | null;
  familyHome?: boolean;
  learningExperienceFlags?: LearningExperienceFlags;
}) {
  const t = useTranslations("parent.home");
  const tc = useTranslations("common");
  const th = useTranslations("home.common");
  const { status, errorCode, activeLearner, reload } = useParentLearners();
  const hour = new Date().getHours();
  const greetingKey =
    hour < 12 ? "greetingMorning" : hour < 18 ? "greetingAfternoon" : "greetingEvening";
  const greeting = parentName
    ? t(greetingKey, { name: parentName })
    : t(`${greetingKey}NoName`);
  const header = <h1 className="font-heading text-3xl font-bold text-ink">{greeting}</h1>;

  if (status === "loading") return <HomeSkeleton label={th("loadingHome")} />;
  if (status === "error") {
    if (readAccessIssue(errorCode)) return <ErrorState code={errorCode} />;
    return (
      <RoleHomeShell
        role="parent"
        header={header}
        primary={<HomePrimaryAction onClick={reload}>{tc("actions.tryAgain")}</HomePrimaryAction>}
        story={
          <ErrorState
            title={tc("states.errorTitle")}
            body={tc("states.errorBody")}
            helpLabel={tc("actions.getHelp")}
          />
        }
      />
    );
  }
  if (!activeLearner) {
    // The one allowed full-size empty: it carries a real onboarding action.
    return (
      <RoleHomeShell
        role="parent"
        header={header}
        primary={
          <HomePrimaryAction href="/onboarding/learner/new">
            {t("addFirstLearner")}
          </HomePrimaryAction>
        }
        story={<EmptyState title={t("emptyTitle")} body={t("emptyBody")} />}
      />
    );
  }
  return (
    <>
      {/* The announcer lives OUTSIDE the keyed subtree: a live region that
          remounts with the content it announces never fires (doc 14). */}
      <LearnerSwitchAnnouncer learnerId={activeLearner.id} name={activeLearner.firstName} />
      <ParentHomeV2Content
        key={activeLearner.id}
        parentName={parentName ?? ""}
        learner={activeLearner}
        familyHome={familyHome}
        learningExperienceFlags={learningExperienceFlags}
      />
    </>
  );
}

/** Polite announcement on learner switch only — silent on first mount. */
function LearnerSwitchAnnouncer({ learnerId, name }: { learnerId: string; name: string }) {
  const th = useTranslations("home.common");
  const prev = React.useRef<string | null>(null);
  const [announcement, setAnnouncement] = React.useState("");

  React.useEffect(() => {
    if (prev.current !== null && prev.current !== learnerId) {
      setAnnouncement(th("showingLearner", { name }));
    }
    prev.current = learnerId;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learnerId]);

  return (
    <p className="sr-only" aria-live="polite">
      {announcement}
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Per-learner content                                                 */
/* ------------------------------------------------------------------ */

function ParentHomeV2Content({
  parentName,
  learner,
  familyHome,
  learningExperienceFlags,
}: {
  parentName: string;
  learner: Learner;
  familyHome: boolean;
  learningExperienceFlags: LearningExperienceFlags;
}) {
  const t = useTranslations("parent.home");
  const tc = useTranslations("common");
  const th = useTranslations("home.common");
  const tTutors = useTranslations("tutors");
  const tParentNav = useTranslations("parent.nav");
  const locale = useLocale();
  const id = learner.id;

  const dash = useResult(() => api.getLearnerDashboard(id), [id]);
  const iep = useResult(() => api.getIEPForLearner(id), [id]);
  const brainTasks = useResult(() => api.listBrainTasks("active"), [id]);
  const recs = useResult(() => api.listRecommendations(id), [id]);
  // The existing strict read preserves outages instead of returning an empty calendar.
  const sessions = useResult(
    () => familyHome ? api.listSessions(id, undefined, { strict: true }) : api.listSessions(id),
    [id, familyHome],
  );
  const homework = useResult(() => api.listHomework(id), [id]);
  const convos = useResult(
    () => familyHome ? api.listConversations(id) : api.listConversations(),
    [id, familyHome],
  );
  const insight = useResult(() => listAdaptationExplainability(id), [id]);
  const progress = useResult(() => getProgressToGradeLevel(id), [id]);
  const iepTeam = useResult(() => api.getIepTeam(id), [id]);
  // Assessment truth (doc 04 rung 1 / board 1b): the audited readiness report
  // reads learner_assessments + learner_baselines (+ the canonical adaptive-
  // profile revision) — the first-run decision comes from HERE, never from
  // the IEP-derived learner.status.
  const readiness = useResult(() => api.getBrainCloneReadiness(id), [id]);
  const discoveryReadiness = useResult(() => api.getBaselineReadiness(id), [id]);
  // The canonical onboarding projection (assessment-svc, ONE server-derived
  // stage/next-action truth) — PREFERRED source for the first-run rungs when
  // it answers; every readiness-source fallback below stays intact when it
  // does not (unavailable/denied → the resolvers get null).
  const onboarding = useResult(() => getAdaptiveOnboardingProjection(id), [id]);
  // Open Main Brain findings feed the inbox (rebaseline_due / stale_evidence
  // are the "assessment/data requirement" task source, doc 04 §inbox).
  const findings = useResult(() => api.listFindings(id), [id]);
  // Stamp of the last successful dashboard read — the header's "Updated
  // 9:41 AM" pill ages honestly instead of claiming "just now" forever.
  const dashUpdatedAtLabel = React.useMemo(
    () => (dash.status === "success" ? timeLabel(new Date().toISOString(), locale) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dash.status, dash.data, locale],
  );

  // Only the composite dashboard read is page-critical; everything else
  // degrades card-level (the AIVO-5XX-home failure class stays page-only).
  // Readiness joins the gate because it decides WHICH page renders (first-run
  // checklist vs the active home) — deciding before it answers would flash
  // the wrong composition. The onboarding projection joins for the same
  // reason: it is the preferred source for that decision (a failed read
  // resolves fast and simply yields the readiness fallback).
  if (
    dash.status === "loading" ||
    iep.status === "loading" ||
    readiness.status === "loading" ||
    onboarding.status === "loading"
  ) {
    return <HomeSkeleton label={th("loadingHome")} />;
  }
  if (dash.status === "error" || !dash.data) {
    return (
      <ErrorState
        title={t("errorTitle", { learner: learner.firstName })}
        body={tc("states.errorBody")}
        retryLabel={tc("actions.tryAgain")}
        helpLabel={tc("actions.getHelp")}
        refText={tc("states.errorRef", { ref: "AIVO-5XX-home" })}
        code={dash.error?.code}
        onRetry={dash.reload}
      />
    );
  }

  // Real assessment state from the readiness sources (shared resolver). When
  // the readiness read failed, the answers are UNKNOWN and the legacy
  // learner.status heuristic is the honest fallback — never a fabricated
  // "all done".
  const readinessSources = readiness.status === "success" ? (readiness.data?.sources ?? null) : null;
  const discoveryResultsReady = discoveryAwaitingApproval(
    discoveryReadiness.status === "success" ? discoveryReadiness.data : null,
    readinessSources,
  );
  const sourceComplete = (type: string): boolean | null => {
    if (!readinessSources) return null;
    const source = readinessSources.find((s) => s.type === type);
    return source ? source.status === "complete" : null;
  };
  // Canonical projection (null when the read failed — fallbacks stay live).
  const projection = onboarding.status === "success" ? (onboarding.data ?? null) : null;
  const projectionStageDone = (stageId: string): boolean | null => {
    const stage = projection?.stages.find((s) => s.id === stageId);
    if (!stage) return null;
    return stage.status === "complete" || stage.status === "optional";
  };
  const parentAssessmentDone = projectionStageDone("parent_assessment") ?? sourceComplete("parent_report");
  // "awaiting_review" = finalized baseline, profile review pending — done as
  // far as the checklist is concerned (never re-offer the runner).
  const baselineDone =
    projectionStageDone("baseline") ??
    (readinessSources
      ? readinessSources.some(
          (s) => s.type === "learner_baseline" && (s.status === "complete" || s.status === "awaiting_review"),
        )
      : null);
  // D12: an unknown status keeps the fallback it had as the setup_needed
  // placeholder (only the badge changed); a known status decides as before.
  const needsBaseline = resolveNeedsBaseline(
    readinessSources,
    learner.status === "setup_needed" || learner.status === "unknown",
    projection,
  );

  const firstRun = needsBaseline;
  const dateLine = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
  // Time-of-day greeting (board 1a: "Good morning, Sarah"). Rendered client-
  // side only (data gates above), so the viewer's local clock is authoritative.
  const hour = new Date().getHours();
  const greetingKey =
    hour < 12 ? "greetingMorning" : hour < 18 ? "greetingAfternoon" : "greetingEvening";

  const header = (
    <>
      <HomeContextHeader
        greeting={parentName ? t(greetingKey, { name: parentName }) : t(`${greetingKey}NoName`)}
        dateLine={dateLine}
        freshness={
          firstRun
            ? undefined
            : dash.data.degraded
              ? { unavailable: true }
              : { readAt: new Date() }
        }
        switcher={<ParentLearnerSwitcher />}
      />
    </>
  );

  if (firstRun) {
    return (
      <RoleHomeShell
        role="parent"
        header={header}
        primary={
          <FirstRunChecklist
            learner={learner}
            projection={projection}
            assessmentDone={parentAssessmentDone === true}
            baselineDone={baselineDone === true}
          />
        }
        rail={<FirstRunRail learnerName={learner.firstName} />}
      />
    );
  }

  const engagement = dash.data.engagement;
  const dashDegraded = dash.data.degraded === true;
  const runs = dash.data.lessonRuns ?? [];
  // Invariant 3: every module binds to the ACTIVE learner. The task-center
  // feed is account-wide, so tasks are filtered to this learner here (tasks
  // with no learner attribution are account-level and stay).
  const openTasks = openBrainTasks(brainTasks.data?.tasks).filter((task) => {
    const owner = task.learnerId ?? task.deepLink?.learnerId ?? null;
    if (familyHome && task.deepLink?.learnerId && task.deepLink.learnerId !== id) return false;
    return owner === null || owner === id;
  });
  const pendingRecs = (recs.data ?? []).filter(
    (r: Recommendation) => r.status === "pending" && (!familyHome || r.learnerId === id),
  );
  const upcoming = nextUpcomingSession(
    familyHome ? (sessions.data ?? []).filter((row) => row.learnerId === id) : sessions.data ?? [],
  );
  // Signatures still owed on the current IEP version, from the SERVER-computed
  // approval state (never derived client-side). NOT_FOUND is a real answer —
  // no IEP on file — not a failed source. Only PARENT-role rows drive this
  // parent-facing rung: a case manager's pending signature is the team's
  // task, not something this parent can "Read & sign".
  const approval = iepTeam.status === "success" ? (iepTeam.data?.approval ?? null) : null;
  const signaturesWaiting =
    approval && !approval.signaturesComplete
      ? approval.members.filter(
          (m) => m.active && m.role === "parent" && m.signatureRequired && !m.signed,
        ).length
      : 0;
  const iepTeamFailed = iepTeam.status === "error" && iepTeam.error?.code !== "NOT_FOUND";
  // The assessment/data-requirement inbox source (doc 04): open rebaseline /
  // stale-evidence findings, server-projected parent copy only.
  const assessmentFinding = (findings.data ?? []).find(
    (f) => f.status === "open" && (f.findingType === "rebaseline_due" || f.findingType === "stale_evidence"),
  );
  // A failed task source means the inbox state is UNKNOWN — never all-clear.
  const failedTaskSources = [
    ...[brainTasks, recs, sessions, convos, findings].filter((r) => r.status === "error"),
    ...(iepTeamFailed ? [iepTeam] : []),
  ];
  const retryTaskSources = () => failedTaskSources.forEach((r) => r.reload());
  const meetingSoon =
    upcoming?.kind === "meeting" &&
    minutesUntil(upcoming.startsAt) !== null &&
    (minutesUntil(upcoming.startsAt) as number) <= 60;

  const brainReviewTask = openTasks.find((task) => task.kind === "brain_review");
  const profileAckTask = openTasks.find((task) => task.kind === "profile_change");

  const primaryKind: ParentPrimaryKind = "seeProgress";

  const inboxTasks = buildInboxTasks({
    t,
    learner,
    primaryKind,
    openTasks,
    pendingRecs,
    signaturesWaiting,
    assessmentFinding,
    upcoming,
    unread: (convos.data ?? []).filter(
      (c) => c.unread > 0 && !c.archived && (!familyHome || c.learnerId === id),
    ),
    locale,
  });

  const activeRun = runs.find((r) => r.status === "in_progress");
  const hwCount = (homework.data ?? []).filter((h) => isOpenHomework(h.status)).length;

  const utility = (
    <>
      <RoleQuickActions
        actions={[
          { id: "reports", label: t("qa.viewReports"), href: "/parent/reports", icon: <BarChart3 size={18} strokeWidth={1.75} aria-hidden /> },
          { id: "calendar", label: t("qa.schedule"), href: "/parent/calendar", icon: <CalendarDays size={18} strokeWidth={1.75} aria-hidden /> },
          { id: "messages", label: t("qa.messageTeam"), href: "/parent/messages", icon: <MessageCircle size={18} strokeWidth={1.75} aria-hidden /> },
          { id: "careTeam", label: t("qa.careTeam"), href: `/parent/learners/${id}/team`, icon: <Users size={18} strokeWidth={1.75} aria-hidden /> },
          { id: "resources", label: t("qa.resources"), href: "/parent/resources", icon: <Library size={18} strokeWidth={1.75} aria-hidden /> },
        ]}
      />
      <CapabilityLinks learnerId={id} role="parent" flags={learningExperienceFlags} />
      <ParentLiveLessonCard learnerId={id} enabled={learningExperienceFlags.coLearningCoach} />
    </>
  );

  if (familyHome) {
    const taskSources = [brainTasks, recs, sessions, convos, findings, iepTeam];
    const incomplete = [brainTasks, recs, sessions, convos, findings].filter(
      (source) => source.status === "success" && source.data == null,
    );
    return (
      <FamilyHome
        greeting={parentName ? t(greetingKey, { name: parentName }) : t(`${greetingKey}NoName`)}
        parentName={parentName}
        learner={learner}
        tasks={inboxTasks}
        tasksLoading={taskSources.some((source) => source.status === "loading")}
        failedTasks={[...failedTaskSources, ...incomplete]}
        dashboard={dash}
        plan={iep}
        progress={progress}
        sessions={sessions}
        insight={insight}
        homeworkCount={hwCount}
        activeSubject={activeRun?.subject}
        reminders={
          <>
            <LearnerDetailsCard learnerId={id} name={learner.firstName} />
            {discoveryResultsReady ? <DiscoveryResultsReadyCard learnerId={id} name={learner.firstName} /> : null}
          </>
        }
        usage={<PlanUsagePanel learnerId={id} learnerName={learner.firstName} />}
        utility={utility}
      />
    );
  }

  const metrics = todayMetrics({ t, engagement, degraded: dashDegraded });
  return (
    <RoleHomeShell
      role="parent"
      header={header}
      primary={buildPrimaryCard({ t, learner })}
      inbox={
        <PriorityInbox
          role="parent"
          tasks={inboxTasks}
          allTasksLink={{ href: "/parent/notifications", label: tParentNav("notifications") }}
          degraded={
            failedTaskSources.length > 0
              ? { message: t("inbox.sourcesUnavailable"), onRetry: retryTaskSources }
              : undefined
          }
        />
      }
      story={
        <>
          <LearnerDetailsCard learnerId={id} name={learner.firstName} />
          {discoveryResultsReady ? <DiscoveryResultsReadyCard learnerId={id} name={learner.firstName} /> : null}
          <ProgressStoryCard
            learner={learner}
            dash={dash.data}
            progress={progress.status === "success" ? (progress.data ?? null) : null}
            insightEvents={insight.status === "success" ? (insight.data ?? []) : []}
            insightFailed={insight.status === "error"}
            insightErrorCode={insight.error?.code}
            onRetryInsight={insight.reload}
          />
          <section aria-label={th("today")}>
            <HomeSectionHeader title={th("today")} />
            <CompactMetricStrip
              metrics={metrics}
              trailing={
                activeRun ? (
                  <span className="inline-flex items-center gap-1.5 rounded-pill border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-700">
                    <span aria-hidden>●</span>
                    {t("today.inLessonNowWith", {
                      subject: tTutors(`subjects.${activeRun.subject}`),
                      tutor: tTutors(activeRun.tutorId),
                    })}
                  </span>
                ) : null
              }
            />
            {hwCount > 0 && (
              <Link
                href={`/parent/learners/${id}/homework`}
                className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-default bg-card px-4 py-2.5 text-sm font-bold text-ink hover:bg-surface"
              >
                <span>
                  <Camera size={18} strokeWidth={1.75} aria-hidden />
                  {t("today.homeworkRow", { count: hwCount })}
                </span>
                <span className="font-extrabold text-primary">
                  {tc("actions.view")} <ForwardArrow />
                </span>
              </Link>
            )}
          </section>
        </>
      }
      utility={utility}
      rail={
        <>
          <LearnerContextCard learner={learner} />
          <NextSessionCard
            session={upcoming}
            title={t("nextSession")}
            emptyLabel={t("noNextSession")}
            href="/parent/sessions"
            openLabel={t("nextSessionOpen")}
            locale={locale}
          />
          {iep.status === "success" && iep.data && !iep.data.degraded ? (
            <LivingIepModule
              learner={learner}
              iep={iep.data}
              locale={locale}
              signaturesWaiting={signaturesWaiting}
            />
          ) : (
            <PartialDataState message={t("iepUnavailableBody")} code={iep.error?.code} onRetry={iep.reload} />
          )}
          <PlanUsagePanel learnerId={id} learnerName={learner.firstName} />
        </>
      }
    />
  );
}

/* ------------------------------------------------------------------ */
/* Context switcher bound to ParentLearnerContext                      */
/* ------------------------------------------------------------------ */

export function ParentLearnerSwitcher() {
  const t = useTranslations("parent.home");
  const tLearners = useTranslations("parent.learners");
  const tMeta = useTranslations("mobile.components.learnerMeta");
  const { learners, activeLearner, setActiveLearnerId } = useParentLearners();

  const options: ContextOption[] = learners.map((l) => {
    const learnerName = [l.firstName, l.lastName]
      .filter((part) => part && part.trim() !== "—")
      .join(" ")
      .trim();
    return {
      id: l.id,
      label: learnerName || t("aLearner"),
      // An unknown age or grade is said as unknown, never as "Age 0"; a
      // known band is worded through the shared grade vocabulary, never "3-5".
      meta: unknownPlacementText(tMeta, l) ?? tLearners("ageGrade", { age: l.age, grade: learnerGradeText(tMeta, l) ?? "" }),
      avatarUrl: l.avatarUrl,
      initial: initialsFrom(learnerName),
    };
  });

  return (
    <ContextSwitcher
      options={options}
      activeId={activeLearner?.id ?? null}
      onChange={(learnerId) => {
        trackHomeEvent({ event: "context.switched", role: "parent", kind: "learner" });
        setActiveLearnerId(learnerId);
      }}
      label={t("switchLearner")}
      manageAction={
        <Link
          href="/parent/learners"
          className="block rounded-md px-2.5 py-2 text-sm font-extrabold text-ink hover:bg-surface"
        >
          {t("manageLearners")}
        </Link>
      }
    />
  );
}

/* ------------------------------------------------------------------ */
/* L1 builder — doc 04 ladder → card content                           */
/* ------------------------------------------------------------------ */

type ParentT = ReturnType<typeof useTranslations>;

function buildPrimaryCard({
  t,
  learner,
}: {
  t: ParentT;
  learner: Learner;
}) {
  const name = learner.firstName;
  return (
    <PrimaryActionCard
      role="parent"
      actionType="seeProgress"
      title={t("primary.today.title", { name })}
      ctaLabel={t("primary.today.cta", { name })}
      href={`/parent/learners/${encodeURIComponent(learner.id)}/progress`}
    />
  );
}

/* ------------------------------------------------------------------ */
/* L2 builder — real task sources only (G1 aggregate not yet on wire)  */
/* ------------------------------------------------------------------ */

function buildInboxTasks({
  t,
  learner,
  primaryKind,
  openTasks,
  pendingRecs,
  signaturesWaiting,
  assessmentFinding,
  upcoming,
  unread,
  locale,
}: {
  t: ParentT;
  learner: Learner;
  primaryKind: ParentPrimaryKind;
  openTasks: BrainTask[];
  pendingRecs: Recommendation[];
  signaturesWaiting: number;
  /** Open rebaseline_due / stale_evidence finding (doc 04 assessment source). */
  assessmentFinding?: MainBrainFinding;
  upcoming: Session | undefined;
  unread: { id: string; name: string; preview: string }[];
  locale: string;
}): HomeTask[] {
  const tasks: HomeTask[] = [];

  // Assessment / data requirement: a fresh skills check is due. The context
  // line is the server-projected parent explanation — never client-invented.
  if (assessmentFinding) {
    tasks.push({
      id: `finding:${assessmentFinding.id}`,
      category: "required",
      icon: <Compass size={18} strokeWidth={1.75} aria-hidden />,
      title: t("inbox.rebaseline"),
      context: assessmentFinding.explanation || undefined,
      actionLabel: t("inbox.start"),
      href: `/onboarding/baseline-adaptive?learnerId=${encodeURIComponent(learner.id)}&name=${encodeURIComponent(learner.firstName)}`,
    });
  }

  // IEP signature (server-computed approval state), unless already promoted
  // to L1 by the ladder.
  if (signaturesWaiting > 0 && primaryKind !== "iepSignature") {
    tasks.push({
      id: "iep:signature",
      category: "required",
      icon: <PenLine size={18} strokeWidth={1.75} aria-hidden />,
      title: t("iepSignature.title"),
      context: t("iepSignature.waiting", { count: signaturesWaiting }),
      statusChip: t("iepSignature.chip"),
      actionLabel: t("iepSignature.cta"),
      href: `/parent/learners/${learner.id}/iep`,
    });
  }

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
      icon: task.kind === "recommendation_ready_for_review"
        ? <Lightbulb size={18} strokeWidth={1.75} aria-hidden />
        : <Brain size={18} strokeWidth={1.75} aria-hidden />,
      title: task.title,
      context: task.body || undefined,
      // Due renders ONLY from the server-provided expiry.
      dueLabel: task.expiresAt ? t("inbox.due", { date: dateLabel(task.expiresAt, locale) }) : undefined,
      actionLabel: t("inbox.open"),
      href: task.deepLink?.path || `/parent/learners/${learner.id}/brain-profile`,
    });
  }

  if (primaryKind !== "recommendation") {
    for (const rec of pendingRecs.slice(0, 2)) {
      tasks.push({
        id: `rec:${rec.id}`,
        category: "intervention",
        icon: <Lightbulb size={18} strokeWidth={1.75} aria-hidden />,
        title: t("inbox.recommendation", { title: rec.title }),
        context: rec.summary,
        actionLabel: t("inbox.seeWhy"),
        href: `/parent/learners/${learner.id}/brain`,
      });
    }
  }

  if (upcoming && primaryKind !== "meetingSoon" && isToday(upcoming.startsAt)) {
    tasks.push({
      id: `session:${upcoming.id}`,
      category: "due",
      icon: <CalendarDays size={18} strokeWidth={1.75} aria-hidden />,
      title: t("inbox.sessionToday", { title: upcoming.title }),
      context: timeLabel(upcoming.startsAt, locale),
      actionLabel: t("inbox.see"),
      href: "/parent/sessions",
    });
  }

  for (const convo of unread.slice(0, 2)) {
    tasks.push({
      id: `msg:${convo.id}`,
      category: "communication",
      icon: <MessageCircle size={18} strokeWidth={1.75} aria-hidden />,
      title: t("inbox.message", { name: convo.name }),
      context: convo.preview,
      actionLabel: t("inbox.reply"),
      href: "/parent/messages",
    });
  }

  return tasks;
}

/* ------------------------------------------------------------------ */
/* L3 — progress story + real insight                                  */
/* ------------------------------------------------------------------ */

function ProgressStoryCard({
  learner,
  dash,
  progress,
  insightEvents,
  insightFailed,
  insightErrorCode,
  onRetryInsight,
}: {
  learner: Learner;
  dash: LearnerDashboard;
  progress: ProgressToGradeLevel | null;
  insightEvents: { parentFacingSummary: string; createdAt: string | null }[];
  insightFailed?: boolean;
  insightErrorCode?: string;
  onRetryInsight?: () => void;
}) {
  const t = useTranslations("parent.home");
  const th = useTranslations("home.common");
  const locale = useLocale();
  const engagement = dash.engagement;
  const activeDays = engagement.week.filter((d) => d.active).length;
  const hasActivity = activeDays > 0 || (dash.lessonRuns ?? []).some((r) => r.status === "completed");
  const latestInsight = insightEvents.find((e) => e.parentFacingSummary);
  // The two-bar independent-vs-supported summary, aggregated from the
  // per-outcome mastery split learning-svc persists (distinct skills by
  // latest outcome). Absent data → no bars; shares are never invented and
  // never derived from overall mastery.
  const split = React.useMemo(() => {
    let independent = 0;
    let withSupport = 0;
    let assessed = 0;
    for (const subject of Object.values(progress?.subjects ?? {})) {
      independent += subject.counts.masteredIndependent;
      withSupport += subject.counts.masteredWithSupport;
      assessed += subject.distinctSkills - subject.counts.notAssessed;
    }
    if (assessed <= 0) return null;
    return {
      onOwnPct: Math.round((independent / assessed) * 100),
      withSupportPct: Math.round((withSupport / assessed) * 100),
    };
  }, [progress]);

  React.useEffect(() => {
    trackHomeEvent({ event: "home.state.shown", module: "progressStory", kind: hasActivity ? "partial" : "empty" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="rounded-ws-card border border-default bg-card p-5 sm:p-6">
      <HomeSectionHeader
        title={t("story.title", { name: learner.firstName })}
        action={
          <Link
            href={`/parent/learners/${learner.id}/progress`}
            className="text-sm font-extrabold text-ink hover:underline"
          >
            {t("story.seeAll")} <ForwardArrow />
          </Link>
        }
      />
      {hasActivity ? (
        <>
          <p className="text-sm leading-relaxed text-muted">
            {/* Wire-backed facts only: active days come from real engagement
                data. The 30-day mastery-delta clause returns when a real
                windowed delta ships (G4a) — deltaPct is a server placeholder
                today and must not be narrated as a trend. */}
            {t("story.narrative", { name: learner.firstName, days: activeDays })}
          </p>
          {split && (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <MasteryShareBar
                label={t("story.onOwn")}
                pct={split.onOwnPct}
                locale={locale}
                barClassName="bg-teal-600"
                valueClassName="text-teal-700"
              />
              <MasteryShareBar
                label={t("story.withSupport")}
                pct={split.withSupportPct}
                locale={locale}
                barClassName="bg-primary"
                valueClassName="text-primary"
              />
            </div>
          )}
          {latestInsight ? (
            <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
              <p className="text-sm leading-relaxed text-ink">
                <Sparkles size={16} strokeWidth={1.75} aria-hidden />
                {t("story.noticed", { text: latestInsight.parentFacingSummary })}
              </p>
              <Link
                href={`/parent/learners/${learner.id}/brain`}
                className="mt-1.5 inline-block text-xs font-extrabold text-ink hover:underline"
                onClick={() => trackHomeEvent({ event: "quickaction.used", id: "insight.evidence" })}
              >
                {t("story.seeEvidence")} <ForwardArrow />
              </Link>
            </div>
          ) : insightFailed ? (
            // A FAILED explainability read is "unavailable", never the
            // insufficient-evidence state (doc 13 keeps them distinct).
            <PartialDataState
              className="mt-3"
              message={t("story.insightUnavailable")}
              code={insightErrorCode}
              onRetry={onRetryInsight}
            />
          ) : (
            <CompactEmptyState className="mt-3" icon={<Sparkles size={18} strokeWidth={1.75} aria-hidden />} message={th("stillGatheringEvidence")} />
          )}
        </>
      ) : (
        <CompactEmptyState icon={<Sprout size={18} strokeWidth={1.75} aria-hidden />} message={t("story.noActivity", { name: learner.firstName })} />
      )}
    </section>
  );
}

/** One labeled share bar of the independent-vs-supported summary. */
function MasteryShareBar({
  label,
  pct,
  locale,
  barClassName,
  valueClassName,
}: {
  label: string;
  pct: number;
  locale: string;
  barClassName: string;
  valueClassName: string;
}) {
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(pct / 100);
  return (
    <div className="rounded-lg border border-subtle bg-surface px-3.5 py-3">
      <div className="flex items-baseline justify-between gap-2 text-xs font-extrabold">
        <span className="text-ink">{label}</span>
        <span className={valueClassName}>{percent}</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={percent}
        aria-label={label}
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--border-default)]/50"
      >
        <div className={cn("h-full rounded-full", barClassName)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Rail modules                                                        */
/* ------------------------------------------------------------------ */

function LearnerContextCard({ learner }: { learner: Learner }) {
  const t = useTranslations("parent.home");
  const tLearners = useTranslations("parent.learners");
  const tMeta = useTranslations("mobile.components.learnerMeta");
  return (
    <section className="rounded-ws-card border border-default bg-card p-5 sm:p-6">
      <div className="flex items-center gap-3">
        {learner.avatarUrl ? (
          <img src={learner.avatarUrl} alt="" className="size-11 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 font-heading text-lg font-bold text-primary">
            {learner.firstName.charAt(0)}
          </span>
        )}
        <div className="min-w-0">
          <div className="truncate text-base font-extrabold text-ink">
            {learner.firstName} {learner.lastName}
          </div>
          <div className="text-xs text-muted">
            {unknownPlacementText(tMeta, learner) ??
              tLearners("ageGrade", { age: learner.age, grade: learnerGradeText(tMeta, learner) ?? "" })}
          </div>
        </div>
      </div>
      <Button
        variant="secondary"
        size="sm"
        shape="rounded"
        href={`/onboarding/pin-gate?learnerId=${encodeURIComponent(learner.id)}&name=${encodeURIComponent(learner.firstName)}`}
        className="mt-3.5 w-full"
        leftIcon={<Shield className="size-4" aria-hidden />}
      >
        {t("openLearning", { learner: learner.firstName })}
      </Button>
    </section>
  );
}

function LivingIepModule({
  learner,
  iep,
  locale,
  signaturesWaiting,
}: {
  learner: Learner;
  iep: IEP;
  locale: string;
  /** Signatures still owed on the current version (server-computed). */
  signaturesWaiting: number;
}) {
  const t = useTranslations("parent.home");
  const th = useTranslations("home.common");
  const percent = React.useMemo(
    () => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }),
    [locale],
  );
  const goals = iep.goals ?? [];
  const onTrack = goals.filter((g) => g.status === "on_track" || g.status === "completed").length;
  const nextReview = goals
    .map((g) => g.nextReview)
    .filter(Boolean)
    .sort()[0];

  return (
    <section className="rounded-ws-card border border-default bg-card p-5 sm:p-6">
      <HomeSectionHeader
        title={t("livingIep.title")}
        action={
          <span className="rounded-pill bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-700">
            {iep.confirmedAt ? t("livingIep.statusActive") : t("livingIep.statusDraft")}
          </span>
        }
      />
      {goals.length > 0 ? (
        <>
          <p className="text-sm text-muted">
            {t("livingIep.goalsOnTrack", { onTrack, total: goals.length })}
            {nextReview ? ` · ${t("livingIep.nextReview", { date: dateLabel(nextReview, locale) })}` : null}
          </p>
          <div className="mt-3 flex flex-col gap-2.5">
            {goals.slice(0, 2).map((g) => (
              <div key={g.id}>
                <div className="mb-1 flex justify-between gap-2 text-xs">
                  <span className="truncate font-bold text-ink" title={g.title}>
                    {g.title}
                  </span>
                  {/* GL-F05: progressPct === null means NOT MEASURED. A
                      parent must not be shown 0% for a goal nobody has
                      measured yet — that reads as no progress. */}
                  <span className="shrink-0 font-extrabold text-primary">
                    {g.progressPct === null
                      ? th("notMeasured")
                      : percent.format(g.progressPct / 100)}
                  </span>
                </div>
                {g.progressPct !== null && (
                  <div
                    role="progressbar"
                    aria-valuenow={g.progressPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuetext={percent.format(g.progressPct / 100)}
                    aria-label={g.title}
                    className="h-1.5 overflow-hidden rounded-full bg-surface"
                  >
                    <div className="h-full rounded-full bg-primary" style={{ width: `${g.progressPct}%` }} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted">{t("livingIep.noGoals")}</p>
      )}
      {signaturesWaiting > 0 && (
        <Link
          href={`/parent/learners/${learner.id}/iep`}
          className="mt-3 flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-800 hover:bg-amber-100"
        >
          <span>
            <PenLine size={16} strokeWidth={1.75} aria-hidden />
            {t("iepSignature.waiting", { count: signaturesWaiting })}
          </span>
          <span>
            {t("inbox.open")} <ForwardArrow />
          </span>
        </Link>
      )}
      <Link
        href={`/parent/learners/${learner.id}/iep`}
        className="mt-3 inline-block text-sm font-extrabold text-ink hover:underline"
      >
        {t("viewFullIep")} <ForwardArrow />
      </Link>
    </section>
  );
}

/**
 * Plan usage — L4 quiet meter (SecondaryUtilityPanel refactor of the old
 * TutorTimeCard). Same honest reads: unlimited plans render nothing; a Free
 * learner with an unreadable ledger gets honest copy, never numbers. The
 * filled-violet upgrade CTA is gone — commerce yields to care; an amber
 * escalation appears ONLY at a hard usage boundary (board 1m).
 */
function PlanUsagePanel({ learnerId, learnerName }: { learnerId: string; learnerName: string }) {
  const t = useTranslations("parent.home");
  const locale = useLocale();
  const usage = useResult(() => api.getLearnerUsage(learnerId), [learnerId]);
  const ents = useResult(() => api.getLearnerEntitlements(learnerId), [learnerId]);

  if (usage.status === "loading") return null;

  const metered =
    usage.status === "success" &&
    usage.data?.usageLimited === true &&
    usage.data.weeklyLimitSeconds != null;
  const freeByEntitlements = ents.status === "success" && ents.data?.planId === "free";
  if (!metered && !(usage.status === "error" && freeByEntitlements)) return null;

  if (!metered) {
    return (
      <section className="rounded-ws-card border border-default bg-card p-5 sm:p-6">
        <HomeSectionHeader title={t("plan.title")} />
        <p className="text-sm text-muted">{t("plan.unavailable", { name: learnerName })}</p>
      </section>
    );
  }

  // `metered` above proved weeklyLimitSeconds non-null — no zero-defaulting.
  const limitSecs = usage.data!.weeklyLimitSeconds as number;
  const limitMins = Math.round(limitSecs / 60);
  const usedMins = Math.round((usage.data!.usedSeconds + usage.data!.reservedSeconds) / 60);
  const remainingSecs = usage.data!.remainingSeconds;
  const pct = limitMins > 0 ? Math.min(100, Math.round((usedMins / limitMins) * 100)) : 0;
  const resetDay = usage.data!.resetsAt
    ? new Intl.DateTimeFormat(locale, { weekday: "long" }).format(new Date(usage.data!.resetsAt))
    : null;
  const atBoundary =
    remainingSecs != null && (remainingSecs <= 0 || limitSecs * 0.1 >= remainingSecs);

  return (
    <section
      className={cn(
        "rounded-ws-card border p-5 sm:p-6",
        atBoundary ? "border-amber-300 bg-amber-50/60" : "border-default bg-card",
      )}
    >
      <HomeSectionHeader
        title={t("plan.title")}
        action={
          <Link
            href={`/parent/billing?learnerId=${encodeURIComponent(learnerId)}`}
            className="text-sm font-extrabold text-ink hover:underline"
            onClick={() => trackHomeEvent({ event: "quickaction.used", id: "plan.details" })}
          >
            {t("plan.details")}
          </Link>
        }
      />
      <p className={cn("text-sm", atBoundary ? "font-bold text-amber-800" : "text-muted")}>
        {atBoundary && remainingSecs != null && remainingSecs <= 0
          ? t("plan.limitReached", { day: resetDay ?? "" })
          : t("plan.used", { used: usedMins, limit: limitMins })}
        {!atBoundary && resetDay ? ` · ${t("plan.resets", { day: resetDay })}` : null}
      </p>
      <div
        role="progressbar"
        aria-valuenow={usedMins}
        aria-valuemin={0}
        aria-valuemax={limitMins}
        aria-valuetext={t("plan.used", { used: usedMins, limit: limitMins })}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface"
      >
        <div
          className={cn("h-full rounded-full", atBoundary ? "bg-amber-500" : "bg-[var(--border-default)]")}
          style={{ width: `${pct}%` }}
        />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* First-run (board 1b) — checklist replaces every stat                */
/* ------------------------------------------------------------------ */

function FirstRunChecklist({
  learner,
  projection,
  assessmentDone,
  baselineDone,
}: {
  learner: Learner;
  /**
   * The canonical onboarding projection. When it answers, the family sees the
   * ONE server-derived setup checklist (Station 1A) and this component adds no
   * progress claim of its own; the hand-written ladder below is only the
   * degraded path for a projection read that failed.
   */
  projection: AdaptiveOnboardingProjectionV1 | null;
  /** Parent assessment submitted (readiness source `parent_report`). */
  assessmentDone: boolean;
  /** Learner baseline finalized (readiness source `learner_baseline`). */
  baselineDone: boolean;
}) {
  const t = useTranslations("parent.home");
  const tJourney = useTranslations("parent.journey");
  const router = useRouter();
  const name = learner.firstName;

  if (projection) {
    return (
      <section className="rounded-panel border border-ws-border bg-ws-panel p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.1em] text-ink">{t("firstRun.eyebrow")}</p>
            <h2 className="mt-1 font-heading text-xl font-bold text-ink">{t("firstRun.title", { name })}</h2>
          </div>
          {/* The same station, full-page: the destination a phone deep link or a
              cross-device resume lands on. Same component, same checklist, so
              the two surfaces cannot disagree. */}
          <Link
            href={`/onboarding/setup?learnerId=${encodeURIComponent(learner.id)}&name=${encodeURIComponent(name)}`}
            className="rounded-pill border border-default bg-card px-3.5 py-2 text-xs font-extrabold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
          >
            {tJourney("openFullList")}
          </Link>
        </div>
        <SetupHomeStation
          className="mt-4"
          projection={projection}
          learnerName={name}
          onNavigate={(href) => router.push(href)}
        />
      </section>
    );
  }
  // Step 3 targets the actually-next input: the parent assessment first (its
  // flow chains into the topology-aware baseline runner on submit), else the
  // adaptive baseline directly. Never the retired legacy quiz route. The
  // learner's name always travels — the child-facing baseline copy
  // interpolates it, and without it the whole chain says "your child".
  const assessmentHref = `/onboarding/assessment?learnerId=${encodeURIComponent(learner.id)}&name=${encodeURIComponent(name)}`;
  const baselineHref = `/onboarding/baseline-adaptive?learnerId=${encodeURIComponent(learner.id)}&name=${encodeURIComponent(name)}`;
  const stepThree = !assessmentDone
    ? baselineDone
      ? {
          label: t("firstRun.stepAssessment"),
          why: t("firstRun.stepAssessmentWhy", { name }),
          cta: t("firstRun.finishAssessment"),
          // The baseline is already in: come back home after submitting
          // instead of chaining into a duplicate baseline session.
          href: `${assessmentHref}&returnTo=${encodeURIComponent("/parent/home")}`,
        }
      : {
          label: t("firstRun.stepBaseline", { name }),
          why: t("firstRun.stepBaselineWhy"),
          cta: t("firstRun.startBaseline"),
          href: assessmentHref,
        }
    : {
        label: t("firstRun.stepBaseline", { name }),
        why: t("firstRun.stepBaselineWhy"),
        cta: t("firstRun.startBaseline"),
        href: baselineHref,
      };
  const stepThreeDone = assessmentDone && baselineDone;

  return (
    <section className="rounded-panel border border-ws-border bg-ws-panel p-6 sm:p-7">
      <p className="text-xs font-extrabold uppercase tracking-[0.1em] text-ink">
        {t("firstRun.eyebrow")}
      </p>
      <h2 className="mt-1 font-heading text-xl font-bold text-ink">
        {t("firstRun.title", { name })}
      </h2>
      <p className="mt-1 text-sm text-muted">{t("firstRun.body", { name })}</p>
      <ol className="mt-4 flex flex-col gap-2.5">
        <ChecklistRow done label={t("firstRun.stepAccount")} />
        <ChecklistRow done label={t("firstRun.stepLearner", { name })} />
        {stepThreeDone ? (
          <ChecklistRow done label={t("firstRun.stepBaseline", { name })} />
        ) : (
          <li className="flex flex-wrap items-center gap-3 rounded-ws-row border-[1.5px] border-primary bg-card px-4 py-3.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary  font-extrabold text-white">
              3
            </span>
            <div className="min-w-0 flex-1">
              <div className="break-words  font-extrabold text-ink">{stepThree.label}</div>
              <div className="break-words text-xs text-muted">{stepThree.why}</div>
            </div>
            <div className="basis-full min-[480px]:basis-auto">
              <HomePrimaryAction href={stepThree.href ?? "/onboarding/setup"}>
                {stepThree.cta}
              </HomePrimaryAction>
            </div>
          </li>
        )}
        {baselineDone ? (
          // The baseline is in: the first lesson unlocks (learning-svc's
          // baseline_required gate opens on the same state).
          <li className="flex flex-wrap items-center gap-3 rounded-ws-row border border-subtle bg-card px-4 py-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-emerald-50 text-sm font-extrabold text-emerald-600">
              4
            </span>
            <span className="min-w-0 flex-1 text-sm font-bold text-ink">
              {t("firstRun.stepFirstLessonReady")}
            </span>
            <div className="basis-full min-[480px]:basis-auto">
              <Button
                shape="rounded"
                size="sm"
                variant="secondary"
                href={`/onboarding/pin-gate?learnerId=${encodeURIComponent(learner.id)}&name=${encodeURIComponent(name)}`}
                className="w-full min-[480px]:w-auto"
              >
                {t("firstRun.startFirstLesson")}
              </Button>
            </div>
          </li>
        ) : (
          <li className="flex items-center gap-3 rounded-ws-row border border-subtle bg-surface px-4 py-3 text-muted">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--border-default)] text-sm font-extrabold">
              4
            </span>
          <span className="min-w-0 flex-1 text-sm font-bold">{t("firstRun.stepFirstLesson")}</span>
            <Lock size={16} strokeWidth={1.75} aria-hidden />
          </li>
        )}
        <li className="flex items-center gap-3 rounded-ws-row border border-subtle bg-card px-4 py-3">
          <span aria-hidden>＋</span>
          <span className="min-w-0 flex-1 text-sm font-bold text-ink">{t("firstRun.stepInvite")}</span>
          <div className="basis-full min-[480px]:basis-auto">
            <Link
              href={`/parent/learners/${learner.id}/team`}
              className="text-sm font-extrabold text-ink hover:underline"
            >
              {t("firstRun.invite")}
            </Link>
          </div>
        </li>
      </ol>
    </section>
  );
}

function ChecklistRow({ done, label }: { done?: boolean; label: string }) {
  return (
    <li className="flex items-center gap-3 rounded-ws-row border border-subtle bg-card px-4 py-3">
      <span
        aria-hidden
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full text-sm font-extrabold",
          done ? "bg-emerald-50 text-emerald-600" : "bg-surface text-muted",
        )}
      >
        ✓
      </span>
      <span className={cn("min-w-0 flex-1 text-sm font-bold", done ? "text-muted line-through" : "text-ink")}>
        {label}
      </span>
    </li>
  );
}

/**
 * First-run rail: what happens next + ghost previews of future modules
 * (dashed, labeled) — no zeros, no Live badge, no upsell, no empty feeds.
 */
function FirstRunRail({ learnerName }: { learnerName: string }) {
  const t = useTranslations("parent.home");
  const ghosts = [
    { icon: BookOpen, title: t("firstRun.ghostStory"), body: t("firstRun.ghostStoryBody", { name: learnerName }) },
    { icon: Bell, title: t("firstRun.ghostInbox"), body: t("firstRun.ghostInboxBody") },
    { icon: Sparkles, title: t("firstRun.ghostInsight"), body: t("firstRun.ghostInsightBody") },
  ];
  return (
    <>
      <section className="rounded-ws-card border border-default bg-card p-5 sm:p-6">
        <HomeSectionHeader title={t("firstRun.whatNext")} />
        <p className="text-sm leading-relaxed text-muted">
          {t("firstRun.whatNextBody", { name: learnerName })}
        </p>
      </section>
      {ghosts.map((g) => (
        <section
          key={g.title}
          aria-hidden
          className="rounded-ws-card border border-dashed border-[var(--border-default)] bg-transparent p-5"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold text-muted-faint">
            <g.icon size={20} strokeWidth={1.75} aria-hidden />
            {g.title}
          </div>
          <p className="mt-1 text-xs text-muted-faint">{g.body}</p>
        </section>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Today metrics — genuine values only; unavailable is labeled          */
/* ------------------------------------------------------------------ */

function todayMetrics({
  t,
  engagement,
  degraded,
}: {
  t: ParentT;
  engagement: LearnerDashboard["engagement"];
  /** The dashboard read degraded to empty — values are unknown, not zero. */
  degraded?: boolean;
}): MetricPillData[] {
  if (degraded) {
    const reason = t("today.unavailable");
    return [
      { key: "streak", icon: <Flame size={16} strokeWidth={1.75} aria-hidden />, value: "", label: t("today.streakLabel"), ariaLabel: reason, unavailable: true, reason },
      { key: "lessons", value: "", label: t("today.lessonsLabel"), ariaLabel: reason, unavailable: true, reason },
      { key: "minutes", value: "", label: t("today.minutesLabel"), ariaLabel: reason, unavailable: true, reason },
    ];
  }
  return [
    {
      key: "streak",
      icon: <Flame size={16} strokeWidth={1.75} aria-hidden />,
      value: t("today.streakValue", { count: engagement.currentStreakDays }),
      label: t("today.streakLabel"),
      ariaLabel: t("today.streakAria", { count: engagement.currentStreakDays }),
    },
    {
      key: "lessons",
      value: String(engagement.lessonsToday),
      label: t("today.lessonsLabel"),
      ariaLabel: t("today.lessonsAria", { count: engagement.lessonsToday }),
    },
    {
      key: "minutes",
      value: String(engagement.minutesToday),
      label: t("today.minutesLabel"),
      ariaLabel: t("today.minutesAria", { count: engagement.minutesToday }),
    },
  ];
}

/* Session/date helpers live in the shared kit; only the meeting-window
   check is home-specific. */
function minutesUntil(iso: string): number | null {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  const mins = Math.round((at - Date.now()) / 60000);
  return mins >= -15 ? mins : null; // still "now" a few minutes in
}
