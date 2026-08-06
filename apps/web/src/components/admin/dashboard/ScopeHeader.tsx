"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";
import { FreshnessBadge } from "@/components/admin/PermissionStates";
import { freshnessOf, type SnapshotView } from "./read-state";

/**
 * Dashboard scope header (SPEC §8/§14, closes P1-6 at the page level): the
 * REAL org/school name (or a localized generic label until it resolves —
 * never a canned name), the orgKind terminology chip, the page-level
 * snapshot state with its read time, and one page-level refresh — the only
 * retry control the dashboard needs (per-card retries would each re-run the
 * same page read anyway).
 */
export function ScopeHeader({
  scopeName,
  orgKindLabel,
  title,
  sub,
  snapshot,
  onRefresh,
  refreshing,
  actions,
  menu,
}: {
  scopeName: string;
  /** Localized org-kind chip, e.g. "School district" / "Nonprofit organization". */
  orgKindLabel?: string;
  title: string;
  sub?: string;
  snapshot: SnapshotView;
  onRefresh: () => void;
  refreshing?: boolean;
  /** Real page actions (e.g. Connect SIS / Import roster) — principals only. */
  actions?: React.ReactNode;
  /** The existing account/workspace menu. */
  menu?: React.ReactNode;
}) {
  const t = useTranslations("admin.dashboard");
  const format = useFormatter();

  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-primary">
            {scopeName}
          </span>
          {orgKindLabel ? (
            <span className="rounded-pill border border-subtle bg-surface px-2 py-0.5 text-[12px] font-bold text-muted">
              {orgKindLabel}
            </span>
          ) : null}
        </div>
        <h1 className="font-heading text-[28px] font-bold text-ink">{title}</h1>
        {sub ? <div className="text-sm text-muted-faint">{sub}</div> : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-2" aria-live="polite">
          <FreshnessBadge
            freshness={freshnessOf(snapshot.state)}
            missing={snapshot.unreadable.join(", ")}
          />
          {snapshot.readAt ? (
            <span className="text-[12px] text-muted-faint">
              {t("readAt", {
                time: format.dateTime(new Date(snapshot.readAt), {
                  hour: "numeric",
                  minute: "numeric",
                }),
              })}
            </span>
          ) : null}
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1 rounded-pill border border-default bg-card px-2.5 py-1 text-[12px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
          >
            <RefreshCw className="size-3 shrink-0 motion-reduce:animate-none" aria-hidden />
            {t("refresh")}
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {actions}
        {menu}
      </div>
    </div>
  );
}
