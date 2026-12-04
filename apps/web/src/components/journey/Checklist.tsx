"use client";

/**
 * ChecklistGroup / ChecklistRow — inventory #8.
 *
 * The setup home's three groups (Required · Optional · Complete) and their
 * rows, rendered from the ONE server-derived checklist. Every row carries:
 * a 36px status tile, the task title, its role and requirement chips, a status
 * line in plain language, and at most two visible actions with the rest behind
 * an overflow — the shape Station 1 pin 4 specifies.
 *
 * Not negotiable, and enforced by tests:
 *   • the group header states its plain-language definition ("Required means
 *     the baseline will wait…", "Just you is enough");
 *   • a row's status is icon + word, never colour alone;
 *   • nothing in here recomputes completion — `item.status` came from the
 *     server through buildSetupChecklist.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { MoreHorizontal } from "lucide-react";
import type { ChecklistAction, ChecklistGroup as GroupName, ChecklistItem } from "@/lib/journey/setup-checklist";
import { ROW_ICON_GLYPH } from "@/lib/journey/status-grammar";
import { RoleBadge } from "./RoleBadge";
import { RequirementChip, StatusChip } from "./StatusChip";
import { TaskSizeChip } from "./EffortChips";
import type { TaskSize } from "@/lib/journey/status-grammar";
import { cn } from "@/lib/cn";

const ROW_TILE_CLASS: Record<string, string> = {
  complete: "bg-journey-status-complete-bg text-journey-status-complete-fg",
  progress: "bg-journey-status-progress-bg text-journey-status-progress-fg",
  waiting: "bg-journey-status-waiting-bg text-journey-status-waiting-fg",
  decision: "bg-journey-status-decision-bg text-journey-status-decision-fg",
  blocked: "bg-journey-status-blocked-bg text-journey-status-blocked-fg",
  failure: "bg-journey-status-failure-bg text-journey-status-failure-fg",
  expired: "bg-journey-status-expired-bg text-journey-status-expired-fg",
  waived: "bg-journey-status-waived-bg text-journey-status-waived-fg",
  required: "bg-journey-status-waiting-bg text-journey-status-waiting-fg",
  optional: "bg-journey-status-waiting-bg text-journey-status-waiting-fg",
  not_started: "bg-journey-status-waiting-bg text-journey-status-waiting-fg",
};

export interface ChecklistRowProps {
  item: ChecklistItem;
  /** Task size when the instrument's question count is known; else omitted. */
  taskSize?: TaskSize | null;
  onAction?: (action: ChecklistAction, item: ChecklistItem) => void;
  className?: string;
}

