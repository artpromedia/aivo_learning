"use client";

/**
 * Therapist home — Role Home Framework recomposition (board 1e, docs 03/07).
 * The only therapist home — the legacy KPI-first composition was retired in
 * the W6 cleanup.
 *
 * Composition: context header (greeting + date + caseload context line) →
 * L1 PrimaryActionCard resolved by the doc-07 ladder → L2 PriorityInbox
 * (notes due + unread family messages) → L3 today's schedule + caseload
 * watchlist + service summary → L4 quick actions. Gaps fall to safe states:
 *   · GL-F08 — sessionWithinHour, accessException and goalAtReviewThreshold
 *     are now REAL tasks from GET /api/family/tasks (session start times,
 *     suspended/revoked care-team links, and goals the shared measurement
 *     rules mark review_due). They used to be hardcoded false, so those
 *     rungs were unreachable. iepInputRequested has NO producer anywhere in
 *     the platform; the feed reports that explicitly and the input stays
 *     UNDEFINED rather than false, so the rung is skipped without claiming
 *     there is nothing to do.
 *   · G3d/G3e/G3f/G3g — notes-ledger detail, goal review windows, the
 *     delivered/planned service rollup and the access-exception feed have no
 *     reads; those rows/rungs are absent, never fabricated.
 *   · G2c — no IEP-contribution task read; the iepInput rung stays dormant.
 *
 * Privacy (doc 07): this home renders NO academic mastery — masteryPct /
 * masteryLevel on RosterStudent are never read here; watchlist reasons are
 * the service-scoped flag text only. The KPI strip is retired:
 * getTherapistKpis is not called.
 */

