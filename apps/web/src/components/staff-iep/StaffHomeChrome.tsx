"use client";

/**
 * Shared chrome for the W4 staff role homes (`/staff/caseload`,
 * `/staff/teacher`, `/staff/provider` — docs/design-implementation/specs/
 * w4-spec.md §4): the headline row, the KPI grid wrapper, and the
 * data-state banner.
 *
 * Data-state honesty (w4-spec §3.4, prompt rule "render live/cached/stale/
 * error ONLY from real read outcomes"):
 *   - "live"   → no banner at all (the `saved` row of the DST table); the
 *                `Freshness` chip carries the real client capture time and
 *                flips itself to the stale treatment after 15 minutes.
 *   - "error"  → `PartialReadBanner` (role="alert") naming the failed read
 *                and its real reason, with a Retry that re-runs that exact
 *                read. Full boot failures use the shared `ErrorState`.
 *   - There is NO offline banner here: the prototype's offline copy promises
 *     "edits queue and sync when you reconnect", and no such queue exists in
 *     this codebase — rendering that banner would be a lie (recorded in the
 *     implementation report as a §3.4 state that does not ship).
 */
import * as React from "react";
import { Freshness } from "@/components/iep-canonical/Freshness";

/** Headline row: h1 + subtitle + the real-freshness chip (§4 layout item 1). */
export function StaffHomeHeader({
  title,
  subtitle,
  fetchedAt,
  onRefresh,
}: {
  title: string;
  subtitle: string;
  fetchedAt: number | null;
  onRefresh: () => void;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="font-heading text-xl font-bold text-ink">{title}</h1>
        <p className="text-[13px] font-semibold text-muted-strong">{subtitle}</p>
      </div>
      <Freshness fetchedAt={fetchedAt} onRefresh={onRefresh} />
    </div>
  );
}

/** KPI grid (§4 layout item 2): 2-up narrow, 4-up wide. Children are `WorkQueueTile`s. */
export function StaffKpiGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
}

/**
 * §3.4 "unavailable" banner for a PARTIAL read failure: one of the home's
 * reads failed while the rest rendered. Always carries the backend's own
 * reason and a Retry wired to the real reload of that read — never a
 * simulated state, never rendered on a successful read.
 */
export function PartialReadBanner({
  text,
  retryLabel,
  onRetry,
}: {
  text: string;
  retryLabel: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2.5 rounded-input border border-amber-200 bg-amber-50 px-4 py-3"
    >
      <span className="text-[12.5px] font-bold text-amber-800">{text}</span>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-pill border border-amber-300 bg-card px-3.5 py-1.5 text-[12px] font-extrabold text-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {retryLabel}
      </button>
    </div>
  );
}

/** Queue header (§4 layout item 3): h2 + explanatory sub. */
export function StaffQueueHeader({
  id,
  title,
  subtitle,
  action,
}: {
  id: string;
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 id={id} className="text-[14px] font-extrabold text-ink">
          {title}
        </h2>
        <p className="text-[12px] text-muted-faint">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

/** Due pill (§3.7 duePill): urgent (overdue / due within 7 days) vs neutral. */
export function DuePill({ label, urgent }: { label: string; urgent: boolean }) {
  return (
    <span
      className={
        urgent
          ? "inline-flex items-center whitespace-nowrap rounded-pill border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-extrabold text-red-700"
          : "inline-flex items-center whitespace-nowrap rounded-pill border border-default bg-surface px-2.5 py-0.5 text-[11px] font-extrabold text-muted-strong"
      }
    >
      {label}
    </span>
  );
}

/** Loading skeleton shared by the three homes. */
export function HomeSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-3">
      <div className="h-10 w-64 animate-pulse rounded-[10px] bg-slate-100" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[72px] animate-pulse rounded-[16px] bg-slate-100" />
        ))}
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[84px] animate-pulse rounded-[16px] bg-slate-100" />
      ))}
    </div>
  );
}
