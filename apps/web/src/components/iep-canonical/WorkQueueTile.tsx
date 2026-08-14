import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export interface WorkQueueTileProps {
  label: string;
  count: number | null;
  /** Required whenever `count` is null — 05-states.md "unavailable … never renders 0". */
  unavailableReason?: string;
  /** In-page anchor ("#queue-id") or a real route this tile's queue lives at. Omit for a non-interactive tile. */
  deepLink?: string;
  tone?: "neutral" | "amber" | "red" | "green";
  className?: string;
}

const TONE_COLOR: Record<NonNullable<WorkQueueTileProps["tone"]>, string> = {
  neutral: "#1E293B",
  amber: "#B45309",
  red: "#B91C1C",
  green: "#047857",
};

/**
 * 04-components.md `WorkQueueTile`: `{ key, label, count|null, unavailableReason?, deepLink }`.
 * Rule: `count === null` renders the reason word ("unavailable",
 * "suppressed_small_cohort"), NEVER 0. Every interactive tile is a real
 * `<a>`/`<Link>` (never a `<div onClick>`) — `aria-label` states the count
 * (or the unavailable reason) and that activating it opens the queue, per
 * "tiles are buttons/links with aria-label…".
 */
export function WorkQueueTile({ label, count, unavailableReason, deepLink, tone = "neutral", className }: WorkQueueTileProps) {
  const t = useTranslations("iep.canonical.queueTable");
  const isUnavailable = count === null;
  const reasonWord = unavailableReason ?? t("unavailable");
  const display = isUnavailable ? reasonWord : count.toLocaleString();
  const ariaLabel = isUnavailable
    ? `${label}: unavailable — ${reasonWord}`
    : deepLink
      ? `${label}: ${count} — open queue`
      : `${label}: ${count}`;

  const body = (
    <>
      <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted">{label}</div>
      <div
        className={cn(
          "mt-1 font-heading text-[22px] font-bold leading-tight",
          isUnavailable && "text-[13px] font-extrabold normal-case leading-snug",
        )}
        style={{ color: isUnavailable ? "#64748B" : TONE_COLOR[tone] }}
      >
        {display}
      </div>
    </>
  );

  const classes = cn(
    "block w-full rounded-[16px] border border-default bg-card p-[14px] text-left transition-colors",
    deepLink && "hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
    className,
  );

  if (!deepLink) {
    return (
      <div className={classes} aria-label={ariaLabel} role="group">
        {body}
      </div>
    );
  }
  if (deepLink.startsWith("#")) {
    return (
      <a href={deepLink} className={classes} aria-label={ariaLabel}>
        {body}
      </a>
    );
  }
  return (
    <Link href={deepLink} className={classes} aria-label={ariaLabel}>
      {body}
    </Link>
  );
}

export interface QueueRow {
  key: string;
  label: string;
  count: number | null;
  unavailableReason?: string;
  detail?: string;
}

/**
 * 04-components.md `QueueTable` — the row-level detail a `WorkQueueTile`'s
 * `deepLink` lands on. Same null-count rule as the tile: a null count
 * renders its reason, never 0.
 */
export function QueueTable({ rows, id, caption }: { rows: QueueRow[]; id?: string; caption?: string }) {
  const t = useTranslations("iep.canonical.queueTable");
  return (
    <div id={id} className="overflow-x-auto rounded-input border border-default">
      <table className="w-full min-w-[520px] text-left text-[12.5px]">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="bg-surface text-[11px] font-extrabold uppercase tracking-wide text-muted">
          <tr>
            <th className="px-3 py-2">{t("queue")}</th>
            <th className="px-3 py-2">{t("count")}</th>
            <th className="px-3 py-2">{t("detail")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-default">
              <td className="px-3 py-2 font-bold text-ink">{r.label}</td>
              <td className="px-3 py-2 text-ink-2">
                {r.count === null ? (r.unavailableReason ?? t("unavailable")) : r.count.toLocaleString()}
              </td>
              <td className="px-3 py-2 text-muted">{r.detail ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
