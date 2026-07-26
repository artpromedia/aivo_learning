"use client";

/**
 * Therapist home — Role Home Framework recomposition (board 1e, docs 03/07).
 * Renders behind `homeFramework.w4`; the legacy TherapistHome stays intact
 * for rollback.
 *
 * Composition: context header (greeting + date + caseload context line) →
 * L1 PrimaryActionCard resolved by the doc-07 ladder → L2 PriorityInbox
 * (notes due + unread family messages) → L3 today's schedule + caseload
 * watchlist + service summary → L4 quick actions. Gaps fall to safe states:
 *   · G5d — today rows carry human time labels, no ISO timestamps, so
 *     "session within 60 minutes" cannot be computed; sessionWithinHour is
 *     honestly false and the first today-session surfaces as the L1 only
 *     when the ladder lands on scheduleFocus.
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
import { useLocale, useTranslations } from "next-intl";
import type { RosterStudent } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { ErrorState } from "@/components/states/ErrorState";
import {
  CompactEmptyState,
  HomeContextHeader,
  HomeSectionHeader,
  HomeSkeleton,
  PartialDataState,
  PrimaryActionCard,
  PriorityInbox,
  RoleHomeShell,
  RoleQuickActions,
  resolveTherapistPrimary,
  type HomeTask,
} from "@/components/home";
import { ProvisioningBadge } from "@/components/therapist/ProvisioningBadge";

export function TherapistHomeV2({ name }: { name: string }) {
  const t = useTranslations("therapist.home");
  const tc = useTranslations("common");
  const th = useTranslations("home.common");
  const locale = useLocale();

  const sessions = useResult(() => api.listTodaySessions(), []);
  const notesDue = useResult(() => api.getTherapistNotesDueCount(), []);
  const caseload = useResult(() => api.listCaseload(), []);
  const convos = useResult(() => api.listConversations(), []);

  if (sessions.status === "loading" || caseload.status === "loading") {
    return <HomeSkeleton label={th("loadingHome")} />;
  }
  // The page stays up with per-module degradation; only when BOTH core reads
  // fail does the whole home fall to an error.
  if (sessions.status === "error" && caseload.status === "error") {
    return (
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
      greeting={t("greeting", { name })}
      dateLine={dateLine}
      // Real caseload count only when that read succeeded.
      contextLine={
        caseload.status === "success"
          ? t("caseloadLabel", { count: caseloadClients.length })
          : undefined
      }
      freshness={{ justNow: true }}
    />
  );

  const primaryKind = resolveTherapistPrimary({
    accessException: false, // G3g: no exception feed exists.
    // G5d: no ISO start times on today rows — "within 60 minutes" cannot be
    // computed, so this rung is honestly false (never sessions.length > 0).
    sessionWithinHour: false,
    notesDueCount,
    goalAtReviewThreshold: false, // G3e: no goal review-window read exists.
    iepInputRequested: false, // G2c: no IEP-contribution task read exists.
    unreadFamilyMessages: unread.length > 0,
  });

  let primary: React.ReactNode;
  if (primaryKind === "notesDue" && notesDueCount != null) {
    primary = (
      <PrimaryActionCard
        role="therapist"
        actionType="notesDue"
        icon="📝"
        title={t("primary.notes.title", { count: notesDueCount })}
        why={t("primary.notes.why")}
        ctaLabel={t("primary.notes.cta")}
        href="/therapist/notes"
      />
    );
  } else if (primaryKind === "familyMessage" && unread[0]) {
    primary = (
      <PrimaryActionCard
        role="therapist"
        actionType="familyMessage"
        icon="💬"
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
        icon="🗣️"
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
    primary = (
      <PrimaryActionCard
        role="therapist"
        actionType="scheduleFocus"
        icon="🗓"
        title={t("primary.schedule.title")}
        why={t("primary.schedule.why")}
        ctaLabel={t("primary.schedule.cta")}
        href="/therapist/sessions"
      />
    );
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
      icon: "📝",
      title: t("inbox.notesDue", { count: notesDueCount }),
      actionLabel: t("inbox.logNotes"),
      href: "/therapist/notes",
    });
  }
  for (const c of unread.filter((c) => c.id !== promotedConvoId).slice(0, 3)) {
    inboxTasks.push({
      id: `msg:${c.id}`,
      category: "communication",
      icon: "💬",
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
      inbox={<PriorityInbox role="therapist" tasks={inboxTasks} />}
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
                  <CompactEmptyState message={t("emptyToday")} icon="🗓" />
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
                    className="text-[13px] font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {t("watchlist.allClients", { count: caseloadClients.length })} →
                  </Link>
                ) : undefined
              }
            />
            {caseload.status !== "success" ? (
              <PartialDataState message={t("watchlist.unavailable")} onRetry={caseload.reload} />
            ) : flaggedClients.length === 0 ? (
              <CompactEmptyState message={t("watchlist.allClear")} icon="✅" />
            ) : (
              <ul className="flex flex-col gap-2.5">
                {flaggedClients.slice(0, 5).map((c) => (
                  <WatchlistRow key={c.id} client={c} />
                ))}
              </ul>
            )}
          </section>

          {/* L3c — service summary: ONLY the two real rows (sessions today,
              notes due). G3e/G3f: goals-in-review and delivered/planned
              rollup rows are absent until those reads exist — nothing here
              may be fabricated or derived client-side. */}
          {(sessions.status === "success" || notesDueCount != null) && (
            <section
              aria-label={t("service.title")}
              className="rounded-[18px] border border-default bg-card p-5 shadow-card"
            >
              <HomeSectionHeader title={t("service.title")} />
              <div className="flex flex-col gap-2 text-[13.5px] text-ink">
                {sessions.status === "success" && (
                  <p>
                    <span aria-hidden>🗓 </span>
                    {t("service.sessionsToday", { count: todaySessions.length })}
                  </p>
                )}
                {notesDueCount != null && (
                  <p>
                    <span aria-hidden>📝 </span>
                    {t("service.notesDue", { count: notesDueCount })}{" "}
                    <Link
                      href="/therapist/notes"
                      className="font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {t("service.openNotes")} →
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
            { id: "updateGoals", label: t("updateGoals"), href: "/therapist/goals", icon: "🎯" },
            { id: "logNote", label: t("logNote"), href: "/therapist/notes", icon: "📝" },
            { id: "messageFamily", label: t("messageFamily"), href: "/therapist/messages", icon: "💬" },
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
      className="text-[13px] font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {label} →
    </Link>
  );
}

/** One today-session row: time label (only when server-provided) · avatar ·
 *  name · focus · provisioning badge. The first row is highlighted. */
function ScheduleRow({ session, highlight }: { session: RosterStudent; highlight: boolean }) {
  return (
    <li
      className={cn(
        "flex min-h-[44px] items-center gap-3.5 rounded-[16px] border bg-card px-4 py-3 shadow-card",
        highlight ? "border-primary" : "border-default",
      )}
    >
      {session.time && (
        <span className="w-12 shrink-0 text-center font-heading text-[15px] font-bold text-ink">
          {session.time}
        </span>
      )}
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-extrabold text-white"
        style={{ background: session.avatarColor }}
      >
        {session.initials}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] font-extrabold text-ink">{session.name}</div>
        <div className="truncate text-xs text-muted">{session.focus}</div>
      </div>
      <ProvisioningBadge value={session.provisioning} />
    </li>
  );
}

/** One watchlist row. Reason = flag tag + note together (never a bare badge);
 *  freshness only from the server-provided lastActive label. */
function WatchlistRow({ client }: { client: RosterStudent }) {
  const t = useTranslations("therapist.home");
  const flag = client.flag!;
  return (
    <li className="flex items-center gap-3.5 rounded-[16px] border border-default bg-card px-4 py-3 shadow-card">
      <span
        aria-hidden
        className="grid size-[38px] shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white"
        style={{ background: client.avatarColor }}
      >
        {client.initials}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] font-extrabold text-ink">{client.name}</div>
        <p className="mt-0.5 truncate text-[12.5px] text-muted">
          <span
            className={cn(
              "font-extrabold",
              flag.tone === "warn"
                ? "text-amber-700"
                : flag.tone === "info"
                  ? "text-sky-600"
                  : "text-emerald-600",
            )}
          >
            {flag.tag}
          </span>
          {" · "}
          {flag.note}
          {client.lastActive ? ` · ${t("watchlist.updated", { when: client.lastActive })}` : null}
        </p>
      </div>
      <Link
        href="/therapist/clients"
        className="inline-flex min-h-[44px] shrink-0 items-center rounded-[10px] border-[1.5px] border-primary-light/60 bg-card px-3.5 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label={`${t("watchlist.open")}: ${client.name}`}
      >
        {t("watchlist.open")}
      </Link>
    </li>
  );
}
