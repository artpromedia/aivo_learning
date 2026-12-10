"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Sun } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  aboveFoldTasks,
  trackHomeEvent,
  type HomeTask,
} from "./contract";
import { CompactEmptyState, ForwardArrow, PartialDataState } from "./HomeBits";
import type { RoleTaskCoverage } from "@aivo/role-tasks";
import { exactInboxCount } from "./inbox-count";
import type { SourceState } from "./contract";

export function PriorityInbox({
  role,
  tasks,
  promotedTaskId,
  allTasksLink,
  degraded,
  sourceStatus,
  coverage,
  className,
}: {
  role: string;
  tasks: HomeTask[];
  promotedTaskId?: string;
  allTasksLink?: { href: string; label: string };
  /**
   * Set when one or more task-source reads FAILED: the inbox must never
   * claim "nothing needs your attention" over unknown state (doc 13). Renders
   * in place of the all-clear row, or appended beneath a partial list.
   */
  degraded?: { message: string; onRetry?: () => void; retrying?: boolean };
  sourceStatus?: SourceState;
  coverage?: RoleTaskCoverage[];
  className?: string;
}) {
  const t = useTranslations("home.common");
  const freshness = useTranslations("home.freshness");
  const [expanded, setExpanded] = React.useState(false);
  const [filter, setFilter] = React.useState("");
  const [page, setPage] = React.useState(0);
  const previewTasks = tasks.filter((task) => task.id !== promotedTaskId);
  const { visible } = aboveFoldTasks(previewTasks);
  const kinds = Array.from(new Set(tasks.map((task) => task.taskKind).filter(Boolean))) as string[];
  const activeFilter = expanded ? filter : "";
  const filteredTasks = activeFilter ? tasks.filter((task) => task.taskKind === activeFilter) : tasks;
  const unreadable = sourceStatus === "failed" || sourceStatus === "denied";
  const exact = !degraded && !unreadable && sourceStatus !== "pending"
    ? exactInboxCount(filteredTasks, coverage, activeFilter) : undefined;
  const pageCount = Math.max(1, Math.ceil(filteredTasks.length / 10));
  const pageTasks = filteredTasks.slice(page * 10, page * 10 + 10);
  const totalCount = tasks.length;
  const confirmedEmpty = totalCount === 0 && !degraded && !unreadable && sourceStatus !== "pending" &&
    (coverage === undefined || exact === 0);

  React.useEffect(() => {
    if (totalCount === 0) {
      if (confirmedEmpty) trackHomeEvent({ event: "home.inbox.emptyShown", role, consolidated: true });
    } else {
      trackHomeEvent({
        event: "home.inbox.shown",
        role,
        taskTypes: visible.map((task) => task.category),
        totalCount,
      });
    }
    // Fire on first paint of a given inbox composition only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, totalCount, confirmedEmpty]);

  return (
    <section
      aria-label={t("needsAttention")}
      className={cn("rounded-panel border border-ws-border bg-ws-panel p-4 sm:p-5", className)}
    >
      <div className="mb-3 flex items-center justify-between gap-2 px-1">
        <h2 className="font-heading text-lg font-bold text-ink">{t("needsAttention")}</h2>
        {totalCount > visible.length && (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="text-sm font-extrabold text-ink hover:underline"
            aria-expanded={expanded}
          >
            {expanded
              ? t("showFewerTasks")
              : t("showAllReturnedTasks", { count: totalCount })}{" "}
            {!expanded && <ForwardArrow />}
          </button>
        )}
        {allTasksLink && <Link href={allTasksLink.href} className="text-xs font-bold text-ink">{allTasksLink.label}</Link>}
      </div>
      {(totalCount > 0 || (exact !== undefined && exact > 0)) && (
        <p className="mb-2 px-1 text-xs text-muted">
          {exact === undefined
            ? t("shownCountMoreMayExist", { count: filteredTasks.length })
            : t("totalTasksCount", { count: exact })}
        </p>
      )}
      {visible.length === 0 && !(expanded && pageTasks.length > 0) ? (
        sourceStatus === "pending" ? null : degraded ? (
          <PartialDataState
            message={degraded.message}
            onRetry={degraded.onRetry}
            retrying={degraded.retrying}
          />
        ) : unreadable || (totalCount === 0 && !confirmedEmpty) ? (
          <PartialDataState message={freshness("unavailable")} />
        ) : totalCount > 0 || (exact !== undefined && exact > 0) ? null : (
          <CompactEmptyState
            message={t("nothingNeedsAttention")}
            icon={<Sun className="size-4" aria-hidden />}
          />
        )
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {(expanded ? pageTasks : visible).map((task, position) => (
              <PriorityTaskCard key={task.id} role={role} task={task} position={position} />
            ))}
          </ul>
          {expanded && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-muted">
                {t("filterTaskKind")}
                <select
                  value={filter}
                  onChange={(event) => {
                    setFilter(event.target.value);
                    setPage(0);
                  }}
                  className="rounded border border-default bg-card px-2 py-1 text-ink"
                >
                  <option value="">{t("allTaskKinds")}</option>
                  {kinds.map((kind) => <option key={kind} value={kind}>{kind.replaceAll("_", " ")}</option>)}
                </select>
              </label>
              {pageCount > 1 && (
                <div className="flex items-center gap-2 text-xs text-muted">
                  <button type="button" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>
                    {t("previousPage")}
                  </button>
                  <span>{t("pageOf", { page: page + 1, count: pageCount })}</span>
                  <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => value + 1)}>
                    {t("nextPage")}
                  </button>
                </div>
              )}
            </div>
          )}
          {degraded && (
            <PartialDataState
              className="mt-2.5"
              message={degraded.message}
              onRetry={degraded.onRetry}
              retrying={degraded.retrying}
            />
          )}
        </>
      )}
    </section>
  );
}

