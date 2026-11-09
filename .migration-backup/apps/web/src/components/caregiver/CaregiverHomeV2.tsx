"use client";

/**
 * Caregiver home — Role Home Framework recomposition (board 1f, docs 03/08).
 * The only caregiver home — the legacy banner+KPI composition was retired in
 * the W6 cleanup.
 *
 * A permission-aware SUPPORT view, not a smaller parent dashboard:
 *   context header (greeting, freshness, one switcher) → scope chip row
 *   (fixes C1: the permanent amber banner becomes a quiet pill; amber shows
 *   ONLY for suspended/revoked) → L1 PrimaryActionCard resolved by the
 *   caregiver ladder → L3 shared week summary + upcoming (each mounted ONLY
 *   when its permission is granted — restricted = absent, board 1m) → ONE
 *   consolidated AccessRestrictedState row → L4 encouragement + quick
 *   actions (fixes C4: short stack, C5/C6).
 *
 * Scope plumbing (PR3-P1-07) is honored, never re-derived: the
 * CaregiverScopeProvider owns grants, the active learner, effective
 * permissions and suspension/revocation. Multiple grants with no deliberate
 * pick mount NOTHING learner-scoped — no read fires before the choice.
 */

import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  Dumbbell,
  FileText,
  Heart,
  MessageCircle,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Star,
  ThumbsUp,
} from "lucide-react";
import type {
  ActivityEvent,
  HomeworkAssignment,
  LearnerEngagement,
  Result,
  Session,
} from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { READ_TIMEOUT_MS } from "@/lib/api/wire/timeout";
import { useRoleTaskFeed } from "@/components/home/useRoleTaskFeed";
import { hasKind, hasUnreadableKinds } from "@aivo/role-tasks";
import { cn } from "@/lib/cn";
import { weekdayNarrow } from "@/lib/time";
import { sourceState } from "@/components/home/contract";
import { useToast } from "@/components/primitives/Toast";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { AccessRevoked } from "@/components/states";
import { Skeleton } from "@/components/states/Skeleton";
import { HomePrimaryAction } from "@/components/home/HomePrimaryAction";
import {
  AccessRestrictedState,
  CompactEmptyState,
  ContextSwitcher,
  HomeContextHeader,
  HomeSectionHeader,
  HomeSkeleton,
  PartialDataState,
  PrimaryActionCard,
  PriorityInbox,
  RoleHomeShell,
  RoleQuickActions,
  dateTimeLabel,
  isOpenHomework,
  isToday,
  nextUpcomingSession,
  presentCaregiverPrimary,
  resolveCaregiverPrimary,
  resolveTaskAction,
  trackHomeEvent,
  type ContextOption,
  type HomeTask,
} from "@/components/home";
import { useCaregiverScope } from "./CaregiverScope";
import { CaregiverAccessBanner } from "./CaregiverAccessBanner";

/* The same catalogue keys the legacy home views and PermissionGuarded gate on. */
const PERM_PROGRESS = "caregiver.progress.view";
const PERM_ASSIGNMENTS = "caregiver.assignments.view";
const PERM_SCHEDULE = "caregiver.schedule.view";
const PERM_REPORTS = "caregiver.reports.view";

