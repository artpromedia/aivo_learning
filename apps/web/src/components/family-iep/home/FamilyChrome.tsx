"use client";

/**
 * Small shared chrome for the W5 family screens (home, goal explanation,
 * progress explanation, documents & history): warm card, kicker, back pill,
 * offline banner, and the shared loading skeleton. Palette per the W5
 * handoff with the contrast fixes documented in familyHomeState.ts.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import { Skeleton } from "@/components/states/Skeleton";
import { ErrorState } from "@/components/states/ErrorState";
import type { FamilyOverviewGoalWire } from "@/lib/api/iepCanonical";
import {
  describeGoalFreshness,
  isAccessRevokedError,
  isServiceUnavailableError,
  isSessionExpiredError,
  redactReceiptId,
} from "./familyHomeState";
import type { ParentPackageDownloadResult } from "./parentPackageDownload";
import { useOnline } from "./useOnline";

export function WarmCard({
  children,
  highlighted = false,
  className,
  ...rest
}: { children: React.ReactNode; highlighted?: boolean; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={[
        "rounded-md border bg-card p-5 sm:p-6",
        highlighted ? "border-action" : "border-subtle",
        className,
      ].filter(Boolean).join(" ")}
      {...rest}
    >
      {children}
    </div>
  );
}

export function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="text-xs font-semibold uppercase !tracking-[0.06em] text-muted"
    >
      {children}
    </div>
  );
}

/** Warm back pill (§6.2/§6.3 "← …'s plan"). Always a real navigation. */
export function BackPill({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-[44px] items-center gap-2 self-start rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink underline-offset-4 hover:bg-canvas-cool hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
    >
      <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden /> {label}
    </Link>
  );
}

/**
 * W5 §6.15 offline banner — informational, driven ONLY by the browser's own
 * connectivity signal. Reading stays available; nothing is disabled here
 * (writes fail honestly at the transport with their own errors).
 */
export function OfflineBanner() {
  const t = useTranslations("familyIep.home");
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className="rounded-md border border-warning/40 bg-warning/10 px-4 py-2.5 text-sm font-semibold text-warning"
    >
      {t("offlineBanner")}
    </div>
  );
}

/** W5 §6.14 loading skeleton: title bar, journey block, two cards, status line. */
export function FamilyLoadingSkeleton() {
  const t = useTranslations("familyIep.home");
  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <div className="space-y-3">
        <Skeleton className="h-4 w-36 rounded-sm" />
        <Skeleton className="h-9 w-[55%] rounded-sm" />
        <Skeleton className="h-5 w-[70%] rounded-sm" />
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <Skeleton className="h-40 w-full rounded-md" />
          <Skeleton className="h-56 w-full rounded-md" />
        </div>
        <div className="space-y-4 lg:col-span-4">
          <Skeleton className="h-32 w-full rounded-md" />
          <Skeleton className="h-32 w-full rounded-md" />
        </div>
      </div>
      <p role="status" className="text-center text-sm font-semibold text-muted">
        {t("loading")}
      </p>
    </div>
  );
}