/**
 * One row: tinted icon · what needs attention · context (learner · why ·
 * due IF server-provided) · status chip · one action. The row is a single
 * screen-reader item; the action button carries verb+object.
 */
export function PriorityTaskCard({
  role,
  task,
  position,
}: {
  role: string;
  task: HomeTask;
  position: number;
}) {
  const open = () => {
    trackHomeEvent({
      event: "home.task.opened",
      role,
      taskType: task.category,
      position,
      category: task.category,
    });
  };

  const meta = [task.context, task.dueLabel].filter(Boolean).join(" · ");

  return (
    <li className="flex items-center gap-3 rounded-ws-row border border-ws-border bg-card px-4 py-3">
      {task.icon && (
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full bg-ws-panel text-lg"
        >
          {task.icon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="line-clamp-2 break-words text-sm font-extrabold text-ink">
            {task.title}
          </span>
          {task.statusChip && (
            <span className="rounded-pill bg-amber-50 px-2 py-0.5 text-xs font-extrabold text-amber-700">
              {task.statusChip}
            </span>
          )}
        </div>
        {meta && <p className="mt-0.5 truncate text-xs text-muted">{meta}</p>}
      </div>
      {task.disabled ? (
        <span className="inline-flex min-h-[40px] shrink-0 items-center rounded-full border border-default bg-surface px-4 text-sm font-bold text-muted" aria-disabled="true">
          {task.actionLabel}
        </span>
      ) : task.href ? (
        <Link
          href={task.href}
          onClick={open}
          className={cn(
            "inline-flex min-h-[40px] shrink-0 items-center rounded-full border border-default bg-card px-4 text-sm font-extrabold text-ink",
            "hover:bg-ws-pill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
          )}
          aria-label={`${task.actionLabel}: ${task.title}`}
        >
          {task.actionLabel}
        </Link>
      ) : null}
      {task.disabledMessage && <span className="sr-only">{task.disabledMessage}</span>}
    </li>
  );
}
