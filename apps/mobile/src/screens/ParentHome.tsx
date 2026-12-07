import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE, WORKSPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, Session, Conversation } from "@mobile/shared";
import type { Recommendation } from "@/lib/contracts/types";
import type { BrainTask, MainBrainFinding, TaskCenter } from "@/lib/api/main-brain";
import { listAdaptationExplainability, type AdaptationExplainabilityEvent } from "@/lib/api/adaptive-learning";
import { getAdaptiveOnboardingProjection, type AdaptiveOnboardingProjectionV1 } from "@/lib/api/onboarding-projection";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { storeDeviceFamily } from "@mobile/familyDevice";
import type { DetailRef } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { activationV2Enabled } from "@mobile/features/activation-v2/flag";
import { SetupChecklist, type ChecklistItemId } from "@mobile/features/activation-v2/components/home/SetupChecklist";
import { useSetupChecklist } from "@mobile/features/activation-v2/components/home/useSetupChecklist";
import { useTranslations, type TFn } from "@mobile/i18n";
import { hasGuardianConsentBlocker } from "@/lib/readiness/model";
import { discoveryAwaitingApproval } from "@/lib/discovery-hold";
import { navIntent } from "@mobile/routeParity";

import { Avatar } from "@mobile/components/ui";
import { MobileCard } from "@mobile/components/mobile-foundation";
import { StatusBadge, ResultState } from "@mobile/components/mobile-staff-caregiver";
import { Icon } from "@mobile/icons";
import { initialsFor } from "@mobile/presentation";
import { learnerMetaLine } from "@mobile/learnerMeta";
import { LearnerSwitcher } from "@mobile/components/LearnerPicker";
import { LxCapabilityLinks } from "@mobile/components/learning-experience/CapabilityLinks";
import { LearnerDetailsCardNative } from "@mobile/components/home/LearnerDetailsCardNative";
import { CompactEmptyState, HomeContextHeader, HomeMobileSection, HomeSectionHeader, HomeSkeleton, MetricChipRow, PartialDataState, PrimaryActionCard, PriorityInbox, type MetricChipData } from "@mobile/components/home/HomeKit";
import { isOpenHomework, resolveNeedsBaseline, resolveParentPrimary, type HomeTask, type ParentPrimaryKind } from "@/components/home/contract";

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
 * Role Home Framework (board 1g, docs 03/04): the HOME view is the ladder
 * home — context header → L1 PrimaryActionCard (doc-04 ladder via the shared
 * resolver) → L2 PriorityInbox → Today chips → insight. The roster view
 * (`screen === "learners"`, the Learners tab) keeps the roster composition
 * below; the legacy flag-off home was retired in the W6 cleanup.
 */

/* A brain task that still needs the parent (task-center statuses). */
const OPEN_TASK_STATUSES = new Set(["pending", "delivered", "failed", "read"]);
const openBrainTasks = (tasks: BrainTask[] | null | undefined): BrainTask[] =>
  (tasks ?? []).filter((task) => OPEN_TASK_STATUSES.has(task.status));

/**
 * D12 (owner accepted the recommended default on 2026-11-15): the roster
 * card's status badge. `active` and `setup_needed` keep theirs; `unknown`
 * (no service answered for the learner's setup) and `inactive` render none.
 */
export function RosterStatusBadge({ status, label }: { status: Learner["status"]; label: (key: "active" | "setup") => string }) {
  if (status === "active") return <StatusBadge label={label("active")} tone="ok" />;
  if (status === "setup_needed") return <StatusBadge label={label("setup")} tone="warn" />;
  return null;
}

