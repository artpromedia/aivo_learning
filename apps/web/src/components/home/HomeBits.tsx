"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/states/Skeleton";
import { readAccessIssue, ReadAccessMessage, SignInLink } from "@/components/states/ReadAccess";
import { trackHomeEvent } from "./contract";

/* ------------------------------------------------------------------ */
/* ForwardArrow — decorative see-all arrow                             */
/* ------------------------------------------------------------------ */

/**
 * Decorative forward-arrow for "All →"-style links: hidden from screen
 * readers and mirrored under RTL (doc 15 — chevrons/arrows mirror).
 */
export function ForwardArrow() {
  return <ArrowRight aria-hidden className="inline-block size-4 rtl:-scale-x-100" />;
}

/* ------------------------------------------------------------------ */
/* CompactEmptyState — doc 13: empties are rows, never full cards      */
/* ------------------------------------------------------------------ */

/**
 * The one legal empty on a recomposed home: a single quiet row. Full-size
 * empty cards are allowed ONLY when they carry a real onboarding action
 * (parent first-run, board 1b) — that variant lives with the role home.
 */
export function CompactEmptyState({
  message,
  icon,
  action,
  className,
}: {
  message: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-2.5 rounded-ws-row border border-subtle bg-card px-4 py-3 text-sm text-muted",
        className,
      )}
    >
      {icon && <span aria-hidden>{icon}</span>}
      <span className="flex-1">{message}</span>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* PartialDataState — module-level degradation, page stays up          */
/* ------------------------------------------------------------------ */

export function PartialDataState({
  message,
  code,
  onRetry,
  retryLabel,
  retrying = false,
  className,
}: {
  message: string;
  code?: string;
  onRetry?: () => void;
  retryLabel?: string;
  retrying?: boolean;
  className?: string;
}) {
  const t = useTranslations("common");
  const access = readAccessIssue(code);
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-2.5 rounded-ws-row border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800",
        className,
      )}
    >
      <span className="flex-1">{access ? <ReadAccessMessage issue={access} /> : message}</span>
      {access === "signedOut" && <SignInLink />}
      {!access && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          aria-busy={retrying}
          className="shrink-0 font-extrabold text-ink hover:underline"
        >
          {retrying ? t("actions.retrying") : retryLabel ?? t("actions.tryAgain")}
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* AccessRestrictedState — restricted = absent or ONE quiet row        */
/* ------------------------------------------------------------------ */

/**
 * Zero-leak restricted row: no counts, no titles, no previews of what is
 * withheld — only that access is managed elsewhere (docs 08/13).
 */
export function AccessRestrictedState({
  message,
  detail,
  className,
}: {
  message: string;
  detail?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2.5 rounded-ws-row border border-subtle bg-card px-4 py-3",
        className,
      )}
    >
      <LockKeyhole aria-hidden className="mt-0.5 size-4 shrink-0 text-ink" />
      <div className="min-w-0">
        <p className="text-sm font-bold text-ink">{message}</p>
        {detail && <p className="mt-0.5 text-xs text-muted">{detail}</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* CompactMetricStrip — decision chips, not vanity KPI cards           */
/* ------------------------------------------------------------------ */

export interface MetricPillData {
  key: string;
  /** Rendered value ("6-day", "2", "24 min"). */
  value: string;
  /** Short label under/beside the value. */
  label: string;
  /** Full-sentence a11y label ("Six-day learning streak"). */
  ariaLabel: string;
  icon?: React.ReactNode;
  /**
   * When the read failed, pass unavailable + a reason INSTEAD of a zero —
   * zero-defaulting unavailable data is a defect (doc 13).
   */
  unavailable?: boolean;
  reason?: string;
}

export function MetricPill({ metric }: { metric: MetricPillData }) {
  if (metric.unavailable) {
    return (
      <span
        role="status"
        title={metric.reason}
        className="inline-flex items-center gap-1.5 rounded-pill border border-subtle bg-surface px-3 py-1.5 text-xs text-muted"
      >
        {metric.icon && <span aria-hidden>{metric.icon}</span>}
        <span>{metric.label}</span>
        <span aria-hidden>—</span>
        <span className="sr-only">{metric.reason ?? metric.ariaLabel}</span>
      </span>
    );
  }
  return (
    <span
      aria-label={metric.ariaLabel}
      className="inline-flex items-center gap-1.5 rounded-pill border border-default bg-card px-3 py-1.5"
    >
      {metric.icon && <span aria-hidden>{metric.icon}</span>}
      <span className="text-sm font-extrabold text-ink">{metric.value}</span>
      <span className="text-xs text-muted">{metric.label}</span>
    </span>
  );
}

export function CompactMetricStrip({
  metrics,
  trailing,
  className,
}: {
  metrics: MetricPillData[];
  /** Optional trailing chip (live in-a-lesson chip, homework row link). */
  trailing?: React.ReactNode;
  className?: string;
}) {
  if (metrics.length === 0 && !trailing) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {metrics.map((m) => (
        <MetricPill key={m.key} metric={m} />
      ))}
      {trailing}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* HomeSectionHeader                                                   */
/* ------------------------------------------------------------------ */

export function HomeSectionHeader({
  title,
  action,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-2.5 flex items-center justify-between gap-2", className)}>
      <h2 className="font-heading text-lg font-bold text-ink">{title}</h2>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* RoleQuickActions — L4 chips; low-frequency destinations go to nav   */
/* ------------------------------------------------------------------ */

export interface QuickAction {
  id: string;
  label: string;
  href?: string;
  onClick?: () => void;
  icon?: React.ReactNode;
}

export function RoleQuickActions({
  actions,
  className,
}: {
  actions: QuickAction[];
  className?: string;
}) {
  if (actions.length === 0) return null;
  return (
    <nav className={cn("flex flex-wrap gap-2", className)}>
      {actions.slice(0, 5).map((a) => {
        const inner = (
          <>
            {a.icon && <span aria-hidden>{a.icon}</span>}
            {a.label}
          </>
        );
        const cls =
          "inline-flex min-h-[40px] items-center gap-1.5 rounded-pill border border-default bg-card px-4 py-2 text-sm font-extrabold text-ink hover:bg-ws-pill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
        return a.href ? (
          <Link
            key={a.id}
            href={a.href}
            className={cls}
            onClick={() => trackHomeEvent({ event: "quickaction.used", id: a.id })}
          >
            {inner}
          </Link>
        ) : (
          <button
            key={a.id}
            type="button"
            className={cls}
            onClick={() => {
              trackHomeEvent({ event: "quickaction.used", id: a.id });
              a.onClick?.();
            }}
          >
            {inner}
          </button>
        );
      })}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* HomeSkeleton — structure-true (L1 → L2 → L3), no spinners           */
/* ------------------------------------------------------------------ */

export function HomeSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-[18px]" role="status" aria-busy="true" aria-label={label}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <Skeleton className="mb-2 h-3 w-40" />
          <Skeleton className="h-7 w-64" />
        </div>
        <Skeleton className="h-9 w-36 rounded-pill" />
      </div>
      <div className="h-[120px] rounded-panel bg-ws-panel" />
      <div className="space-y-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[62px] rounded-ws-row border border-default bg-card" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <div className="h-[220px] rounded-ws-card border border-default bg-card" />
        <div className="h-[220px] rounded-ws-card border border-default bg-card" />
      </div>
    </div>
  );
}