export function ChecklistRow({ item, taskSize = null, onAction, className }: ChecklistRowProps) {
  const t = useTranslations("parent.journey");
  const [overflowOpen, setOverflowOpen] = React.useState(false);

  const [primary, ...rest] = item.actions;
  // A member-anchored row reads possessively ("Devon Carter's parent
  // assessment"); a station row reads as a plain task noun. Two catalog keys
  // rather than a string concat, because possessive grammar is not universal.
  const tEvidence = useTranslations("parent.readiness.evidenceTypes");
  // A required document other than the support record is named by its own
  // evidence type, so two required documents never share one title.
  const title = item.documentTitleType
    ? tEvidence(item.documentTitleType)
    : item.memberName
      ? t(`checklist.itemsOwned.${item.labelKey}`, { name: item.memberName })
      : t(`checklist.items.${item.labelKey}`);
  const statusLine = t(`checklist.statusLines.${item.statusKey}`);

  return (
    <li
      className={cn("flex min-w-0 flex-wrap items-start gap-3 border-t border-subtle px-4 py-3 first:border-t-0 min-[480px]:flex-nowrap min-[480px]:items-center", className)}
      data-checklist-item={item.id}
      data-status={item.status}
      data-evidence-type={item.evidenceType ?? undefined}
      data-label-key={item.documentTitleType ?? item.labelKey}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-xl text-sm font-extrabold",
          ROW_TILE_CLASS[item.rowIcon] ?? ROW_TILE_CLASS.waiting,
        )}
      >
        {ROW_ICON_GLYPH[item.rowIcon]}
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-extrabold text-journey-ink">{title}</h4>
          {item.role ? <RoleBadge role={item.role} /> : null}
          {item.group !== "complete" ? <RequirementChip required={item.required} /> : null}
          <TaskSizeChip size={taskSize} />
        </div>
        {/* Icon + word: the tile glyph above is aria-hidden, so the state word
            lives here where assistive technology reads it with the row. */}
        <p className="text-sm text-muted">
          <span className="sr-only">{t(`status.${item.status}`)} · </span>
          {statusLine}
        </p>
      </div>

      <div className="flex w-full shrink-0 basis-full items-center gap-2 min-[480px]:basis-auto min-[480px]:w-auto">
        {primary ? (
          <button
            type="button"
            data-checklist-action={primary}
            onClick={() => onAction?.(primary, item)}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-pill border border-default bg-card px-3.5 text-sm font-extrabold text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 min-[480px]:w-auto"
          >
            {t(`checklist.actions.${primary}`)}
          </button>
        ) : null}
        {rest.length > 0 ? (
          <div className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={overflowOpen}
              aria-label={t("checklist.moreActions", { task: title })}
              onClick={() => setOverflowOpen((open) => !open)}
            className="grid size-9 min-h-[36px] place-items-center rounded-full border border-default bg-card text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <MoreHorizontal className="size-4" aria-hidden />
            </button>
            {overflowOpen ? (
              <ul
                role="menu"
                className="absolute end-0 z-10 mt-1 min-w-44 rounded-xl border border-subtle bg-card p-1 shadow-modal"
              >
                {rest.map((action) => (
                  <li key={action} role="none">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOverflowOpen(false);
                        onAction?.(action, item);
                      }}
                      className="w-full rounded-lg px-3 py-2 text-start text-sm font-bold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {t(`checklist.actions.${action}`)}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

export interface ChecklistGroupProps {
  group: GroupName;
  items: readonly ChecklistItem[];
  learnerName: string;
  /** Complete group starts collapsed on the artboard; required never does. */
  defaultOpen?: boolean;
  onAction?: (action: ChecklistAction, item: ChecklistItem) => void;
  className?: string;
  /** Overrides the heading id when one page shows two groups of the same kind. */
  headingId?: string;
}

export function ChecklistGroup({
  group,
  items,
  learnerName,
  defaultOpen,
  onAction,
  className,
  headingId: headingIdOverride,
}: ChecklistGroupProps) {
  const t = useTranslations("parent.journey");
  const [open, setOpen] = React.useState(defaultOpen ?? group !== "complete");
  const headingId = headingIdOverride ?? `journey-group-${group}`;

  if (items.length === 0) return null;

  return (
    <section
      className={cn("overflow-hidden rounded-card border border-subtle bg-card shadow-card", className)}
      aria-labelledby={headingId}
      data-checklist-group={group}
    >
      <header className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h3 id={headingId} className="font-display text-base font-bold text-journey-ink">
              {t(`checklist.groups.${group}.title`, { name: learnerName })}
            </h3>
            <StatusChip
              status={group === "complete" ? "complete" : group === "required" ? "required" : "optional"}
              label={String(items.length)}
            />
          </div>
          {/* The plain-language definition is part of the group, not a tooltip:
              "Required means the baseline will wait for these." */}
          <p className="max-w-prose text-sm text-muted">{t(`checklist.groups.${group}.definition`, { name: learnerName })}</p>
        </div>
        {group === "complete" ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${headingId}-list`}
            onClick={() => setOpen((v) => !v)}
            className="min-h-[36px] rounded-pill border border-default px-3 text-xs font-extrabold text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {open ? t("checklist.collapse") : t("checklist.expand")}
          </button>
        ) : null}
      </header>
      {open ? (
        <ul id={`${headingId}-list`} className="flex flex-col">
          {items.map((item) => (
            <ChecklistRow key={item.id} item={item} onAction={onAction} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
