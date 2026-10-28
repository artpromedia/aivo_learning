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
import { UserPlus, Shield } from "lucide-react";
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
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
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
  resolveParentPrimary,
  timeLabel,
  trackHomeEvent,
  type ContextOption,
  type HomeTask,
  type MetricPillData,
  type ParentPrimaryKind,
} from "@/components/home";
import { useParentLearners } from "./ParentLearnerContext";

/* A brain task that still needs the parent (task-center statuses). */
const OPEN_TASK_STATUSES = new Set(["pending", "delivered", "failed", "read"]);
const openBrainTasks = (tasks: BrainTask[] | null | undefined): BrainTask[] =>
  (tasks ?? []).filter((t) => OPEN_TASK_STATUSES.has(t.status));

export function ParentHomeV2({
  parentName,
  learningExperienceFlags = DEFAULT_LEARNING_EXPERIENCE_FLAGS,
}: {
  parentName: string;
  learningExperienceFlags?: LearningExperienceFlags;
}) {
  const t = useTranslations("parent.home");
  const tc = useTranslations("common");
  const th = useTranslations("home.common");
  const { status, activeLearner, reload } = useParentLearners();

  if (status === "loading") return <HomeSkeleton label={th("loadingHome")} />;
  if (status === "error") {
    return (
      <ErrorState
        title={tc("states.errorTitle")}
        body={tc("states.errorBody")}
        retryLabel={tc("actions.tryAgain")}
        helpLabel={tc("actions.getHelp")}
        onRetry={reload}
      />
    );
  }
  if (!activeLearner) {
    // The one allowed full-size empty: it carries a real onboarding action.
    return (
      <EmptyState
        title={t("emptyTitle")}
        body={t("emptyBody")}
        action={
          <Button leftIcon={<UserPlus className="size-[18px]" aria-hidden />} href="/onboarding/learner/new">
            {t("addFirstLearner")}
          </Button>
        }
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
        parentName={parentName}
        learner={activeLearner}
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
  learningExperienceFlags,
}: {
  parentName: string;
  learner: Learner;
  learningExperienceFlags: LearningExperienceFlags;
}) {
  const t = useTranslations("parent.home");
  const tc = useTranslations("common");
  const th = useTranslations("home.common");
  const tTutors = useTranslations("tutors");
  const locale = useLocale();
  const id = learner.id;

  const dash = useResult(() => api.getLearnerDashboard(id), [id]);
  const iep = useResult(() => api.getIEPForLearner(id), [id]);
  const brainTasks = useResult(() => api.listBrainTasks("active"), [id]);
  const recs = useResult(() => api.listRecommendations(id), [id]);
  const sessions = useResult(() => api.listSessions(id), [id]);
  const homework = useResult(() => api.listHomework(id), [id]);
  const convos = useResult(() => api.listConversations(), [id]);
  const insight = useResult(() => listAdaptationExplainability(id), [id]);
  const progress = useResult(() => getProgressToGradeLevel(id), [id]);
  const iepTeam = useResult(() => api.getIepTeam(id), [id]);
  // Assessment truth (doc 04 rung 1 / board 1b): the audited readiness report
  // reads learner_assessments + learner_baselines (+ the canonical adaptive-
  // profile revision) — the first-run decision comes from HERE, never from
  // the IEP-derived learner.status.
  const readiness = useResult(() => api.getBrainCloneReadiness(id), [id]);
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
        onRetry={dash.reload}
      />
    );
  }

  // Real assessment state from the readiness sources (shared resolver). When
  // the readiness read failed, the answers are UNKNOWN and the legacy
  // learner.status heuristic is the honest fallback — never a fabricated
  // "all done".
  const readinessSources = readiness.status === "success" ? (readiness.data?.sources ?? null) : null;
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
  const needsBaseline = resolveNeedsBaseline(
    readinessSources,
    learner.status === "setup_needed",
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
        greeting={t(greetingKey, { name: parentName })}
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
    return owner === null || owner === id;
  });
  const pendingRecs = (recs.data ?? []).filter((r: Recommendation) => r.status === "pending");
  const upcoming = nextUpcomingSession(sessions.data ?? []);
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

  const primaryKind = resolveParentPrimary({
    // Unreachable here in practice (needsBaseline routes to the first-run
    // page above) — passed anyway so the ladder input is never a lie.
    needsBaseline,
    brainReviewPending: Boolean(brainReviewTask),
    profileAckPending: Boolean(profileAckTask),
    recommendationPending: pendingRecs.length > 0,
    iepSignatureRequired: signaturesWaiting > 0,
    meetingWithinHour: Boolean(meetingSoon),
    lessonActiveOrReady: runs.some((r) => r.status === "in_progress" || r.status === "ready"),
    // Preferred source: may raise the brain-review/profile-ack rungs the
    // task feed missed; never suppresses an open task.
    projection,
  });

  const primary = buildPrimaryCard({
    kind: primaryKind,
    t,
    learner,
    brainTask: brainReviewTask ?? profileAckTask,
    firstRec: pendingRecs[0],
    meeting: meetingSoon ? upcoming : undefined,
    lessonActive: runs.some((r) => r.status === "in_progress"),
    locale,
    // With failed task sources, "nothing needs your attention" would be a
    // false all-clear — the default card drops its why-line instead.
    taskStateUnknown: failedTaskSources.length > 0,
  });

  const inboxTasks = buildInboxTasks({
    t,
    learner,
    primaryKind,
    openTasks,
    pendingRecs,
    signaturesWaiting,
    assessmentFinding,
    upcoming,
    unread: (convos.data ?? []).filter((c) => c.unread > 0 && !c.archived),
    locale,
  });

  const metrics = todayMetrics({ t, engagement, degraded: dashDegraded });
  const activeRun = runs.find((r) => r.status === "in_progress");
  const hwCount = (homework.data ?? []).filter((h) => isOpenHomework(h.status)).length;

  return (
    <RoleHomeShell
      role="parent"
      header={header}
      primary={primary}
      inbox={
        <PriorityInbox
          role="parent"
          tasks={inboxTasks}
          allTasksHref="/parent/notifications"
          degraded={
            failedTaskSources.length > 0
              ? { message: t("inbox.sourcesUnavailable"), onRetry: retryTaskSources }
              : undefined
          }
        />
      }
      story={
        <>
          <ProgressStoryCard
            learner={learner}
            dash={dash.data}
            progress={progress.status === "success" ? (progress.data ?? null) : null}
            insightEvents={insight.status === "success" ? (insight.data ?? []) : []}
            insightFailed={insight.status === "error"}
            onRetryInsight={insight.reload}
          />
          <section aria-label={th("today")}>
            <HomeSectionHeader title={th("today")} />
            <CompactMetricStrip
              metrics={metrics}
              trailing={
                activeRun ? (
                  <span className="inline-flex items-center gap-1.5 rounded-pill border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[12.5px] font-extrabold text-emerald-700">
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
                className="mt-2.5 flex items-center justify-between gap-2 rounded-[14px] border border-default bg-card px-4 py-2.5 text-[13px] font-bold text-ink hover:bg-surface"
              >
                <span>
                  <span aria-hidden>📸 </span>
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
      utility={
        <>
          <RoleQuickActions
            actions={[
              { id: "reports", label: t("qa.viewReports"), href: "/parent/reports", icon: "📊" },
              { id: "calendar", label: t("qa.schedule"), href: "/parent/calendar", icon: "🗓" },
              { id: "messages", label: t("qa.messageTeam"), href: "/parent/messages", icon: "💬" },
              { id: "careTeam", label: t("qa.careTeam"), href: `/parent/learners/${id}/team`, icon: "👥" },
              { id: "resources", label: t("qa.resources"), href: "/parent/resources", icon: "📚" },
            ]}
          />
          <CapabilityLinks learnerId={id} role="parent" flags={learningExperienceFlags} />
          <ParentLiveLessonCard learnerId={id} enabled={learningExperienceFlags.coLearningCoach} />
        </>
      }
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
            <PartialDataState message={t("iepUnavailableBody")} onRetry={iep.reload} />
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
  const { learners, activeLearner, setActiveLearnerId } = useParentLearners();

  const options: ContextOption[] = learners.map((l) => ({
    id: l.id,
    label: l.firstName,
    meta: t("ageGrade", { age: l.age, grade: l.gradeBand }),
    avatarUrl: l.avatarUrl,
    initial: l.firstName.charAt(0),
  }));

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
          className="block rounded-[10px] px-2.5 py-2 text-[13px] font-extrabold text-primary hover:bg-surface"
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
  kind,
  t,
  learner,
  brainTask,
  firstRec,
  meeting,
  lessonActive,
  locale,
  taskStateUnknown,
}: {
  kind: ParentPrimaryKind;
  t: ParentT;
  learner: Learner;
  brainTask?: BrainTask;
  firstRec?: Recommendation;
  meeting?: Session;
  lessonActive: boolean;
  locale: string;
  taskStateUnknown?: boolean;
}) {
  const name = learner.firstName;
  const common = { role: "parent", actionType: kind } as const;

  switch (kind) {
    case "baseline":
      // Doc-04 rung 1. Assessment-first routing: the onboarding assessment
      // flow chains into the (topology-aware) baseline runner after submit.
      return (
        <PrimaryActionCard
          {...common}
          icon="🌱"
          title={t("primary.baseline.title", { name })}
          why={t("primary.baseline.why", { name })}
          ctaLabel={t("primary.baseline.cta")}
          href={`/onboarding/assessment?learnerId=${encodeURIComponent(learner.id)}&name=${encodeURIComponent(name)}`}
        />
      );
    case "brainReview":
    case "profileAck":
      return (
        <PrimaryActionCard
          {...common}
          icon="🧠"
          title={brainTask?.title || t("primary.brainReview.title", { name })}
          why={brainTask?.body || t("primary.brainReview.why")}
          ctaLabel={
            kind === "brainReview" ? t("primary.brainReview.cta") : t("primary.profileAck.cta")
          }
          href={brainTask?.deepLink?.path || `/profile-review/${learner.id}`}
          reassurance={t("primary.brainReview.reassurance")}
        />
      );
    case "recommendation":
      return (
        <PrimaryActionCard
          {...common}
          icon="💡"
          title={t("primary.recommendation.title", { title: firstRec?.title ?? "" })}
          why={firstRec?.summary}
          ctaLabel={t("primary.recommendation.cta")}
          href={`/parent/learners/${learner.id}/brain`}
        />
      );
    case "iepSignature":
      return (
        <PrimaryActionCard
          {...common}
          icon="✍️"
          title={t("primary.iepSignature.title", { name })}
          why={t("primary.iepSignature.why")}
          ctaLabel={t("primary.iepSignature.cta")}
          href={`/parent/learners/${learner.id}/iep`}
        />
      );
    case "meetingSoon":
      return (
        <PrimaryActionCard
          {...common}
          icon="🗓"
          title={t("primary.meetingSoon.title", { title: meeting?.title ?? "" })}
          why={meeting ? t("primary.meetingSoon.why", { time: timeLabel(meeting.startsAt, locale) }) : undefined}
          ctaLabel={t("primary.meetingSoon.cta")}
          href="/parent/sessions"
        />
      );
    case "openLearning":
      return (
        <PrimaryActionCard
          {...common}
          icon="🛡"
          title={t("openLearning", { learner: name })}
          why={lessonActive ? t("primary.openLearning.whyActive", { name }) : t("primary.openLearning.whyReady", { name })}
          ctaLabel={t("primary.openLearning.cta")}
          // Always carry the learner: a bare pin-gate resolves roster[0],
          // which is the WRONG child for any multi-learner family.
          href={`/onboarding/pin-gate?learnerId=${encodeURIComponent(learner.id)}&name=${encodeURIComponent(name)}`}
        />
      );
    default:
      return (
        <PrimaryActionCard
          {...common}
          icon="📈"
          title={t("primary.seeProgress.title", { name })}
          // "Nothing needs your attention" may only be claimed when every
          // task source actually answered (doc 13 — no false all-clear).
          why={taskStateUnknown ? undefined : t("primary.seeProgress.why")}
          ctaLabel={t("primary.seeProgress.cta")}
          href={`/parent/learners/${learner.id}/progress`}
        />
      );
  }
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
      icon: "🧭",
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
      icon: "✍️",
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
      icon: task.kind === "recommendation_ready_for_review" ? "💡" : "🧠",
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
        icon: "💡",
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
      icon: "🗓",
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
      icon: "💬",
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
  onRetryInsight,
}: {
  learner: Learner;
  dash: LearnerDashboard;
  progress: ProgressToGradeLevel | null;
  insightEvents: { parentFacingSummary: string; createdAt: string | null }[];
  insightFailed?: boolean;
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
      withSupportPct: Math.round(((independent + withSupport) / assessed) * 100),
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
            className="text-[13px] font-extrabold text-primary hover:underline"
          >
            {t("story.seeAll")} <ForwardArrow />
          </Link>
        }
      />
      {hasActivity ? (
        <>
          <p className="text-[13.5px] leading-relaxed text-muted">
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
            <div className="mt-3 rounded-[14px] border border-primary/20 bg-primary/5 px-4 py-3">
              <p className="text-[13px] leading-relaxed text-ink">
                <span aria-hidden>✦ </span>
                {t("story.noticed", { text: latestInsight.parentFacingSummary })}
              </p>
              <Link
                href={`/parent/learners/${learner.id}/brain`}
                className="mt-1.5 inline-block text-[12.5px] font-extrabold text-primary hover:underline"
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
              onRetry={onRetryInsight}
            />
          ) : (
            <CompactEmptyState className="mt-3" icon="✨" message={th("stillGatheringEvidence")} />
          )}
        </>
      ) : (
        <CompactEmptyState icon="🌱" message={t("story.noActivity", { name: learner.firstName })} />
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
    <div className="rounded-[13px] border border-subtle bg-surface px-3.5 py-3">
      <div className="flex items-baseline justify-between gap-2 text-[12.5px] font-extrabold">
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
          <div className="truncate text-[15px] font-extrabold text-ink">
            {learner.firstName} {learner.lastName}
          </div>
          <div className="text-[12.5px] text-muted">
            {t("ageGrade", { age: learner.age, grade: learner.gradeBand })}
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
          <span className="rounded-pill bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
            {iep.confirmedAt ? t("livingIep.statusActive") : t("livingIep.statusDraft")}
          </span>
        }
      />
      {goals.length > 0 ? (
        <>
          <p className="text-[13px] text-muted">
            {t("livingIep.goalsOnTrack", { onTrack, total: goals.length })}
            {nextReview ? ` · ${t("livingIep.nextReview", { date: dateLabel(nextReview, locale) })}` : null}
          </p>
          <div className="mt-3 flex flex-col gap-2.5">
            {goals.slice(0, 2).map((g) => (
              <div key={g.id}>
                <div className="mb-1 flex justify-between gap-2 text-[12.5px]">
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
        <p className="text-[13px] text-muted">{t("livingIep.noGoals")}</p>
      )}
      {signaturesWaiting > 0 && (
        <Link
          href={`/parent/learners/${learner.id}/iep`}
          className="mt-3 flex items-center justify-between gap-2 rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] font-extrabold text-amber-800 hover:bg-amber-100"
        >
          <span>
            <span aria-hidden>✍️ </span>
            {t("iepSignature.waiting", { count: signaturesWaiting })}
          </span>
          <span>
            {t("inbox.open")} <ForwardArrow />
          </span>
        </Link>
      )}
      <Link
        href={`/parent/learners/${learner.id}/iep`}
        className="mt-3 inline-block text-[13px] font-extrabold text-primary hover:underline"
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
        <p className="text-[13px] text-muted">{t("plan.unavailable", { name: learnerName })}</p>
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
            className="text-[13px] font-extrabold text-primary hover:underline"
            onClick={() => trackHomeEvent({ event: "quickaction.used", id: "plan.details" })}
          >
            {t("plan.details")}
          </Link>
        }
      />
      <p className={cn("text-[13px]", atBoundary ? "font-bold text-amber-800" : "text-muted")}>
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
            <p className="text-xs font-extrabold uppercase tracking-[0.1em] text-primary">{t("firstRun.eyebrow")}</p>
            <h2 className="mt-1 font-heading text-[20px] font-bold text-ink">{t("firstRun.title", { name })}</h2>
          </div>
          {/* The same station, full-page: the destination a phone deep link or a
              cross-device resume lands on. Same component, same checklist, so
              the two surfaces cannot disagree. */}
          <Link
            href={`/onboarding/setup?learnerId=${encodeURIComponent(learner.id)}&name=${encodeURIComponent(name)}`}
            className="rounded-pill border border-default bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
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
      <p className="text-xs font-extrabold uppercase tracking-[0.1em] text-primary">
        {t("firstRun.eyebrow")}
      </p>
      <h2 className="mt-1 font-heading text-[20px] font-bold text-ink">
        {t("firstRun.title", { name })}
      </h2>
      <p className="mt-1 text-[13.5px] text-muted">{t("firstRun.body", { name })}</p>
      <ol className="mt-4 flex flex-col gap-2.5">
        <ChecklistRow done label={t("firstRun.stepAccount")} />
        <ChecklistRow done label={t("firstRun.stepLearner", { name })} />
        {stepThreeDone ? (
          <ChecklistRow done label={t("firstRun.stepBaseline", { name })} />
        ) : (
          <li className="flex flex-wrap items-center gap-3 rounded-ws-row border-[1.5px] border-primary bg-card px-4 py-3.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-[13px] font-extrabold text-white">
              3
            </span>
            <div className="min-w-0 flex-1">
              <div className="break-words text-[13.5px] font-extrabold text-ink">{stepThree.label}</div>
              <div className="break-words text-[12.5px] text-muted">{stepThree.why}</div>
            </div>
            <Button shape="rounded" size="sm" href={stepThree.href}>
              {stepThree.cta}
            </Button>
          </li>
        )}
        {baselineDone ? (
          // The baseline is in: the first lesson unlocks (learning-svc's
          // baseline_required gate opens on the same state).
          <li className="flex flex-wrap items-center gap-3 rounded-ws-row border border-subtle bg-card px-4 py-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-emerald-50 text-[13px] font-extrabold text-emerald-600">
              4
            </span>
            <span className="flex-1 text-[13px] font-bold text-ink">
              {t("firstRun.stepFirstLessonReady")}
            </span>
            <Button
              shape="rounded"
              size="sm"
              variant="secondary"
              href={`/onboarding/pin-gate?learnerId=${encodeURIComponent(learner.id)}&name=${encodeURIComponent(name)}`}
            >
              {t("firstRun.startFirstLesson")}
            </Button>
          </li>
        ) : (
          <li className="flex items-center gap-3 rounded-ws-row border border-subtle bg-surface px-4 py-3 text-muted">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--border-default)] text-[13px] font-extrabold">
              4
            </span>
            <span className="flex-1 text-[13px] font-bold">{t("firstRun.stepFirstLesson")}</span>
            <span aria-hidden>🔒</span>
          </li>
        )}
        <li className="flex items-center gap-3 rounded-ws-row border border-subtle bg-card px-4 py-3">
          <span aria-hidden>＋</span>
          <span className="flex-1 text-[13px] font-bold text-ink">{t("firstRun.stepInvite")}</span>
          <Link
            href={`/parent/learners/${learner.id}/team`}
            className="text-[13px] font-extrabold text-primary hover:underline"
          >
            {t("firstRun.invite")}
          </Link>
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
          "grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-extrabold",
          done ? "bg-emerald-50 text-emerald-600" : "bg-surface text-muted",
        )}
      >
        ✓
      </span>
      <span className={cn("flex-1 text-[13px] font-bold", done ? "text-muted line-through" : "text-ink")}>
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
  const ghosts: { icon: string; title: string; body: string }[] = [
    { icon: "📖", title: t("firstRun.ghostStory"), body: t("firstRun.ghostStoryBody", { name: learnerName }) },
    { icon: "🔔", title: t("firstRun.ghostInbox"), body: t("firstRun.ghostInboxBody") },
    { icon: "✨", title: t("firstRun.ghostInsight"), body: t("firstRun.ghostInsightBody") },
  ];
  return (
    <>
      <section className="rounded-ws-card border border-default bg-card p-5 sm:p-6">
        <HomeSectionHeader title={t("firstRun.whatNext")} />
        <p className="text-[13px] leading-relaxed text-muted">
          {t("firstRun.whatNextBody", { name: learnerName })}
        </p>
      </section>
      {ghosts.map((g) => (
        <section
          key={g.title}
          aria-hidden
          className="rounded-ws-card border border-dashed border-[var(--border-default)] bg-transparent p-5"
        >
          <div className="text-[13px] font-extrabold text-muted-faint">
            {g.icon} {g.title}
          </div>
          <p className="mt-1 text-[12.5px] text-muted-faint">{g.body}</p>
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
      { key: "streak", icon: "🔥", value: "", label: t("today.streakLabel"), ariaLabel: reason, unavailable: true, reason },
      { key: "lessons", value: "", label: t("today.lessonsLabel"), ariaLabel: reason, unavailable: true, reason },
      { key: "minutes", value: "", label: t("today.minutesLabel"), ariaLabel: reason, unavailable: true, reason },
    ];
  }
  return [
    {
      key: "streak",
      icon: "🔥",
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
