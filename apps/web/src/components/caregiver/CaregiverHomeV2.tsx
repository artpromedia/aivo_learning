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
import { Check } from "lucide-react";
import type {
  ActivityEvent,
  HomeworkAssignment,
  LearnerEngagement,
  Result,
  Session,
} from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { weekdayNarrow } from "@/lib/time";
import { useToast } from "@/components/primitives/Toast";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { AccessRevoked } from "@/components/states";
import { Skeleton } from "@/components/states/Skeleton";
import {
  AccessRestrictedState,
  CompactEmptyState,
  ContextSwitcher,
  HomeContextHeader,
  HomeSectionHeader,
  HomeSkeleton,
  PartialDataState,
  PrimaryActionCard,
  RoleHomeShell,
  RoleQuickActions,
  dateTimeLabel,
  isOpenHomework,
  isToday,
  nextUpcomingSession,
  resolveCaregiverPrimary,
  trackHomeEvent,
  type ContextOption,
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
  const locale = useLocale();
  const scope = useCaregiverScope();

  if (scope.status === "loading") return <HomeSkeleton label={th("loadingHome")} />;
  if (scope.status === "error") {
    return (
      <ErrorState
        title={tc("states.errorTitle")}
        body={tc("states.errorBody")}
        retryLabel={tc("actions.tryAgain")}
        helpLabel={tc("actions.getHelp")}
        onRetry={scope.reload}
      />
    );
  }
  if (scope.status === "no-access") {
    // Honest card — no fabricated learner, no fake modules behind it.
    return <EmptyState title={tca("noAccessTitle")} body={tca("noAccessBody")} />;
  }

  const inviter = scope.invitingParentName ?? tc("theParent");

  if (scope.revoked) {
    // Cached nothing, honest exit — the surface never quietly swaps learners.
    return (
      <AccessRevoked
        learnerName={scope.activeLearner ? scope.nameFor(scope.activeLearner.learnerId) : null}
        contact={inviter}
      />
    );
  }

  const dateLine = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  if (scope.suspended) {
    // The ONLY content besides the header — the amber banner earns its color.
    const learnerLabel =
      (scope.activeLearner ? scope.nameFor(scope.activeLearner.learnerId) : null) ??
      tc("aLearner");
    return (
      <div className="space-y-[18px]">
        <HomeContextHeader
          greeting={t("greeting", { name })}
          dateLine={dateLine}
          switcher={<CaregiverLearnerSwitcher />}
        />
        <CaregiverAccessBanner learnerLabel={learnerLabel} />
      </div>
    );
  }

  if (!scope.activeLearnerId) {
    // Multiple grants, no deliberate pick (PR3-P1-07): header + the pick
    // card, and NOTHING else mounts — no learner-scoped read fires until
    // the caregiver chooses.
    return (
      <div className="space-y-[18px]">
        <HomeContextHeader greeting={t("greeting", { name })} dateLine={dateLine} />
        <GrantPickCard />
      </div>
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
  const t = useTranslations("caregiver.home");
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
  );
  const feed = useResult<ActivityEvent[]>(
    granted<ActivityEvent[]>(canProgress, (id) => api.getActivityFeed(id), []),
    [learnerId, canProgress],
  );
  const homework = useResult<HomeworkAssignment[]>(
    granted<HomeworkAssignment[]>(canAssignments, (id) => api.listHomework(id), []),
    [learnerId, canAssignments],
  );
  const sessions = useResult<Session[]>(
    granted<Session[]>(canSchedule, (id) => api.listSessions(id), []),
    [learnerId, canSchedule],
  );

  // Cheers are REAL messages into the caregiver's care-team thread
  // (comms-svc), exactly like the legacy home — never a local fake success.
  const conversations = useResult(() => api.listConversations(), []);
  const [cheerSent, setCheerSent] = React.useState(false);
  const [cheerPending, setCheerPending] = React.useState(false);
  const [lastCheer, setLastCheer] = React.useState<string | null>(null);
  const cheers = t.raw("cheers") as string[];
  const sendCheer = async (cheer: string) => {
    if (cheerPending) return;
    const firstThread = conversations.data?.[0];
    if (!firstThread) {
      toast(t("cheerNoThread"), { tone: "error" });
      return;
    }
    setCheerPending(true);
    const res = await api.sendMessage(firstThread.id, cheer);
    setCheerPending(false);
    if (res.status !== "success") {
      toast(res.error?.message ?? tc("states.errorBody"), { tone: "error" });
      return;
    }
    setLastCheer(cheer);
    setCheerSent(true);
    toast(t("cheerSent", { learner: learnerName }), { tone: "success" });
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

  const primaryKind = resolveCaregiverPrimary({
    // G2d: observation requests are not on the wire yet — safe state; the
    // observation composer is NOT built, so this rung stays unreachable.
    observationRequested: false,
    sharedAssignmentToday: canAssignments && activeHwToday.length > 0,
    upcomingSession: canSchedule && Boolean(nextSession),
    unreadSharedUpdate: canProgress && Boolean(todaysUpdate),
  });
  const common = { role: "caregiver", actionType: primaryKind } as const;

  const primary =
    primaryKind === "sharedAssignment" && activeHwToday[0] ? (
      <PrimaryActionCard
        {...common}
        icon="📚"
        title={t("primaryAssignment.title", { name: learnerName })}
        why={`${activeHwToday[0].subject} · ${t("primaryAssignment.count", { count: activeHwToday.length })}`}
        ctaLabel={t("primaryAssignment.cta")}
        href="/caregiver/assignments"
      />
    ) : primaryKind === "upcomingSession" && nextSession ? (
      <PrimaryActionCard
        {...common}
        icon="🗣️"
        title={nextSession.title}
        why={dateTimeLabel(nextSession.startsAt, locale)}
        ctaLabel={t("primarySession.cta")}
        href="/caregiver/sessions"
      />
    ) : primaryKind === "sharedUpdate" && todaysUpdate ? (
      <PrimaryActionCard
        {...common}
        icon="📖"
        title={t("primaryUpdate.title", { name: learnerName })}
        why={todaysUpdate.text}
        ctaLabel={t("primaryUpdate.cta")}
        href="/caregiver/progress"
      />
    ) : (
      <PrimaryActionCard
        {...common}
        icon="💛"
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
        greeting={t("greeting", { name })}
        dateLine={dateLine}
        freshness={
          canProgress && engagement.status === "success" && engagement.data
            ? { justNow: true }
            : undefined
        }
        switcher={<CaregiverLearnerSwitcher />}
      />
      {scopeLabels.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex flex-wrap items-center gap-1.5 rounded-pill border border-default bg-card px-3.5 py-2 text-[12.5px] font-bold text-ink">
            <span aria-hidden>🛡</span>
            <span>{t("scope.summary", { list: scopeList, inviter })}</span>
            <Link href="/caregiver/access" className="font-extrabold text-primary hover:underline">
              {t("scope.details")}
            </Link>
          </span>
        </div>
      )}
    </>
  );

  return (
    <RoleHomeShell
      role="caregiver"
      header={header}
      primary={primary}
      /* No PriorityInbox: the caregiver has no task inbox in the design —
         the observation/task feed is G2d and not on the wire yet. */
      story={
        <>
          {canProgress && (
            <section
              aria-label={t("week.title")}
              className="rounded-[18px] border border-default bg-card p-5 shadow-card"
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
                  <p className="text-[13.5px] leading-relaxed text-muted">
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
                          <span className="text-[10px] text-muted-faint">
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
                <Skeleton className="h-[52px] rounded-[14px]" />
              ) : sessions.status === "error" ? (
                <PartialDataState message={tc("states.errorBody")} onRetry={sessions.reload} />
              ) : nextSession ? (
                <div className="flex items-center gap-3 rounded-[14px] border border-default bg-card px-4 py-3">
                  <span aria-hidden>🗣️</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-extrabold text-ink">
                      {nextSession.title}
                    </div>
                    <time dateTime={nextSession.startsAt} className="text-[12.5px] text-muted">
                      {dateTimeLabel(nextSession.startsAt, locale)}
                    </time>
                  </div>
                </div>
              ) : (
                <CompactEmptyState icon="🗓" message={t("week.noSessions")} />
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
          <section id="cheer" className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="font-heading text-base font-bold text-ink">{t("cheerTitle")}</div>
            <p className="mb-3.5 mt-0.5 text-[12.5px] text-muted">{t("cheerSubtitle")}</p>
            <div className="grid grid-cols-2 gap-2.5">
              {cheers.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => void sendCheer(c)}
                  disabled={cheerPending}
                  className="rounded-[12px] border border-default bg-surface px-3 py-3 text-[13.5px] font-extrabold text-ink hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
                >
                  {c}
                </button>
              ))}
            </div>
            {cheerSent && (
              <div className="mt-3 flex animate-slide-in-up items-center gap-2 rounded-[11px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-extrabold text-teal-700">
                <Check className="size-4" strokeWidth={2.4} aria-hidden />
                {lastCheer
                  ? `${lastCheer} · ${t("cheerSent", { learner: learnerName })}`
                  : t("cheerSent", { learner: learnerName })}
              </div>
            )}
          </section>
          <RoleQuickActions
            actions={[
              { id: "messages", label: t("qa.message"), href: "/caregiver/messages", icon: "💬" },
              {
                id: "notifications",
                label: t("qa.notifications"),
                href: "/caregiver/notifications",
                icon: "🔔",
              },
              { id: "access", label: t("qa.access"), href: "/caregiver/access", icon: "🛡" },
              /* Scoped adaptive overview + contribute evidence
                 (CARE-OVERVIEW-01 / CARE-EVIDENCE-02) — server-side
                 relationship scope; permission-safe for every caregiver. */
              { id: "adaptive", label: t("qa.adaptive"), href: "/caregiver/adaptive", icon: "✨" },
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
    <section className="rounded-[22px] border-2 border-primary/25 bg-gradient-to-br from-primary/10 via-card to-card p-6 shadow-card">
      <h2 className="font-heading text-[19px] font-bold leading-snug text-ink">
        {t("grants.choose")}
      </h2>
      <p className="mt-1 text-[13.5px] text-muted">{t("grants.chooseBody")}</p>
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