export function CaregiverHomeV2({ name }: { name: string }) {
  const t = useTranslations("caregiver.home");
  const tca = useTranslations("caregiver");
  const tc = useTranslations("common");
  const th = useTranslations("home.common");
  const scopeCopy = useTranslations("d1Routes.caregiverScope");
  const locale = useLocale();
  const scope = useCaregiverScope();
  const dateLine = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
  const header = (
    <HomeContextHeader
      greeting={name ? t("greeting", { name }) : t("greetingNoName")}
      dateLine={dateLine}
    />
  );

  if (scope.status === "loading") return <HomeSkeleton label={th("loadingHome")} />;
  if (scope.status === "error") {
    return (
      <RoleHomeShell
        role="caregiver"
        header={header}
        primary={<HomePrimaryAction href="/caregiver/learners">{scopeCopy("allLearners")}</HomePrimaryAction>}
        story={
          <ErrorState
            title={tc("states.errorTitle")}
            body={tc("states.errorBody")}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
            onRetry={scope.reload}
          />
        }
      />
    );
  }
  if (scope.status === "no-access") {
    // Honest card — no fabricated learner, no fake modules behind it.
    return (
      <RoleHomeShell
        role="caregiver"
        header={header}
        primary={<HomePrimaryAction href="/caregiver/learners">{scopeCopy("allLearners")}</HomePrimaryAction>}
        story={<EmptyState title={tca("noAccessTitle")} body={tca("noAccessBody")} />}
      />
    );
  }

  const inviter = scope.invitingParentName ?? tc("theParent");

  if (scope.revoked) {
    // Cached nothing, honest exit — the surface never quietly swaps learners.
    return (
      <RoleHomeShell
        role="caregiver"
        header={header}
        primary={<HomePrimaryAction href="/caregiver/learners">{scopeCopy("allLearners")}</HomePrimaryAction>}
        story={
          <AccessRevoked
            learnerName={scope.activeLearner ? scope.nameFor(scope.activeLearner.learnerId) : null}
            contact={inviter}
          />
        }
      />
    );
  }

  if (scope.suspended) {
    // The ONLY content besides the header — the amber banner earns its color.
    const learnerLabel =
      (scope.activeLearner ? scope.nameFor(scope.activeLearner.learnerId) : null) ??
      tc("aLearner");
    return (
      <RoleHomeShell
        role="caregiver"
        header={
          <HomeContextHeader
            greeting={name ? t("greeting", { name }) : t("greetingNoName")}
            dateLine={dateLine}
            switcher={<CaregiverLearnerSwitcher />}
          />
        }
        primary={<HomePrimaryAction href="/caregiver/learners">{scopeCopy("allLearners")}</HomePrimaryAction>}
        story={<CaregiverAccessBanner learnerLabel={learnerLabel} />}
      />
    );
  }

  if (!scope.activeLearnerId) {
    // Multiple grants, no deliberate pick (PR3-P1-07): header + the pick
    // card, and NOTHING else mounts — no learner-scoped read fires until
    // the caregiver chooses.
    return (
      <RoleHomeShell
        role="caregiver"
        header={header}
        primary={<HomePrimaryAction href="/caregiver/learners">{scopeCopy("allLearners")}</HomePrimaryAction>}
        story={<GrantPickCard />}
      />
    );
  }

  return (
    <>
      {/* Announcer lives OUTSIDE the keyed subtree — a live region that
          remounts with the content it announces never fires (doc 14). */}
      <CaregiverSwitchAnnouncer
        learnerId={scope.activeLearnerId}
        name={scope.nameFor(scope.activeLearnerId) ?? tc("aLearner")}
      />
      <CaregiverHomeV2Content
        key={scope.activeLearnerId}
        name={name}
        learnerId={scope.activeLearnerId}
        dateLine={dateLine}
      />
    </>
  );
}

