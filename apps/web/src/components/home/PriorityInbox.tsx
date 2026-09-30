"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import {
  aboveFoldTasks,
  trackHomeEvent,
  type HomeTask,
} from "./contract";
import { CompactEmptyState, ForwardArrow, PartialDataState } from "./HomeBits";

/**
 * L2 — ≤3 PriorityTaskCards above the fold, ordered by the shared contract
 * (safety → required → due → intervention → communication → continuation).
 * Empty renders ONE consolidated compact row — never a stack of empty cards,
 * and never hidden entirely on adult homes.
 */
export function PriorityInbox({
  role,
  tasks,
  allTasksHref,
  degraded,
  className,
}: {
  role: string;
  tasks: HomeTask[];
  /** Destination for the "All tasks (n)" overflow link. */
  allTasksHref?: string;
  /**
   * Set when one or more task-source reads FAILED: the inbox must never
   * claim "nothing needs your attention" over unknown state (doc 13). Renders
   * in place of the all-clear row, or appended beneath a partial list.
   */
  degraded?: { message: string; onRetry?: () => void };
  className?: string;
}) {
  const t = useTranslations("home.common");
  const { visible, totalCount } = aboveFoldTasks(tasks);

  React.useEffect(() => {
    if (totalCount === 0) {
      trackHomeEvent({ event: "home.inbox.emptyShown", role, consolidated: true });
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
  }, [role, totalCount]);

  return (
    <section
      aria-label={t("needsAttention")}
      className={cn("rounded-panel border border-ws-border bg-ws-panel p-4 sm:p-5", className)}
    >
      <div className="mb-3 flex items-center justify-between gap-2 px-1">
        <h2 className="font-heading text-[17px] font-bold text-ink">{t("needsAttention")}</h2>
        {totalCount > visible.length && allTasksHref && (
          <Link
            href={allTasksHref}
            className="text-[13px] font-extrabold text-primary hover:underline"
          >
            {t("allTasks", { count: totalCount })} <ForwardArrow />
          </Link>
        )}
      </div>
      {visible.length === 0 ? (
        degraded ? (
          <PartialDataState message={degraded.message} onRetry={degraded.onRetry} />
        ) : (
          <CompactEmptyState message={t("nothingNeedsAttention")} icon="🌤" />
        )
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {visible.map((task, position) => (
              <PriorityTaskCard key={task.id} role={role} task={task} position={position} />
            ))}
          </ul>
          {degraded && (
            <PartialDataState
              className="mt-2.5"
              message={degraded.message}
              onRetry={degraded.onRetry}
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
          className="grid size-10 shrink-0 place-items-center rounded-full bg-ws-panel text-[17px]"
        >
          {task.icon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-[13.5px] font-extrabold text-ink" title={task.title}>
            {task.title}
          </span>
          {task.statusChip && (
            <span className="rounded-pill bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-700">
              {task.statusChip}
            </span>
          )}
        </div>
        {meta && <p className="mt-0.5 truncate text-[12.5px] text-muted">{meta}</p>}
      </div>
      {task.href && (
        <Link
          href={task.href}
          onClick={open}
          className={cn(
            "inline-flex min-h-[40px] shrink-0 items-center rounded-full border border-default bg-card px-4 text-[13px] font-extrabold text-primary",
            "hover:bg-ws-pill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          )}
          aria-label={`${task.actionLabel}: ${task.title}`}
        >
          {task.actionLabel}
        </Link>
      )}
    </li>
  );
}