export function ParentHome({ tablet }: { tablet?: boolean }) {
  const { currentUser, screen, setScreen, setDetail, navigate } = useApp();
  const t = useTranslations("mobile.pages.parentHome");
  const tp = useTranslations("parent.home");
  const adaptiveT = useTranslations("parentAdaptive");
  const memoryT = useTranslations("parent.tutorMemories");
  const tMeta = useTranslations("mobile.components.learnerMeta");
  const th = useTranslations("home.common");
  const tConsent = useTranslations("parent.readiness.consent");
  const tf = useTranslations("home.freshness");
  const tTutors = useTranslations("tutors");
  const parentId = useSessionUserId();
  const r = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);
  // RT-02: every successful roster read refreshes the learner picker's memory.
  React.useEffect(() => {
    if (r.status === "success" && Array.isArray(r.data)) void storeDeviceFamily(parentId, r.data);
  }, [r.status, r.data, parentId]);
  const rosterView = screen === "learners";
  const { activeLearnerId: selectedId, setActiveLearnerId } = useApp();
  const list = r.data ?? [];
  // Explicit choice wins; the first learner is the initial fallback only (a
  // parent owns their whole roster, so there is no "must choose" state here).
  // Re-resolved against the roster on every read, so a learner that is no
  // longer returned — removed, or access changed — cannot stay selected.
  const active = list.find((l) => l.id === selectedId) ?? list[0];
  const activeLearnerId = active?.id ?? "";

  // Web ParentHomeV2 parity: the selected learner's dashboard, IEP, homework
  // and family recommendations drive the ladder home. (The legacy at-a-glance
  // strip and its activity/mastery/team reads retired with the W6 cleanup;
  // the weekly tutor-time meter lives on the billing surface.)
  const dash = useData<Awaited<ReturnType<typeof api.getLearnerDashboard>>["data"]>(
    () => (activeLearnerId ? api.getLearnerDashboard(activeLearnerId) : present<Awaited<ReturnType<typeof api.getLearnerDashboard>>["data"]>(undefined)),
    [activeLearnerId],
    undefined as never,
  );
  useData<Awaited<ReturnType<typeof api.getIEPForLearner>>["data"]>(
    () => (activeLearnerId ? api.getIEPForLearner(activeLearnerId) : present<Awaited<ReturnType<typeof api.getIEPForLearner>>["data"]>(undefined)),
    [activeLearnerId],
    undefined as never,
  );
  const homework = useData<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>>(
    () => (activeLearnerId ? api.listHomework(activeLearnerId) : present<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>>([])),
    [activeLearnerId],
    [],
  );
  const recs = useData<Recommendation[]>(
    () => (activeLearnerId ? api.listRecommendations(activeLearnerId) : present<Recommendation[]>([])),
    [activeLearnerId],
    [],
  );
  const brainTasks = useData<TaskCenter | null>(
    () => (activeLearnerId ? api.listBrainTasks("active") : present<TaskCenter | null>(null)),
    [activeLearnerId],
    null,
  );
  const sessions = useData<Session[]>(
    () => (activeLearnerId ? api.listSessions(activeLearnerId) : present<Session[]>([])),
    [activeLearnerId],
    [],
  );
  const convos = useData<Conversation[]>(
    () => (activeLearnerId ? api.listConversations() : present<Conversation[]>([])),
    [activeLearnerId],
    [],
  );
  const insight = useData<AdaptationExplainabilityEvent[]>(
    () =>
      activeLearnerId
        ? listAdaptationExplainability(activeLearnerId)
        : present<AdaptationExplainabilityEvent[]>([]),
    [activeLearnerId],
    [],
  );
  // Signatures still owed on the current IEP version — the SERVER-computed
  // approval state (web ParentHomeV2 parity). NOT_FOUND means no IEP on file.
  const iepTeam = useData<Awaited<ReturnType<typeof api.getIepTeam>>["data"] | null>(
    () => (activeLearnerId ? api.getIepTeam(activeLearnerId) : present<null>(null)),
    [activeLearnerId],
    null,
  );
  // Legacy brain readiness remains the fallback when the canonical
  // onboarding projection is unavailable (web ParentHomeV2 parity).
  const readiness = useData<Awaited<ReturnType<typeof api.getBrainCloneReadiness>>["data"] | null>(
    () => (activeLearnerId ? api.getBrainCloneReadiness(activeLearnerId) : present<null>(null)),
    [activeLearnerId],
    null,
  );
  const onboarding = useData<AdaptiveOnboardingProjectionV1 | null>(
    () => (activeLearnerId ? getAdaptiveOnboardingProjection(activeLearnerId) : present<null>(null)),
    [activeLearnerId],
    null,
  );
  // Open Main Brain findings — rebaseline_due / stale_evidence feed the inbox
  // as the assessment/data-requirement task source.
  const findings = useData<MainBrainFinding[]>(
    () => (activeLearnerId ? api.listFindings(activeLearnerId) : present<MainBrainFinding[]>([])),
    [activeLearnerId],
    [],
  );
  // CANONICAL baseline readiness (ADR 0014): when the learner still needs the
  // baseline AND the server says waiting_for_required_inputs, the first-run
  // card must tell the truth — "AIVO is waiting", routing the parent to the
  // Readiness Center — instead of offering a start that would 409.
  const baselineReadiness = useData<Awaited<ReturnType<typeof api.getBaselineReadiness>>["data"] | null>(
    () => (activeLearnerId ? api.getBaselineReadiness(activeLearnerId) : present<null>(null)),
    [activeLearnerId],
    null,
  );

  const open = (l: Learner) => {
    setActiveLearnerId(l.id);
    setDetail({ kind: "learner", id: l.id, title: `${l.firstName} ${l.lastName}` });
    setScreen("learner-detail");
  };

  // Stamp of the last successful dashboard read — ages honestly instead of
  // claiming "just now" forever (web ParentHomeV2 parity).
  const dashReadAt = React.useMemo(
    () => dash.status === "success" ? new Date() : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dash.status, dash.data],
  );

  // ── Home composition (board 1g) ───────────────────────────────────────────
  if (!rosterView) {
    // Time-of-day greeting (board 1a/1g parity with web).
    const hour = new Date().getHours();
    const greetingKey =
      hour < 12 ? "greetingMorning" : hour < 18 ? "greetingAfternoon" : "greetingEvening";
    const greeting = tp(greetingKey, { name: currentUser?.firstName ?? t("there") });
    const switcher = <LearnerSwitcher list={list} activeId={activeLearnerId} onPick={setActiveLearnerId} workspace />;

    // Roster still resolving — structure-true skeleton under the one greeting.
    if (r.status === "loading") {
      return (
        <View style={{ backgroundColor: WORKSPACE.canvas }}>
          <HomeContextHeader greeting={greeting} workspace />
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
      const openAdaptive = (subview: "memories" | "this-week" | "plan-changes" | "digest") => {
        const suffix = subview;
        navigate("parent-adaptive", {
          detail: activeDetail,
          intent: navIntent({
            canonicalPath: `/parent/learners/${encodeURIComponent(active.id)}/${suffix}`,
            role: "parent",
            screen: "parent-adaptive",
            params: { learnerId: active.id },
            subview,
            parentDestination: "home",
          }),
        });
      };

      // parent-home-learner-<id>: E2E anchor (spec §6) on every composition of
      // the ACTIVE learner's home. The redesigned home has no state-independent
      // name-bearing copy (the primary card changes with server state), so the
      // scoping truth E2E-PAR-01 pins — "whose home is this?" — is exposed as
      // the same activeLearnerId every module read is keyed by. (Written as an
      // inline template at every site: the flow audit resolves dynamic testID
      // prefixes from the attribute expression itself.)

      // Match web: the canonical projection takes precedence over legacy
      // readiness/roster state. Wait for both before showing a live CTA.
      if (readiness.status === "loading" || onboarding.status === "loading") {
        return (
          <View testID={`parent-home-learner-${active.id}`} style={{ backgroundColor: WORKSPACE.canvas }}>
            <HomeContextHeader greeting={greeting} switcher={switcher} workspace />
            <HomeSkeleton />
          </View>
        );
      }

      // The shared resolver prefers canonical stages, then brain readiness,
      // then the roster heuristic if neither read supplies an answer.
      const readinessSources =
        readiness.status === "success" ? (readiness.data?.sources ?? null) : null;
      const discoveryResultsReady = discoveryAwaitingApproval(
        baselineReadiness.status === "success" ? baselineReadiness.data : null,
        readinessSources,
      );
      // D12: an unknown status keeps the fallback it had as the setup_needed
      // placeholder (only the badge changed).
      const needsBaseline = resolveNeedsBaseline(
        readinessSources,
        active.status === "setup_needed" || active.status === "unknown",
        onboarding.status === "success" ? (onboarding.data ?? null) : null,
      );

      // First-run (board 1b): the baseline card IS the home — no zeros, no
      // stats, one quiet line where the story will grow.
      if (needsBaseline) {
        // The canonical readiness projection decides WHICH first-run card
        // renders (start vs honest waiting) — never decide before it answers,
        // or a live "Start" CTA flashes on a gated baseline. A FAILED read
        // falls through to the start card: the server still enforces the gate
        // (409 → the child-safe waiting screen), so failing open here never
        // fabricates a start.
        if (baselineReadiness.status === "loading") {
          return (
            <View testID={`parent-home-learner-${active.id}`} style={{ backgroundColor: WORKSPACE.canvas }}>
              <HomeContextHeader greeting={greeting} switcher={switcher} workspace />
              <HomeSkeleton />
            </View>
          );
        }
        if (
          baselineReadiness.status === "success" &&
          baselineReadiness.data &&
          hasGuardianConsentBlocker(baselineReadiness.data)
        ) {
          // FD-1: discovery waits on guardian consent — say so and link
          // straight to the consent step instead of a generic waiting card.
          return (
            <View testID={`parent-home-learner-${active.id}`} style={{ backgroundColor: WORKSPACE.canvas }}>
              <HomeContextHeader greeting={greeting} switcher={switcher} workspace />
              <PrimaryActionCard
                flat
                workspace
                icon="check"
                eyebrow={tConsent("eyebrow")}
                title={tConsent("title")}
                why={tConsent("body", { learner: name })}
                ctaLabel={tConsent("cta")}
                ctaTestID="parent-home-guardian-consent-cta"
                onAct={() => navigate("onboarding", { detail: { ...activeDetail, startAt: "consent" } })}
                reassurance={tConsent("reassurance")}
              />
            </View>
          );
        }
        const waitingForInputs =
          baselineReadiness.status === "success" &&
          baselineReadiness.data?.status === "waiting_for_required_inputs";
        if (waitingForInputs) {
          // Honest waiting state: the required care-team inputs aren't
          // confirmed yet, so the PARENT is routed to the Readiness Center
          // (board 1d), which names the missing inputs and starts discovery
          // once they are in — the learner-facing waiting screen stays in
          // Baseline. Discovery preparation is optional (owner decision) and
          // never the gate, so it stays a side path (learner detail), not
          // this CTA.
          return (
            <View testID={`parent-home-learner-${active.id}`} style={{ backgroundColor: WORKSPACE.canvas }}>
              <HomeContextHeader greeting={greeting} switcher={switcher} workspace />
              <PrimaryActionCard
                flat
                workspace
                icon="refresh"
                eyebrow={t("baselineWaitingEyebrow")}
                title={t("baselineWaitingTitle", { name })}
                why={t("baselineWaitingBody")}
                ctaLabel={t("baselineWaitingCta")}
                ctaTestID="parent-home-baseline-readiness-cta"
                onAct={() => navigate("readiness", { detail: activeDetail })}
                reassurance={t("baselineWaitingReassurance", { name })}
              />
              <HomeMobileSection>
                <CompactEmptyState icon="check" message={tp("story.noActivity", { name })} />
              </HomeMobileSection>
            </View>
          );
        }
        return (
          <View testID={`parent-home-learner-${active.id}`} style={{ backgroundColor: WORKSPACE.canvas }}>
            <HomeContextHeader greeting={greeting} switcher={switcher} workspace />
            <PrimaryActionCard
              flat
              workspace
              icon="check"
              eyebrow={tp("firstRun.eyebrow")}
              title={tp("firstRun.title", { name })}
              why={tp("firstRun.body", { name })}
              ctaLabel={tp("firstRun.startBaseline")}
              ctaTestID="parent-home-baseline-start-cta"
              onAct={() => navigate("onboarding", { detail: activeDetail })}
              reassurance={tp("firstRun.stepBaselineWhy")}
            />
            <HomeMobileSection>
              <CompactEmptyState icon="check" message={tp("story.noActivity", { name })} />
            </HomeMobileSection>
          </View>
        );
      }

      // Only the composite dashboard read gates the skeleton (web parity);
      // everything else degrades module-level.
      if (dash.status === "loading") {
        return (
          <View testID={`parent-home-learner-${active.id}`} style={{ backgroundColor: WORKSPACE.canvas }}>
            <HomeContextHeader greeting={greeting} switcher={switcher} workspace />
            <HomeSkeleton />
          </View>
        );
      }

      const dashFailed = dash.status === "error";
      const engagement = dashFailed ? undefined : dash.data?.engagement;
      const runs: { status: string; title: string; subject?: string; tutorId?: string }[] =
        dashFailed ? [] : (dash.data?.lessonRuns ?? []);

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
      // Server-computed approval state only — never derived from goal data.
      // Only PARENT-role signature rows drive this parent-facing rung: a
      // case manager's pending signature is the team's task, not something
      // the parent can "Read & sign".
      const approval = iepTeam.status === "success" ? iepTeam.data?.approval ?? null : null;
      const signaturesWaiting =
        approval && !approval.signaturesComplete
          ? approval.members.filter(
              (m) => m.active && m.role === "parent" && m.signatureRequired && !m.signed,
            ).length
          : 0;
      // Assessment/data-requirement inbox source (doc 04): server-projected
      // parent copy only.
      const assessmentFinding = (findings.data ?? []).find(
        (f) => f.status === "open" && (f.findingType === "rebaseline_due" || f.findingType === "stale_evidence"),
      );
      // A failed task source means the inbox state is UNKNOWN — never render
      // an all-clear built from errored reads (web ParentHomeV2 parity).
      // NOT_FOUND on the IEP team read is a real no-IEP answer, not a failure.
      const iepTeamFailed =
        iepTeam.status === "error" && iepTeam.error?.code !== "NOT_FOUND";
      const failedTaskSources = [
        ...[brainTasks, recs, sessions, convos, findings].filter((r) => r.status === "error"),
        ...(iepTeamFailed ? [iepTeam] : []),
      ];
      const taskSourcesPending = [brainTasks, recs, sessions, convos, findings, iepTeam].some(
        (source) => source.status === "loading",
      );
      const taskStateUnknown = failedTaskSources.length > 0 || taskSourcesPending;
      const retryTaskSources = () => failedTaskSources.forEach((r) => r.reload?.());

      const primaryKind = resolveParentPrimary({
        // Unreachable here (needsBaseline rendered the first-run card above)
        // — passed anyway so the ladder input is never a lie.
        needsBaseline,
        brainReviewPending: Boolean(brainReviewTask),
        profileAckPending: Boolean(profileAckTask),
        recommendationPending: pendingRecs.length > 0,
        iepSignatureRequired: signaturesWaiting > 0,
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
        taskStateUnknown,
      });

      const inboxTasks = buildInboxTasks({
        tp,
        primaryKind,
        openTasks,
        pendingRecs,
        signaturesWaiting,
        assessmentFinding,
        upcoming,
        unread: (convos.data ?? []).filter((c) => c.unread > 0 && !c.archived),
      });

      // Genuine numbers only: a failed dashboard renders the labeled partial
      // state below, never zero-defaulted chips — and a counter missing off
      // the wire drops ITS chip rather than feeding `undefined` into an ICU
      // {count} argument (a render throw in dev, recovery copy in prod).
      const finiteCount = (n: number | null | undefined): n is number =>
        typeof n === "number" && Number.isFinite(n);
      const metrics: MetricChipData[] = engagement
        ? [
            ...(finiteCount(engagement.currentStreakDays)
              ? [
                  {
                    key: "streak",
                    icon: "progress",
                    value: tp("today.streakValue", { count: engagement.currentStreakDays }),
                    label: tp("today.streakLabel"),
                    a11yLabel: tp("today.streakAria", { count: engagement.currentStreakDays }),
                  },
                ]
              : []),
            ...(finiteCount(engagement.lessonsToday)
              ? [
                  {
                    key: "lessons",
                    value: String(engagement.lessonsToday),
                    label: tp("today.lessonsLabel"),
                    a11yLabel: tp("today.lessonsAria", { count: engagement.lessonsToday }),
                  },
                ]
              : []),
            ...(finiteCount(engagement.minutesToday)
              ? [
                  {
                    key: "minutes",
                    value: String(engagement.minutesToday),
                    label: tp("today.minutesLabel"),
                    a11yLabel: tp("today.minutesAria", { count: engagement.minutesToday }),
                  },
                ]
              : []),
          ]
        : [];
      const activeRun = runs.find((run) => run.status === "in_progress");
      // Only workable assignments count as "to support" (doc 13).
      const hwCount = (homework.data ?? []).filter((h) => isOpenHomework(h.status)).length;

      // Insight (L3): only when the task center surfaced nothing — an open
      // brain task already IS the insight, promoted to L1/L2.
      const latestInsight =
        openTasks.length === 0 ? (insight.data ?? []).find((e) => e.parentFacingSummary) : undefined;
      // Wire data arrives unvalidated — a dashboard success without `week`
      // must degrade to zero, never throw mid-render.
      const activeDays: number = engagement?.week?.filter?.((d) => d.active).length ?? 0;
      const hasActivity = activeDays > 0 || runs.some((run) => run.status === "completed");

      const openInboxTask = (task: HomeTask) => {
        if (!task.screen) return;
        // Learner-scoped destinations carry the active learner's detail ref so
        // popping back restores the learner the entry was rendered for —
        // and so Onboarding resumes THIS learner's assessment/baseline
        // instead of opening the add-a-learner form, and the IEP review
        // resolves THIS learner's plan.
        const learnerScoped = new Set(["brain", "learner-detail", "onboarding", "iep-review"]);
        navigate(task.screen, learnerScoped.has(task.screen) ? { detail: activeDetail } : undefined);
      };

      // NOTE (board 1g): no summaryBits sentence, no roster list, no
      // add-learner CTA here — those live in the Learners tab (rosterView) and
      // the legacy path. The weekly tutor-time meter is deliberately OUT of the
      // recomposed home: plan usage is L4 and the mobile quiet meter ships with
      // the billing surface.
      return (
        <View testID={`parent-home-learner-${active.id}`} style={{ backgroundColor: WORKSPACE.canvas }}>
          <HomeContextHeader
            greeting={greeting}
            switcher={switcher}
            workspace
            freshness={dashFailed ? { unavailable: true } : { readAt: dashReadAt }}
          />
          <LxCapabilityLinks variant="parent" learnerId={active.id} />
          <LearnerDetailsCardNative learnerId={active.id} name={name} onOpen={() => navigate("learner-edit", { detail: activeDetail })} />
          <View style={s.adaptiveLinks}>
            <Pressable accessibilityRole="button" onPress={() => openAdaptive("this-week")}><Text style={s.adaptiveLink}>{adaptiveT("common.viewOverview")}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => openAdaptive("plan-changes")}><Text style={s.adaptiveLink}>{adaptiveT("common.viewPlanChanges")}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => openAdaptive("digest")}><Text style={s.adaptiveLink}>{adaptiveT("common.viewDigest")}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => openAdaptive("memories")}><Text style={s.adaptiveLink}>{memoryT("title")}</Text></Pressable>
          </View>

          <PrimaryActionCard
            flat
            workspace
            icon={primary.icon}
            title={primary.title}
            why={primary.why}
            ctaLabel={primary.ctaLabel}
            onAct={() => navigate(primary.screen, primary.withDetail ? { detail: activeDetail } : undefined)}
            reassurance={primary.reassurance}
          />

          {/* Activation v2 (F2): the progressive Brain Clone setup checklist —
              the full methodology as invitations after first value, replacing
              the nine-station blocking wizard. Flag-gated; every status is a
              real read (useSetupChecklist) and item routes are existing
              destinations. */}
          {activationV2Enabled() ? (
            <HomeMobileSection>
              <ActivationSetupChecklist
                learnerId={active.id}
                learnerName={name}
                userId={parentId}
                onOpen={(id: ChecklistItemId) => {
                  if (id === "assessment") navigate("assessment", { detail: activeDetail });
                  else if (id === "baseline") navigate("readiness", { detail: activeDetail });
                  else if (id === "careTeam" || id === "secondParent") navigate("care-team", { detail: activeDetail });
                  else if (id === "iep") navigate("iep-review", { detail: activeDetail });
                  else if (id === "review") navigate("brain", { detail: activeDetail });
                  else navigate("onboarding", { detail: activeDetail }); // pin: the PinStep lives in the wizard
                }}
              />
            </HomeMobileSection>
          ) : null}

          <HomeMobileSection>
            <PriorityInbox
              flat
              tasks={inboxTasks}
              pending={taskSourcesPending}
              workspace
              visibleCount={2}
              onOpenTask={openInboxTask}
              onOpenAll={() => navigate("notifications")}
              degraded={
                taskStateUnknown
                  ? { message: tp("inbox.sourcesUnavailable"), onRetry: retryTaskSources }
                  : undefined
              }
            />
          </HomeMobileSection>

          {discoveryResultsReady ? (
            <Pressable
              testID="parent-discovery-results-ready"
              accessibilityRole="button"
              onPress={() => navigate("discovery-review", {
                detail: activeDetail,
                intent: navIntent({
                  canonicalPath: `/onboarding/brain-review?learnerId=${encodeURIComponent(active.id)}`,
                  role: "parent",
                  screen: "discovery-review",
                  params: { learnerId: active.id },
                  query: { learnerId: active.id },
                  parentDestination: "home",
                }),
              })}
              style={{ marginHorizontal: SPACE.lg, marginBottom: SPACE.md, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: C.white, borderWidth: 1, borderColor: C.teal }}
            >
              <Text style={{ color: C.ink, fontFamily: FONT.bodyBold }}>{tp("discoveryResultsReady")}</Text>
              <Text style={{ marginTop: 4, color: C.teal, fontFamily: FONT.bodyBold }}>{tp("reviewDiscovery")}</Text>
            </Pressable>
          ) : null}
          <HomeMobileSection>
            <HomeSectionHeader title={th("today")} workspace />
            {dashFailed ? (
              <PartialDataState message={tf("unavailable")} onRetry={dash.reload} />
            ) : (
              <>
                <MetricChipRow metrics={metrics} />
                {activeRun ? (
                  <View style={s.inLessonRow}>
                    <View style={s.inLessonDot} />
                    <Text style={s.inLessonText} numberOfLines={1}>
                      {activeRun.subject && activeRun.tutorId
                        ? tp("today.inLessonNowWith", {
                            subject: tTutors(`subjects.${activeRun.subject}`),
                            tutor: tTutors(activeRun.tutorId),
                          })
                        : tp("today.inLessonNow", { title: activeRun.title })}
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
                      {tp("today.homeworkRow", { count: hwCount })}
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
                <Text style={s.insightText}>{tp("story.noticed", { text: latestInsight.parentFacingSummary })}</Text>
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
              <CompactEmptyState icon="brain" message={th("stillGatheringEvidence")} />
            </HomeMobileSection>
          ) : null}
        </View>
      );
    }
    // No resolvable learner (empty roster or a failed roster read): fall
    // through to the roster composition — its DataState carries the honest
    // error/empty states and the one allowed onboarding action (add learner).
  }

  return (
    <View>
      <Text style={s.title}>{rosterView ? t("yourLearners") : t("greeting", { name: currentUser?.firstName ?? t("there") })}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {!rosterView ? <LxCapabilityLinks variant="parent" learnerId={activeLearnerId || undefined} /> : null}
      {/* Multi-learner families: the same chip row every other guardian surface
          renders, so "whose data is this?" is answered on the screen itself. */}
      <LearnerSwitcher list={list} activeId={activeLearnerId} onPick={setActiveLearnerId} />
      <Pressable
        onPress={() => setScreen("onboarding")}
        accessibilityRole="button"
        style={s.addBtn}
        // Contract id: iOS flattens this Pressable to a single "＋ Add a learner"
        // label, so the copy on its own never full-matches there.
        testID="parent-add-learner"
      >
        <Text style={s.addPlus}>＋</Text>
        <Text style={s.addText}>{t("addLearner")}</Text>
      </Pressable>

      <ResultState<Learner[]> r={r} isEmpty={(d) => !d || d.length === 0}>
        {(learners) => (
          <View style={[{ gap: SPACE.md, marginTop: SPACE.xs }, tablet && { flexDirection: "row", flexWrap: "wrap" }]}>
            {learners.map((l) => (
              <Pressable
                key={l.id}
                onPress={() => open(l)}
                accessibilityRole="button"
                accessibilityLabel={t("openLearner", { name: `${l.firstName} ${l.lastName}` })}
                style={tablet ? { flexBasis: "48%", flexGrow: 1 } : undefined}
              >
                <MobileCard>
                  <View style={s.row}>
                    <Avatar text={initialsFor(l.firstName, l.lastName)} size={46} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.sm }}>
                        <Text style={s.name} numberOfLines={1}>{[l.firstName, l.lastName].filter((p) => p && p.trim()).join(" ")}</Text>
                        {l.hasIep ? <StatusBadge label={t("iepTag")} tone="info" /> : null}
                      </View>
                      {/* Shared normalized meta (§05): never Age 0, never Grade Grade, never undefined. */}
                      <Text style={s.meta} numberOfLines={1}>{learnerMetaLine(tMeta, l)}</Text>
                    </View>
                    <RosterStatusBadge status={l.status} label={t} />
                    <Icon name="chevron" size={16} color={C.muted} />
                  </View>
                </MobileCard>
              </Pressable>
            ))}
          </View>
        )}
      </ResultState>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Home builders — web ParentHomeV2 parity, native screen ids          */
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
  taskStateUnknown,
}: {
  kind: ParentPrimaryKind;
  tp: TFn;
  name: string;
  brainTask?: BrainTask;
  firstRec?: Recommendation;
  meeting?: Session;
  lessonActive: boolean;
  /** A task-source read failed — "nothing needs your attention" is unprovable. */
  taskStateUnknown?: boolean;
}): PrimaryContent {
  switch (kind) {
    case "baseline":
      // Doc-04 rung 1 (defensive: first-run normally renders its own card).
      // The mobile onboarding flow chains assessment → baseline.
      return {
        icon: "check",
        title: tp("primary.baseline.title", { name }),
        why: tp("primary.baseline.why", { name }),
        ctaLabel: tp("primary.baseline.cta"),
        screen: "onboarding",
        withDetail: true,
      };
    case "brainReview":
    case "profileAck":
      return {
        icon: "brain",
        title: brainTask?.title || tp("primary.brainReview.title", { name }),
        why: brainTask?.body || tp("primary.brainReview.why"),
        ctaLabel: kind === "brainReview" ? tp("primary.brainReview.cta") : tp("primary.profileAck.cta"),
        reassurance: tp("primary.brainReview.reassurance"),
        screen: "brain",
        withDetail: true,
      };
    case "recommendation":
      return {
        icon: "brain",
        title: tp("primary.recommendation.title", { title: firstRec?.title ?? "" }),
        why: firstRec?.summary,
        ctaLabel: tp("primary.recommendation.cta"),
        screen: "brain",
        withDetail: true,
      };
    case "iepSignature":
      // Web parity: the signature CTA routes to ParentIepReview ("iep-review",
      // the mobile twin of /parent/learners/[id]/iep) — the screen that
      // actually captures signatures.
      return {
        icon: "notes",
        title: tp("primary.iepSignature.title", { name }),
        why: tp("primary.iepSignature.why"),
        ctaLabel: tp("primary.iepSignature.cta"),
        screen: "iep-review",
        withDetail: true,
      };
    case "meetingSoon":
      return {
        icon: "calendar",
        title: tp("primary.meetingSoon.title", { title: meeting?.title ?? "" }),
        why: meeting ? tp("primary.meetingSoon.why", { time: timeLabel(meeting.startsAt) }) : undefined,
        ctaLabel: tp("primary.meetingSoon.cta"),
        screen: "sessions",
      };
    case "openLearning":
      return {
        icon: "shield",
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
        icon: "progress",
        title: tp("primary.seeProgress.title", { name }),
        // "Nothing needs your attention" may only be claimed when every task
        // source actually answered (doc 13 — no false all-clear).
        why: taskStateUnknown ? undefined : tp("primary.seeProgress.why"),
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
  signaturesWaiting,
  assessmentFinding,
  upcoming,
  unread,
}: {
  tp: TFn;
  primaryKind: ParentPrimaryKind;
  openTasks: BrainTask[];
  pendingRecs: Recommendation[];
  signaturesWaiting: number;
  /** Open rebaseline_due / stale_evidence finding (doc 04 assessment source). */
  assessmentFinding?: MainBrainFinding;
  upcoming: Session | undefined;
  unread: Conversation[];
}): HomeTask[] {
  const tasks: HomeTask[] = [];

  // Assessment / data requirement: a fresh skills check is due. The context
  // is the server-projected parent explanation — never client-invented. The
  // mobile baseline runs inside the onboarding flow.
  if (assessmentFinding) {
    tasks.push({
      id: `finding:${assessmentFinding.id}`,
      category: "required",
      icon: "home",
      title: tp("inbox.rebaseline"),
      context: assessmentFinding.explanation || undefined,
      actionLabel: tp("inbox.start"),
      screen: "onboarding",
    });
  }

  // IEP signature (server-computed approval state), unless promoted to L1.
  if (signaturesWaiting > 0 && primaryKind !== "iepSignature") {
    tasks.push({
      id: "iep:signature",
      category: "required",
      icon: "notes",
      title: tp("iepSignature.title"),
      context: tp("iepSignature.waiting", { count: signaturesWaiting }),
      statusChip: tp("iepSignature.chip"),
      actionLabel: tp("iepSignature.cta"),
      screen: "iep-review",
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
      icon: "brain",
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
        icon: "brain",
        title: tp("inbox.recommendation", { title: rec.title }),
        context: rec.summary,
        actionLabel: tp("inbox.seeWhy"),
        screen: "brain",
      });
    }
  }

  if (upcoming && primaryKind !== "meetingSoon" && isToday(upcoming.startsAt)) {
    tasks.push({
      id: `session:${upcoming.id}`,
      category: "due",
      icon: "calendar",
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
      icon: "messages",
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
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 14, color: C.muted, marginBottom: 14 },
  adaptiveLinks: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, marginVertical: 10 },
  adaptiveLink: { color: C.primary, fontSize: 14, fontWeight: "800", paddingVertical: SPACE.sm, paddingHorizontal: 10, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.md },
  name: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink },
  meta: { fontSize: 12, color: C.muted, marginTop: 2 },
  addBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACE.sm, borderWidth: 1.5, borderColor: C.primaryLight, borderStyle: "dashed", borderRadius: RADIUS.md, paddingVertical: 13, marginBottom: 14 },
  addPlus: { color: C.primary, fontWeight: "800", fontSize: 18, lineHeight: 20 },
  addText: { color: C.primary, fontWeight: "800", fontSize: 14 },

  // Home (board 1g)
  inLessonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    alignSelf: "flex-start",
    backgroundColor: C.successWash,
    borderWidth: 1,
    borderColor: C.successBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACE.md,
    paddingVertical: 7,
    marginTop: 10,
  },
  inLessonDot: { width: 7, height: 7, borderRadius: RADIUS.chip, backgroundColor: C.green },
  inLessonText: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.successInkDeep, flexShrink: 1 },
  hwRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACE.sm,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: WORKSPACE.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginTop: 10,
    minHeight: 48,
  },
  hwText: { fontFamily: FONT.adultBold, fontSize: 14, color: WORKSPACE.ink, flexShrink: 1 },
  insightCard: {
    backgroundColor: WORKSPACE.panel,
    borderWidth: 1,
    borderColor: WORKSPACE.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: SPACE.md,
  },
  insightText: { fontFamily: FONT.adult, fontSize: 14, color: WORKSPACE.ink, lineHeight: 19 },
  insightLink: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: WORKSPACE.primary, marginTop: 6 },
});


/** Flag-gated F2 checklist wrapper — real-read statuses via useSetupChecklist. */
function ActivationSetupChecklist({
  learnerId,
  learnerName,
  userId,
  onOpen,
}: {
  learnerId: string;
  learnerName: string;
  userId: string;
  onOpen: (id: ChecklistItemId) => void;
}) {
  const { items, snapshotAnswerCount } = useSetupChecklist(learnerId, userId);
  return (
    <SetupChecklist
      learnerName={learnerName}
      items={items}
      snapshotAnswerCount={snapshotAnswerCount}
      onOpen={onOpen}
    />
  );
}