export function FamilyPageHeader({
  eyebrow,
  title,
  description,
  backHref,
  backLabel,
  primaryAction,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  primaryAction?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-2">
        {backHref && backLabel && (
          <Link
            href={backHref}
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-ink underline-offset-4 hover:text-action hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />
            {backLabel}
          </Link>
        )}
        {eyebrow && <div className="text-xs font-semibold uppercase !tracking-[0.06em] text-muted">{eyebrow}</div>}
        <h1 className="font-heading text-2xl font-bold leading-tight text-ink sm:text-3xl">{title}</h1>
        {description && <p className="max-w-prose text-base text-muted-strong">{description}</p>}
      </div>
      {primaryAction && <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">{primaryAction}</div>}
    </header>
  );
}

/**
 * Shared canonical error renderer for family IEP screens:
 *   - 401: session expired → prompt to sign in again
 *   - 403: access revoked / permission denied → honest refusal without retry loop
 *   - 503 / unreachable: temporary service unavailable → retry
 *   - other: fallback ErrorState with retry
 */
export function FamilyCanonicalErrorState({
  error,
  fallbackTitle,
  fallbackBody,
  deniedTitle = "Access not permitted",
  deniedBody = "You do not currently have permission to view this learner's IEP records. If you believe this is a mistake, contact your school team.",
  onRetry,
}: {
  error: { code?: string; message?: string; ref?: string } | undefined;
  fallbackTitle: string;
  fallbackBody?: string;
  deniedTitle?: string;
  deniedBody?: string;
  onRetry?: () => void;
}) {
  if (isSessionExpiredError(error)) {
    return (
      <div role="alert" data-error-kind="session-expired" className="rounded-md border border-default bg-card p-5">
        <h2 className="text-base font-extrabold text-ink">Your session has expired</h2>
        <p className="mt-1.5 text-sm font-semibold leading-relaxed text-ink-2">
          Please sign in again to continue viewing your child&apos;s IEP records.
        </p>
        <div className="mt-4">
          <Link
            href="/signin"
            className="inline-flex min-h-[44px] items-center rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            Sign in again
          </Link>
        </div>
      </div>
    );
  }
  if (isAccessRevokedError(error)) {
    return (
      <div role="alert" data-error-kind="access-denied" className="rounded-md border border-default bg-surface p-5">
        <h2 className="text-base font-extrabold text-ink">{deniedTitle}</h2>
        <p className="mt-1.5 text-sm font-semibold leading-relaxed text-ink-2">{deniedBody}</p>
      </div>
    );
  }
  if (isServiceUnavailableError(error)) {
    return (
      <div data-error-kind="service-unavailable">
        <ErrorState
          title="Service temporarily unavailable"
          body="We couldn't reach the IEP service right now. Your child's records are safe — please try again in a moment."
          code={error?.code}
          onRetry={onRetry}
        />
      </div>
    );
  }
  return <ErrorState title={fallbackTitle} body={fallbackBody} code={error?.code} onRetry={onRetry} />;
}

/**
 * Renders server-derived goal progress freshness (`snapshotAsOf`,
 * `latestObservationAt`, `snapshotStale`) and clearly distinguishes
 * "No released progress yet".
 */
export function GoalFreshnessMeta({
  goal,
  locale = "en",
}: {
  goal: Pick<FamilyOverviewGoalWire, "progress" | "snapshotAsOf" | "latestObservationAt" | "snapshotStale">;
  locale?: string;
}) {
  const { snapshotAsOfLabel, latestObservationLabel, isStale, noReleasedProgress } = describeGoalFreshness(
    goal,
    locale,
  );
  if (!snapshotAsOfLabel && !latestObservationLabel && !isStale && !noReleasedProgress) return null;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-muted">
      {noReleasedProgress && (
        <span
          data-progress-empty="true"
          className="inline-flex items-center rounded-sm border border-subtle bg-canvas-cool px-2 py-0.5 text-xs font-semibold text-muted-strong"
        >
          No released progress yet
        </span>
      )}
      {snapshotAsOfLabel && (
        <span data-snapshot-as-of={goal.snapshotAsOf ?? undefined}>
          Progress as of {snapshotAsOfLabel}
        </span>
      )}
      {latestObservationLabel && (
        <span data-latest-observation-at={goal.latestObservationAt ?? undefined}>
          Latest observation {latestObservationLabel}
        </span>
      )}
      {isStale && (
        <span
          data-snapshot-stale="true"
          className="inline-flex items-center rounded-sm border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900"
        >
          Stale — newer observations recorded since this snapshot
        </span>
      )}
    </span>
  );
}

/**
 * Displays verification metadata returned by `downloadParentPackage` so
 * families can compare the downloaded copy's content hash and redacted receipt
 * ID with the school's record.
 */
export function DownloadVerificationBadge({ result }: { result: ParentPackageDownloadResult | null }) {
  if (!result || !result.ok) return null;
  if (!result.contentHash && !result.receiptId) return null;
  return (
    <div
      role="status"
      data-download-verification="true"
      className="mt-2 rounded-md border border-subtle bg-surface px-3 py-2 text-xs text-muted-strong"
    >
      <div className="font-bold text-ink">Downloaded copy verification</div>
      {result.contentHash && (
        <div className="mt-0.5">
          Content hash:{" "}
          <code data-download-hash={result.contentHash} className="break-all font-mono text-ink">
            {result.contentHash}
          </code>
        </div>
      )}
      {result.receiptId && (
        <div className="mt-0.5">
          Receipt ID:{" "}
          <code data-download-receipt={redactReceiptId(result.receiptId)} className="font-mono text-ink">
            {redactReceiptId(result.receiptId)}
          </code>
        </div>
      )}
    </div>
  );
}