import * as React from "react";
import Link from "next/link";
import {
  CalendarDays,
  Circle,
  ClipboardList,
  FileText,
  MessageSquare,
  ShieldCheck,
  Target,
  Clock,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { RosterStudent } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { READ_TIMEOUT_MS } from "@/lib/api/wire/timeout";
import { useRoleTaskFeed } from "@/components/home/useRoleTaskFeed";
import { cn } from "@/lib/cn";
import { ErrorState } from "@/components/states/ErrorState";
import { HomePrimaryAction } from "@/components/home/HomePrimaryAction";
import {
  CaseloadWatchlist,
  CompactEmptyState,
  ForwardArrow,
  HomeContextHeader,
  HomeSectionHeader,
  HomeSkeleton,
  PartialDataState,
  PrimaryActionCard,
  PriorityInbox,
  RoleHomeShell,
  RoleQuickActions,
  presentTherapistPrimary,
  resolveTherapistPrimary,
  resolveTaskAction,
  type HomeTask,
} from "@/components/home";
import { countOfKind, hasKind, hasUnreadableKinds, type RoleTaskKind } from "@aivo/role-tasks";
import { ProvisioningBadge } from "@/components/therapist/ProvisioningBadge";
import { sourceState } from "@/components/home/contract";

export function TherapistHomeV2({ name }: { name: string }) {
  const t = useTranslations("therapist.home");
  const tc = useTranslations("common");
  const th = useTranslations("home.common");
  const tn = useTranslations("therapist.nav");
  const locale = useLocale();

  const readOptions = { timeoutMs: READ_TIMEOUT_MS };
  const sessions = useResult(() => api.listTodaySessions(), [], readOptions);
  const notesDue = useResult(() => api.getTherapistNotesDueCount(), [], readOptions);
  const caseload = useResult(() => api.listCaseload(), [], readOptions);
  const convos = useResult(() => api.listConversations(), [], readOptions);
  /**
   * GL-F08: the real task feed. These rungs used to receive hardcoded
   * `false` because nothing produced the tasks behind them, so they could
   * never be reached; and a failed read was indistinguishable from no work.
   * `countOfKind` / `hasKind` return UNDEFINED for a kind that could not be
   * read or has no producer, which leaves the rung unreached without
   * asserting there is nothing to do.
   */
  const tasks = useRoleTaskFeed("therapist");

  if (sessions.status === "loading" || caseload.status === "loading") {
    return <HomeSkeleton label={th("loadingHome")} />;
  }
  // The page stays up with per-module degradation; only when BOTH core reads
  // fail does the whole home fall to an error.
  if (sessions.status === "error" && caseload.status === "error") {
    return (
      <RoleHomeShell
        role="therapist"
        header={
          <HomeContextHeader
            greeting={name ? t("greeting", { name }) : t("greetingNoName")}
            dateLine={new Intl.DateTimeFormat(locale, {
              weekday: "long",
              month: "long",
              day: "numeric",
            }).format(new Date())}
          />
        }
        primary={<HomePrimaryAction href="/therapist/clients">{tn("clients")}</HomePrimaryAction>}
        story={
          <ErrorState
            title={t("errorTitle")}
            body={tc("states.errorBody")}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
            onRetry={() => {
              sessions.reload();
              caseload.reload();
            }}
          />
        }
      />
    );
  }

  const todaySessions = sessions.data ?? [];
  const caseloadClients = caseload.data ?? [];
  const flaggedClients = caseloadClients.filter((c) => c.flag);
  const unread = (convos.data ?? []).filter((c) => c.unread > 0 && !c.archived);
  // A failed count read stays undefined — never a fabricated 0.
  const notesDueCount = notesDue.status === "success" ? notesDue.data?.count : undefined;

  const dateLine = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  const header = (
    <HomeContextHeader
      greeting={name ? t("greeting", { name }) : t("greetingNoName")}
      dateLine={dateLine}
      // Real caseload count only when that read succeeded.
      contextLine={
        caseload.status === "success"
          ? t("caseloadLabel", { count: caseloadClients.length })
          : undefined
      }
      freshness={{ serverGeneratedAt: tasks.data?.generatedAt }}
    />
  );

  const feed = tasks.data ?? null;
  const primaryKind = resolveTherapistPrimary({
    // GL-F08: every one of these is now a REAL fact or an explicit unknown.
    accessException: feed ? hasKind(feed, "access_exception") : undefined,
    sessionWithinHour: feed ? hasKind(feed, "session_within_hour") : undefined,
    // The dedicated count read stays authoritative for this rung; the feed's
    // session_note_due tasks carry the per-session destinations.
    notesDueCount: notesDueCount ?? (feed ? countOfKind(feed, "session_note_due") : undefined),
    goalAtReviewThreshold: feed ? hasKind(feed, "goal_review_due") : undefined,
    // iep_input_requested has NO producer in the platform; the feed says so
    // rather than returning false, and this stays undefined.
    iepInputRequested: feed ? hasKind(feed, "iep_input_requested") : undefined,
    unreadFamilyMessages: unread.length > 0,
  });
  const primaryPresentation = presentTherapistPrimary(primaryKind, feed);
  /**
   * True when a kind could not be read. A home must not render a reassuring
   * "all caught up" over a failed read — the specific failure the audit
   * named.
   */
  const tasksDegraded = sourceState(tasks) === "failed" || sourceState(tasks) === "denied" || (feed ? hasUnreadableKinds(feed) : false);

  const taskPrimary = (
    actionType: string,
    icon: React.ReactNode,
    task: NonNullable<typeof primaryPresentation.task>,
    ctaLabel: string,
  ) => {
    const href =
      primaryPresentation.action?.status === "ok"
        ? primaryPresentation.action.href
        : undefined;
    if (!href) {
      return <HomePrimaryAction href="/therapist/clients">{tn("clients")}</HomePrimaryAction>;
    }
    return (
      <PrimaryActionCard
        role="therapist"
        actionType={actionType}
        icon={icon}
        title={t(task.labelKey, {
          ...(task.labelParams ?? {}),
          learner: task.learnerName ?? tc("nameUnavailable"),
        })}
        why={task.learnerName ?? undefined}
        ctaLabel={ctaLabel}
        href={href}
      />
    );
  };

  let primary: React.ReactNode;
  if (primaryKind === "notesDue" && notesDueCount != null) {
    primary = primaryPresentation.task
      ? taskPrimary("notesDue", <FileText className="size-7" aria-hidden />, primaryPresentation.task, t("primary.notes.cta"))
      : (
          <PrimaryActionCard
            role="therapist"
            actionType="notesDue"
            icon={<FileText className="size-7" aria-hidden />}
            title={t("primary.notes.title", { count: notesDueCount })}
            why={t("primary.notes.why")}
            ctaLabel={t("primary.notes.cta")}
            href="/therapist/notes"
          />
        );
  } else if (
    (primaryKind === "accessException" ||
      primaryKind === "nextSession" ||
      primaryKind === "goalReview" ||
      primaryKind === "iepInput") &&
    primaryPresentation.task
  ) {
    const primaryCopy = {
      accessException: { icon: <ShieldCheck className="size-7" aria-hidden />, cta: t("inbox.open") },
      nextSession: { icon: <Clock className="size-7" aria-hidden />, cta: t("primary.nextSession.cta") },
      goalReview: { icon: <Target className="size-7" aria-hidden />, cta: t("inbox.open") },
      iepInput: { icon: <ClipboardList className="size-7" aria-hidden />, cta: t("inbox.open") },
    }[primaryKind];
    primary = taskPrimary(primaryKind, primaryCopy.icon, primaryPresentation.task, primaryCopy.cta);
  } else if (primaryKind === "familyMessage" && unread[0]) {
    primary = (
      <PrimaryActionCard
        role="therapist"
        actionType="familyMessage"
        icon={<MessageSquare className="size-7" aria-hidden />}
        title={t("primary.message.title", { name: unread[0].name })}
        why={unread[0].preview}
        ctaLabel={t("primary.message.cta")}
        href="/therapist/messages"
      />
    );
  } else if (todaySessions.length > 0) {
    // Ladder resolved scheduleFocus but sessions exist today: the first
    // today-session becomes the L1 (time label only when server-provided).
    const first = todaySessions[0];
    primary = (
      <PrimaryActionCard
        role="therapist"
        actionType="nextSession"
        icon={<MessageSquare className="size-7" aria-hidden />}
        title={t("primary.nextSession.title", { name: first.name })}
        why={
          first.time
            ? `${first.focus} · ${t("primary.nextSession.at", { time: first.time })}`
            : first.focus
        }
        ctaLabel={t("primary.nextSession.cta")}
        href="/therapist/sessions"
      />
    );
  } else {
    primary = <HomePrimaryAction href="/therapist/clients">{tn("clients")}</HomePrimaryAction>;
  }

  // L2 — real task sources only; nothing promoted to L1 is repeated.
  // G2c/G3e: IEP-contribution and goal-review tasks are absent (no reads).
  const promotedConvoId = primaryKind === "familyMessage" ? unread[0]?.id : undefined;
  const inboxTasks: HomeTask[] = [];
  if (primaryKind !== "notesDue" && notesDueCount != null && notesDueCount > 0) {
    // The count read carries no per-session due dates — no dueLabel and no
    // statusChip may be invented.
    inboxTasks.push({
      id: "notes-due",
      category: "due",
      icon: <FileText className="size-5" aria-hidden />,
      title: t("inbox.notesDue", { count: notesDueCount }),
      actionLabel: t("inbox.logNotes"),
      href: "/therapist/notes",
    });
  }
  /**
   * GL-F08: real tasks with EXACT destinations.
   *
   * The inbox used to carry only the notes-due count and unread messages,
   * and every other rung's input was hardcoded false. Each task below opens
   * the specific record — the session, the goal, the access exception — not
   * a role landing page.
   */
  const taskIcon: Partial<Record<RoleTaskKind, React.ReactNode>> = {
    access_exception: <ShieldCheck className="size-5" aria-hidden />,
    session_within_hour: <Clock className="size-5" aria-hidden />,
    goal_review_due: <Target className="size-5" aria-hidden />,
    session_note_due: <FileText className="size-5" aria-hidden />,
  };
  const taskCategory: Partial<Record<RoleTaskKind, HomeTask["category"]>> = {
    access_exception: "due",
    session_within_hour: "due",
    goal_review_due: "due",
    session_note_due: "due",
  };
  for (const task of (feed?.tasks ?? [])) {
    // notes-due already has its own aggregated inbox row above.
    if (task.kind === "session_note_due" && notesDueCount != null) continue;
    const action = resolveTaskAction(task);
    inboxTasks.push({
      id: task.id,
      taskKind: task.kind,
      taskAction: action,
      category: taskCategory[task.kind] ?? "due",
      icon: taskIcon[task.kind] ?? <Circle className="size-2 fill-current" aria-hidden />,
      title: t(task.labelKey.replace(/^tasks\./, "tasks."), {
        ...(task.labelParams ?? {}),
        learner: task.learnerName ?? tc("nameUnavailable"),
      }),
      actionLabel: action.status === "ok" ? t("inbox.open") : th("taskCannotOpenYet"),
      href: action.status === "ok" ? action.href : undefined,
      disabled: action.status !== "ok",
      disabledMessage: action.status !== "ok" ? th("taskCannotOpenYet") : undefined,
    });
  }
  for (const c of unread.filter((c) => c.id !== promotedConvoId).slice(0, 3)) {
    inboxTasks.push({
      id: `msg:${c.id}`,
      category: "communication",
      icon: <MessageSquare className="size-5" aria-hidden />,
      title: t("inbox.message", { name: c.name }),
      context: c.preview,
      actionLabel: t("inbox.reply"),
      href: "/therapist/messages",
    });
  }

  return (
    <RoleHomeShell
      role="therapist"
      header={header}
      primary={primary}
      inbox={
        <PriorityInbox
          role="therapist"
          tasks={inboxTasks}
          promotedTaskId={primaryPresentation.task?.id}
          coverage={tasks.data?.coverage}
          sourceStatus={sourceState(tasks)}
          degraded={
            notesDue.status === "error" || convos.status === "error" || sessions.status === "error" || tasksDegraded
              ? {
                  message: t("inbox.sourcesUnavailable"),
                  onRetry: () => {
                    if (notesDue.status === "error") notesDue.reload();
                    if (convos.status === "error") convos.reload();
                    if (sessions.status === "error") sessions.reload();
                    if (tasksDegraded) tasks.reload();
                  },
                }
              : undefined
          }
        />
      }
      story={
        <>
          {/* L3a — today's schedule (module degrades on its own). */}
          <section aria-label={t("todayTitle")}>
            {sessions.status === "success" ? (
              <>
                <HomeSectionHeader
                  title={t("schedule.title", { count: todaySessions.length })}
                  action={<AllSessionsLink label={t("schedule.all")} />}
                />
                {todaySessions.length === 0 ? (
                  <CompactEmptyState message={t("emptyToday")} icon={<CalendarDays className="size-4" aria-hidden />} />
                ) : (
                  <ul className="flex flex-col gap-2.5">
                    {todaySessions.map((s, i) => (
                      <ScheduleRow key={s.id} session={s} highlight={i === 0} />
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <>
                <HomeSectionHeader
                  title={t("todayTitle")}
                  action={<AllSessionsLink label={t("schedule.all")} />}
                />
                <PartialDataState message={t("schedule.unavailable")} onRetry={sessions.reload} />
              </>
            )}
          </section>

          {/* L3b — caseload watchlist: ONLY flagged clients render; reasons
              are the service-scoped flag tag + note together, never a bare
              badge. No mastery anywhere (doc 07). */}
          <section aria-label={t("watchlist.title")}>
            <HomeSectionHeader
              title={t("watchlist.title")}
              action={
                caseload.status === "success" ? (
                  <Link
                    href="/therapist/clients"
                    className="text-sm font-extrabold text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  >
                    {t("watchlist.allClients", { count: caseloadClients.length })} <ForwardArrow />
                  </Link>
                ) : undefined
              }
            />
            {caseload.status !== "success" ? (
              <PartialDataState message={t("watchlist.unavailable")} onRetry={caseload.reload} />
            ) : (
              <CaseloadWatchlist
                emptyMessage={t("watchlist.allClear")}
                items={flaggedClients.slice(0, 5).map((c) => ({
                  id: c.id,
                  initials: c.initials,
                  avatarColor: c.avatarColor,
                  name: c.name,
                  // Service-scoped flag text straight from the wire (doc 07).
                  reasonTag: c.flag!.tag,
                  reasonTone: c.flag!.tone,
                  reasonNote: c.flag!.note,
                  freshnessLabel: c.lastActive
                    ? t("watchlist.updated", { when: c.lastActive })
                    : undefined,
                  actionLabel: t("watchlist.open"),
                  actionHref: "/therapist/clients",
                }))}
              />
            )}
          </section>

          {/* L3c — service summary: ONLY the two real rows (sessions today,
              notes due). G3e/G3f: goals-in-review and delivered/planned
              rollup rows are absent until those reads exist — nothing here
              may be fabricated or derived client-side. */}
          {(sessions.status === "success" || notesDueCount != null) && (
            <section
              aria-label={t("service.title")}
              className="rounded-lg border border-default bg-card p-5 shadow-card"
            >
              <HomeSectionHeader title={t("service.title")} />
              <div className="flex flex-col gap-2 text-sm text-ink">
                {sessions.status === "success" && (
                  <p>
                    <CalendarDays className="me-1 inline size-4" aria-hidden />
                    {t("service.sessionsToday", { count: todaySessions.length })}
                  </p>
                )}
                {notesDueCount != null && (
                  <p>
                    <FileText className="me-1 inline size-4" aria-hidden />
                    {t("service.notesDue", { count: notesDueCount })}{" "}
                    <Link
                      href="/therapist/notes"
                      className="font-extrabold text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      {t("service.openNotes")} <ForwardArrow />
                    </Link>
                  </p>
                )}
              </div>
            </section>
          )}
        </>
      }
      utility={
        <RoleQuickActions
          actions={[
            { id: "updateGoals", label: t("updateGoals"), href: "/therapist/goals", icon: <Target className="size-4" aria-hidden /> },
            { id: "logNote", label: t("logNote"), href: "/therapist/notes", icon: <FileText className="size-4" aria-hidden /> },
            { id: "messageFamily", label: t("messageFamily"), href: "/therapist/messages", icon: <MessageSquare className="size-4" aria-hidden /> },
          ]}
        />
      }
    />
  );
}

function AllSessionsLink({ label }: { label: string }) {
  return (
    <Link
      href="/therapist/sessions"
      className="text-sm font-extrabold text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
    >
      {label} <ForwardArrow />
    </Link>
  );
}

/** One today-session row: time label (only when server-provided) · avatar ·
 *  name · focus · provisioning badge. The first row is highlighted. */
function ScheduleRow({ session, highlight }: { session: RosterStudent; highlight: boolean }) {
  return (
    <li
      className={cn(
        "flex min-h-[44px] items-center gap-3.5 rounded-lg border bg-card px-4 py-3 shadow-card",
        highlight ? "border-primary" : "border-default",
      )}
    >
      {session.time && (
        <span className="w-12 shrink-0 text-center font-heading text-base font-bold text-ink">
          {session.time}
        </span>
      )}
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white"
        style={{ background: session.avatarColor }}
      >
        {session.initials}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-extrabold text-ink">{session.name}</div>
        <div className="truncate text-xs text-muted">{session.focus}</div>
      </div>
      <ProvisioningBadge value={session.provisioning} />
    </li>
  );
}