/** Polite announcement on learner switch only — silent on first mount. */
function CaregiverSwitchAnnouncer({ learnerId, name }: { learnerId: string; name: string }) {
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
/* Per-learner content — mounts only after a settled, active grant     */
/* ------------------------------------------------------------------ */

function CaregiverHomeV2Content({
  name,
  learnerId,
  dateLine,
}: {
  name: string;
  learnerId: string;
  dateLine: string;
}) {
  const scopeCopy = useTranslations("d1Routes.caregiverScope");
  const t = useTranslations("caregiver.home");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const th = useTranslations("home.common");
  const locale = useLocale();
  const { toast } = useToast();
  const { has, nameFor, invitingParentName } = useCaregiverScope();

  // The child's real name, or a localized stand-in — never an id fragment.
  const learnerName = nameFor(learnerId) ?? tc("aLearner");
  const inviter = invitingParentName ?? tc("theParent");

  const canProgress = has(PERM_PROGRESS);
  const canAssignments = has(PERM_ASSIGNMENTS);
  const canSchedule = has(PERM_SCHEDULE);
  const canReports = has(PERM_REPORTS);

  // Leak-proof read guard (board 1m), mirroring the legacy `scoped()` helper:
  // a read the caregiver is not granted NEVER fires — it resolves an explicit
  // empty so the module settles instead of spinning forever, and the module's
  // JSX is gated on the same permission so nothing renders either.
  const granted =
    <T,>(allowed: boolean, fetcher: (id: string) => Promise<Result<T>>, empty: T) =>
    (): Promise<Result<T>> =>
      allowed ? fetcher(learnerId) : Promise.resolve({ status: "success" as const, data: empty });

  const engagement = useResult<LearnerEngagement | null>(
    granted<LearnerEngagement | null>(canProgress, (id) => api.getLearnerEngagement(id), null),
    [learnerId, canProgress],
    { timeoutMs: READ_TIMEOUT_MS },
  );
  const feed = useResult<ActivityEvent[]>(
    granted<ActivityEvent[]>(canProgress, (id) => api.getActivityFeed(id), []),
    [learnerId, canProgress],
    { timeoutMs: READ_TIMEOUT_MS },
  );
  const homework = useResult<HomeworkAssignment[]>(
    granted<HomeworkAssignment[]>(canAssignments, (id) => api.listHomework(id), []),
    [learnerId, canAssignments],
    { timeoutMs: READ_TIMEOUT_MS },
  );
  const sessions = useResult<Session[]>(
    granted<Session[]>(canSchedule, (id) => api.listSessions(id), []),
    [learnerId, canSchedule],
    { timeoutMs: READ_TIMEOUT_MS },
  );

  /**
   * Cheers are REAL messages into a care-team thread (comms-svc) — never a
   * local fake success.
   *
   * GL-F07: this used to fetch ALL the caregiver's threads with no learner
   * filter, take `conversations.data?.[0]` — the most recently active
   * thread, whoever it was about — and then toast "cheer sent to <active
   * learner>". A caregiver with several learners, or several threads about
   * one, could send to a different valid thread than the one named back to
   * them. Membership authorization was never the issue: they are a
   * legitimate member of all of those threads, so "you may post here" did
   * not establish "this is the thread you meant".
   *
   * Now the threads are fetched FOR THE ACTIVE LEARNER, the destination is
   * shown before sending, an ambiguous case requires an explicit choice, and
   * the send carries the learner so the service verifies the destination.
   */
  const conversations = useResult(
    () => (learnerId ? api.listConversations(learnerId) : api.listConversations()),
    [learnerId],
    { timeoutMs: READ_TIMEOUT_MS },
  );
  /**
   * GL-F08: the real task feed. `observationRequested` was a hardcoded
   * `false`; the feed now states openly that nothing produces that kind.
   */
  const [allLearners, setAllLearners] = React.useState(false);
  const tasks = useRoleTaskFeed("caregiver", allLearners ? undefined : learnerId ?? undefined, allLearners || Boolean(learnerId));
  const learnerThreads = React.useMemo(
    () => (conversations.data ?? []).filter((c) => c.learnerId === learnerId),
    [conversations.data, learnerId],
  );
  const [chosenThreadId, setChosenThreadId] = React.useState<string | null>(null);
  const [cheerSent, setCheerSent] = React.useState(false);
  const [cheerPending, setCheerPending] = React.useState(false);
  const [lastCheer, setLastCheer] = React.useState<string | null>(null);
  const [cheerRecipient, setCheerRecipient] = React.useState<string | null>(null);
  const cheers = t.raw("cheers") as string[];

  // A thread chosen for a previous learner is not a destination for this one.
  React.useEffect(() => {
    setChosenThreadId((current) =>
      current && learnerThreads.some((c) => c.id === current) ? current : null,
    );
    setCheerSent(false);
  }, [learnerId, learnerThreads]);

  /**
   * Exactly one thread → that is the destination. More than one → the
   * caregiver chooses; guessing is the defect. None → say so.
   */
  const destination =
    learnerThreads.length === 1
      ? learnerThreads[0]
      : (learnerThreads.find((c) => c.id === chosenThreadId) ?? null);

  const sendCheer = async (cheer: string) => {
    if (cheerPending) return;
    if (learnerThreads.length === 0) {
      toast(t("cheerNoThread"), { tone: "error" });
      return;
    }
    if (!destination) {
      toast(t("cheerChooseThread"), { tone: "error" });
      return;
    }
    // Captured BEFORE the await: if the active learner changes mid-flight,
    // the confirmation must name who actually received it.
    const sentTo = destination.name;
    const sentForLearner = learnerId;
    setCheerPending(true);
    const res = await api.sendMessage(destination.id, cheer, sentForLearner ?? undefined);
    setCheerPending(false);
    if (res.status !== "success") {
      toast(
        res.error?.code === "learner_mismatch"
          ? t("cheerLearnerMismatch")
          : (errorText(res.error, tc("states.errorBody"))),
        { tone: "error" },
      );
      return;
    }
    setLastCheer(cheer);
    setCheerRecipient(sentTo);
    setCheerSent(true);
    // Names the THREAD it actually went to, not the learner the user happens
    // to have selected now.
    toast(t("cheerSentTo", { thread: sentTo }), { tone: "success" });
    window.setTimeout(() => setCheerSent(false), 2600);
  };

  // "Today's shared assignment to support" (doc 08): only OPEN assignments
  // created today may drive the rung — a COMPLETED/FAILED task, or last
  // week's, is not a support action.
  const activeHwToday = (homework.data ?? []).filter(
    (a) => isOpenHomework(a.status) && isToday(a.createdAt),
  );
  const nextSession = nextUpcomingSession(sessions.data ?? []);
  const todaysUpdate = (feed.data ?? []).find((e) => isToday(e.occurredAt));

  const taskFeed = tasks.data ?? null;
  const primaryKind = resolveCaregiverPrimary({
    /**
     * GL-F08: observation_requested has NO producer anywhere in the platform
     * — nothing writes a caregiver observation REQUEST
     * (caregiver_observations is the submission side only). The feed reports
     * that explicitly and this stays UNDEFINED, so the rung is skipped
     * without the home asserting there is nothing to do. It used to be a
     * hardcoded `false`, which said the same thing but hid the gap.
     */
    observationRequested: taskFeed ? hasKind(taskFeed, "observation_requested") : undefined,
    // These two remain the locally-derived reads the grants already allow;
    // the feed carries the same facts with per-record destinations.
    sharedAssignmentToday: canAssignments
      ? (taskFeed ? hasKind(taskFeed, "shared_assignment_today") : activeHwToday.length > 0)
      : false,
    upcomingSession: canSchedule
      ? (taskFeed ? hasKind(taskFeed, "upcoming_session") : Boolean(nextSession))
      : false,
    unreadSharedUpdate: canProgress && Boolean(todaysUpdate),
  });
  const primaryPresentation = presentCaregiverPrimary(primaryKind, taskFeed);
  const common = { role: "caregiver", actionType: primaryKind } as const;

  const primaryTask = primaryPresentation.task;
  const primaryHref =
    primaryPresentation.action?.status === "ok"
      ? primaryPresentation.action.href
      : undefined;

  const primary =
    primaryKind === "observationRequested" && primaryTask ? (
      <PrimaryActionCard
        {...common}
        icon={<FileText className="size-7" aria-hidden />}
        title={t("primaryObservation.title", {
          name: primaryTask.learnerName ?? t("primaryObservation.aLearner"),
        })}
        why={t("primaryObservation.why")}
        ctaLabel={primaryHref ? t("primaryObservation.cta") : scopeCopy("allLearners")}
        href={primaryHref ?? "/caregiver/learners"}
      />
    ) : primaryKind === "sharedAssignment" && primaryTask ? (
      <PrimaryActionCard
        {...common}
        icon={<BookOpen className="size-7" aria-hidden />}
        title={t("primaryAssignment.title", {
          name: primaryTask.learnerName ?? t("primaryObservation.aLearner"),
        })}
        why={t(primaryTask.labelKey, {
          ...(primaryTask.labelParams ?? {}),
          learner: primaryTask.learnerName ?? t("primaryObservation.aLearner"),
        })}
        ctaLabel={primaryHref ? t("primaryAssignment.cta") : scopeCopy("allLearners")}
        href={primaryHref ?? "/caregiver/learners"}
      />
    ) : primaryKind === "upcomingSession" && primaryTask ? (
      <PrimaryActionCard
        {...common}
        icon={<MessageCircle className="size-7" aria-hidden />}
        title={t("primarySession.title", {
          name: primaryTask.learnerName ?? t("primaryObservation.aLearner"),
        })}
        why={t(primaryTask.labelKey, {
          ...(primaryTask.labelParams ?? {}),
          learner: primaryTask.learnerName ?? t("primaryObservation.aLearner"),
        })}
        ctaLabel={primaryHref ? t("primarySession.cta") : scopeCopy("allLearners")}
        href={primaryHref ?? "/caregiver/learners"}
      />
    ) : primaryKind === "sharedUpdate" && todaysUpdate ? (
      <PrimaryActionCard
        {...common}
        icon={<BookOpen className="size-7" aria-hidden />}
        title={t("primaryUpdate.title", { name: learnerName })}
        why={todaysUpdate.text}
        ctaLabel={t("primaryUpdate.cta")}
        href="/caregiver/progress"
      />
    ) : (
      <PrimaryActionCard
        {...common}
        icon={<Heart className="size-7" aria-hidden />}
        title={t("primaryCheer.title", { name: learnerName })}
        why={t("primaryCheer.why")}
        ctaLabel={t("primaryCheer.cta")}
        href="#cheer"
      />
    );

  // Scope chip (C1 fix): the permanent amber banner becomes ONE quiet pill
  // naming what IS shared, from real granted keys — no amber in the normal
  // state. Suspended/revoked keep their loud banners above.
  const scopeLabels = [
    canProgress ? t("scope.labels.progress") : null,
    canAssignments ? t("scope.labels.assignments") : null,
    canSchedule ? t("scope.labels.schedule") : null,
    canReports ? t("scope.labels.reports") : null,
  ].filter((v): v is string => v !== null);
  const scopeList = new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(
    scopeLabels,
  );

  const anyRestricted = !canProgress || !canSchedule || !canReports;
  React.useEffect(() => {
    if (anyRestricted) {
      trackHomeEvent({ event: "home.state.shown", module: "caregiverScope", kind: "restricted" });
    }
  }, [anyRestricted]);

  const header = (
    <>
      <HomeContextHeader
        greeting={name ? t("greeting", { name }) : t("greetingNoName")}
        dateLine={dateLine}
        freshness={
          canProgress && engagement.status === "success" && engagement.data
            ? { serverGeneratedAt: taskFeed?.generatedAt }
            : undefined
        }
        switcher={<CaregiverLearnerSwitcher />}
      />
      {scopeLabels.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex flex-wrap items-center gap-1.5 rounded-pill border border-default bg-card px-3.5 py-2 text-xs font-bold text-ink">
            <ShieldCheck className="size-4 shrink-0" aria-hidden />
            <span>{t("scope.summary", { list: scopeList, inviter })}</span>
            <Link href="/caregiver/access" className="font-extrabold text-ink hover:underline">
              {t("scope.details")}
            </Link>
          </span>
        </div>
      )}
    </>
  );

  const caregiverTasks: HomeTask[] = (taskFeed?.tasks ?? []).map((task) => {
    const action = resolveTaskAction(task);
    const learner = task.learnerName ?? t("primaryObservation.aLearner");
    const otherLearner = task.learnerId !== learnerId;
    return {
      id: task.id,
      taskKind: task.kind,
      taskAction: action,
      category: "due",
      icon:
        task.kind === "observation_requested" ? (
          <FileText className="size-5" aria-hidden />
        ) : task.kind === "upcoming_session" ? (
          <CalendarDays className="size-5" aria-hidden />
        ) : (
          <BookOpen className="size-5" aria-hidden />
        ),
      title: t(task.labelKey, {
        ...(task.labelParams ?? {}),
        learner,
      }),
      context: otherLearner ? th("forLearner", { name: learner }) : learner,
      actionLabel: action.status === "ok" ? t("inbox.open") : th("taskCannotOpenYet"),
      href: action.status === "ok" ? action.href : undefined,
      disabled: action.status !== "ok",
      disabledMessage: action.status !== "ok" ? th("taskCannotOpenYet") : undefined,
    };
  });

  return (
    <RoleHomeShell
      role="caregiver"
      header={header}
      primary={primary}
      inbox={
        <section aria-label={th("tasksAcrossAllLearners")}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="min-w-0 flex-1 break-words font-heading text-base font-bold text-ink">
              {th("tasksAcrossAllLearners")}
            </h2>
            <button
              type="button"
              aria-pressed={allLearners}
              onClick={() => setAllLearners((value) => !value)}
              className="shrink-0 text-sm font-bold text-ink"
            >
              {allLearners ? scopeCopy("activeLearner") : scopeCopy("allLearners")}
            </button>
          </div>
          <PriorityInbox
            role="caregiver"
            tasks={caregiverTasks}
            promotedTaskId={primaryTask?.id}
            coverage={taskFeed?.coverage}
            sourceStatus={sourceState(tasks)}
            degraded={
              tasks.status === "error" || conversations.status === "error" || homework.status === "error" || sessions.status === "error" || (taskFeed ? hasUnreadableKinds(taskFeed) : false)
                ? { message: t("inbox.sourcesUnavailable"), onRetry: () => {
                    if (tasks.status === "error") tasks.reload();
                    if (conversations.status === "error") conversations.reload();
                    if (homework.status === "error") homework.reload();
                    if (sessions.status === "error") sessions.reload();
                  } }
                : undefined
            }
          />
        </section>
      }
      story={
        <>
          {canProgress && (
            <section
              aria-label={t("week.title")}
              className="rounded-ws-card border border-default bg-card p-5 sm:p-6"
            >
              <HomeSectionHeader title={t("week.title")} />
              {engagement.status === "loading" ? (
                <div className="space-y-2">
                  <Skeleton className="h-4 w-64" />
                  <Skeleton className="h-3 w-40" />
                </div>
              ) : engagement.status === "success" && engagement.data ? (
                <>
                  {/* Narrative from REAL fields only (doc 12 G4d) — no raw
                      KPI grid, no zero-defaulting. */}
                  <p className="text-sm leading-relaxed text-muted">
                    {t("week.narrative", {
                      name: learnerName,
                      days: engagement.data.week.filter((d) => d.active).length,
                    })}
                  </p>
                  {engagement.data.week.length > 0 && (
                    <div className="mt-3 flex max-w-xs items-center justify-between">
                      {engagement.data.week.map((d, i) => (
                        <div key={i} className="flex flex-col items-center gap-1">
                          <span
                            aria-hidden
                            className={cn(
                              "size-2.5 rounded-full",
                              d.active ? "bg-primary" : "bg-[var(--border-default)]",
                            )}
                          />
                          <span className="text-xs text-muted-faint">
                            {weekdayNarrow(d.date, locale)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <PartialDataState message={t("week.unavailable")} onRetry={engagement.reload} />
              )}
            </section>
          )}
          {canSchedule && (
            <section aria-label={t("week.upcomingTitle")}>
              <HomeSectionHeader title={t("week.upcomingTitle")} />
              {sessions.status === "loading" ? (
                <Skeleton className="h-[52px] rounded-lg" />
              ) : sessions.status === "error" ? (
                <PartialDataState message={tc("states.errorBody")} onRetry={sessions.reload} />
              ) : nextSession ? (
                <div className="flex items-center gap-3 rounded-lg border border-default bg-card px-4 py-3">
                  <CalendarDays className="size-5 shrink-0" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold text-ink">
                      {nextSession.title}
                    </div>
                    <time dateTime={nextSession.startsAt} className="text-xs text-muted">
                      {dateTimeLabel(nextSession.startsAt, locale)}
                    </time>
                  </div>
                </div>
              ) : (
                <CompactEmptyState
                  icon={<CalendarDays className="size-4" aria-hidden />}
                  message={t("week.noSessions")}
                />
              )}
            </section>
          )}
          {/* Exactly ONE consolidated restricted row (board 1m): it never
              enumerates which modules are hidden, never counts, never names
              learner-specific titles. */}
          {anyRestricted && (
            <AccessRestrictedState
              message={t("restricted.notShared")}
              detail={t("restricted.managedBy", { name: inviter })}
            />
          )}
        </>
      }
      utility={
        <>
          <section id="cheer" className="rounded-ws-card border border-default bg-card p-5 sm:p-6">
            <div className="font-heading text-base font-bold text-ink">{t("cheerTitle")}</div>
            <p className="mb-3.5 mt-0.5 text-xs text-muted">{t("cheerSubtitle")}</p>

            {/* GL-F07: the destination is VISIBLE before sending. */}
            {conversations.status === "success" && learnerThreads.length === 0 && (
              <p className="mb-3 rounded-md border border-default bg-surface px-3.5 py-2.5 text-xs font-bold text-muted">
                {t("cheerNoThread")}
              </p>
            )}
            {learnerThreads.length === 1 && (
              <p className="mb-3 text-xs font-bold text-muted">
                {t("cheerSendingTo", { thread: learnerThreads[0].name })}
              </p>
            )}
            {learnerThreads.length > 1 && (
              <div className="mb-3">
                <label
                  htmlFor="cheer-thread"
                  className="block text-xs font-extrabold uppercase tracking-[0.08em] text-muted"
                >
                  {t("cheerChooseThreadLabel")}
                </label>
                <select
                  id="cheer-thread"
                  value={chosenThreadId ?? ""}
                  onChange={(e) => setChosenThreadId(e.target.value || null)}
                  className="mt-1.5 w-full rounded-md border border-default bg-surface p-2.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {/* No pre-selection: picking one FOR the caregiver is how a
                      cheer went to the wrong thread in the first place. */}
                  <option value="">{t("cheerChoosePlaceholder")}</option>
                  {learnerThreads.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              {cheers.map((c, index) => {
                const label = c.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, "");
                const Icon = [ThumbsUp, Dumbbell, Star, Heart][index] ?? Sparkles;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => void sendCheer(label)}
                    disabled={cheerPending || !destination}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-default bg-surface px-3 py-3 text-sm font-extrabold text-ink hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    {label}
                  </button>
                );
              })}
            </div>
            {cheerSent && (
              <div className="mt-3 flex animate-slide-in-up items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-extrabold text-teal-700">
                <Check className="size-4" strokeWidth={2.4} aria-hidden />
                {/* Names the thread it actually reached. */}
                {lastCheer
                  ? `${lastCheer} · ${t("cheerSentTo", { thread: cheerRecipient ?? "" })}`
                  : t("cheerSentTo", { thread: cheerRecipient ?? "" })}
              </div>
            )}
          </section>
          <RoleQuickActions
            actions={[
              { id: "messages", label: t("qa.message"), href: "/caregiver/messages", icon: <MessageSquare className="size-4" aria-hidden /> },
              {
                id: "notifications",
                label: t("qa.notifications"),
                href: "/caregiver/notifications",
                icon: <Bell className="size-4" aria-hidden />,
              },
              { id: "access", label: t("qa.access"), href: "/caregiver/access", icon: <ShieldCheck className="size-4" aria-hidden /> },
              /* Scoped adaptive overview + contribute evidence
                 (CARE-OVERVIEW-01 / CARE-EVIDENCE-02) — server-side
                 relationship scope; permission-safe for every caregiver. */
              { id: "adaptive", label: t("qa.adaptive"), href: "/caregiver/adaptive", icon: <Sparkles className="size-4" aria-hidden /> },
            ]}
          />
        </>
      }
    />
  );
}

/* ------------------------------------------------------------------ */
/* Context switcher + grant-pick card bound to CaregiverScope          */
/* ------------------------------------------------------------------ */

function caregiverOptions(
  learners: { learnerId: string }[],
  nameFor: (learnerId: string) => string | null,
  fallback: string,
): ContextOption[] {
  return learners.map((l) => {
    const label = nameFor(l.learnerId) ?? fallback;
    return { id: l.learnerId, label, initial: label.charAt(0) };
  });
}

function CaregiverLearnerSwitcher() {
  const t = useTranslations("caregiver.home");
  const tc = useTranslations("common");
  const { learners, activeLearnerId, setActiveLearnerId, nameFor } = useCaregiverScope();
  if (learners.length <= 1) return null;
  return (
    <ContextSwitcher
      options={caregiverOptions(learners, nameFor, tc("aLearner"))}
      activeId={activeLearnerId}
      onChange={(learnerId) => {
        trackHomeEvent({ event: "context.switched", role: "caregiver", kind: "learner" });
        setActiveLearnerId(learnerId);
      }}
      label={t("grants.switchLearner")}
    />
  );
}

/**
 * Grant-pick emphasis card (PR3-P1-07): multiple grants and no deliberate
 * choice yet. The switcher gets `mustChoose` emphasis and NOTHING learner-
 * scoped mounts behind it.
 */
function GrantPickCard() {
  const t = useTranslations("caregiver.home");
  const tc = useTranslations("common");
  const { learners, activeLearnerId, setActiveLearnerId, nameFor } = useCaregiverScope();
  return (
    <section className="rounded-panel border border-ws-border bg-ws-panel p-6 sm:p-7">
      <h2 className="font-heading text-lg font-bold leading-snug text-ink">
        {t("grants.choose")}
      </h2>
      <p className="mt-1 text-sm text-muted">{t("grants.chooseBody")}</p>
      <div className="mt-4">
        <ContextSwitcher
          options={caregiverOptions(learners, nameFor, tc("aLearner"))}
          activeId={activeLearnerId}
          mustChoose
          onChange={(learnerId) => {
            trackHomeEvent({ event: "context.switched", role: "caregiver", kind: "learner" });
            setActiveLearnerId(learnerId);
          }}
          label={t("grants.switchLearner")}
        />
      </div>
    </section>
  );
}

/* Session/date helpers come from the shared kit (locale threaded). */
