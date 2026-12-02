"use client";

/**
 * Warm-system page kit for the staff IEP surfaces (caseload, case workspace,
 * IEP workspace, provider and teacher adaptive screens). Visual only: every
 * string arrives as a prop from the caller's own namespace, and no component
 * here fetches, navigates or decides state — callers pass the real read
 * outcome and these only render it.
 */
import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, CircleSlash, Inbox, Loader2, Lock, RotateCw, WifiOff, Clock } from "lucide-react";
import { cn } from "@/lib/cn";

export const STAFF_FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

export const STAFF_PRIMARY_BUTTON = `action-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-action bg-action px-4 text-sm font-bold text-action-fg transition-colors hover:bg-action-hover disabled:cursor-not-allowed disabled:opacity-60 ${STAFF_FOCUS}`;

export const STAFF_SECONDARY_BUTTON = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-action border border-default bg-card px-4 text-sm font-bold text-ink transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-60 ${STAFF_FOCUS}`;

export const STAFF_QUIET_BUTTON = `inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-action px-2.5 text-sm font-bold text-ink-2 transition-colors hover:bg-surface-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-60 ${STAFF_FOCUS}`;

export const STAFF_DANGER_BUTTON = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-action border border-journey-status-failure-border bg-card px-4 text-sm font-bold text-journey-status-failure-fg transition-colors hover:bg-journey-status-failure-bg disabled:cursor-not-allowed disabled:opacity-60 ${STAFF_FOCUS}`;

export const STAFF_LINK = `rounded-sm font-bold text-ink underline decoration-1 underline-offset-2 hover:no-underline ${STAFF_FOCUS}`;

export const STAFF_INPUT = `min-h-[44px] w-full rounded-input border border-default bg-card px-3 text-sm text-ink placeholder:text-muted disabled:cursor-not-allowed disabled:bg-surface ${STAFF_FOCUS}`;

export const STAFF_TEXTAREA = `min-h-[96px] w-full rounded-input border border-default bg-card px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-muted disabled:cursor-not-allowed disabled:bg-surface ${STAFF_FOCUS}`;

export const STAFF_LABEL = "text-sm font-bold text-ink";

export const STAFF_HINT = "text-xs text-muted-strong";

/** 8px flat card (rows, tiles, list items). */
export const STAFF_CARD = "rounded-card border border-default bg-card";

/** 12px section panel. */
export const STAFF_PANEL = "rounded-lg border border-default bg-card p-4 min-[834px]:p-5";

/** Dense row inside a panel list. */
export const STAFF_ROW = "flex flex-col gap-2 border-b border-subtle py-3 last:border-b-0 min-[834px]:flex-row min-[834px]:items-center min-[834px]:justify-between";

export type StaffTone = "neutral" | "success" | "progress" | "warning" | "danger" | "info";

const TONE: Record<StaffTone, string> = {
  neutral: "border-default bg-surface text-ink-2",
  success: "border-journey-status-complete-border bg-journey-status-complete-bg text-journey-status-complete-fg",
  progress: "border-journey-status-progress-border bg-journey-status-progress-bg text-journey-status-progress-fg",
  warning: "border-journey-status-waiting-border bg-journey-status-waiting-bg text-journey-status-waiting-fg",
  danger: "border-journey-status-failure-border bg-journey-status-failure-bg text-journey-status-failure-fg",
  info: "border-journey-status-decision-border bg-journey-status-decision-bg text-journey-status-decision-fg",
};

export function staffToneClass(tone: StaffTone): string {
  return TONE[tone];
}

/** 6px status chip; always carries text, never colour alone. */
export function StaffChip({
  tone = "neutral",
  icon,
  children,
  className,
}: {
  tone?: StaffTone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex min-h-[24px] items-center gap-1 whitespace-nowrap rounded-chip border px-2 text-xs font-bold",
        TONE[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

/** Page root: cream canvas content column with the forest focus ring scoped to it. */
export function StaffPage({
  children,
  width = "wide",
  className,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { width?: "narrow" | "default" | "wide" }) {
  return (
    <div
      {...rest}
      className={cn(
        "[--focus-ring-color:var(--action-bg)] [&_:focus-visible]:outline-action mx-auto flex w-full min-w-0 flex-col gap-5 px-4 py-6 min-[834px]:px-6 min-[834px]:py-8",
        width === "narrow" ? "max-w-3xl" : width === "default" ? "max-w-5xl" : "max-w-7xl",
        className,
      )}
    >
      {children}
    </div>
  );
}

export interface StaffCrumb {
  label: string;
  href?: string;
}

/** Consistent page header: optional back link / breadcrumbs, title, purpose line, meta and one primary action. */
export function StaffPageHeader({
  title,
  purpose,
  eyebrow,
  back,
  crumbs,
  crumbsLabel,
  meta,
  actions,
  titleId,
  className,
}: {
  title: React.ReactNode;
  purpose?: React.ReactNode;
  eyebrow?: React.ReactNode;
  back?: { href: string; label: string };
  crumbs?: readonly StaffCrumb[];
  crumbsLabel?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  titleId?: string;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-3", className)}>
      {crumbs?.length ? (
        <nav aria-label={crumbsLabel}>
          <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-strong">
            {crumbs.map((crumb, index) => {
              const current = index === crumbs.length - 1;
              return (
                <li key={`${crumb.label}-${index}`} className="flex items-center gap-1">
                  {index > 0 ? <ChevronRight className="size-3.5 rtl:rotate-180" aria-hidden /> : null}
                  {crumb.href && !current ? (
                    <Link href={crumb.href} className={cn("rounded-sm underline underline-offset-2 hover:text-ink", STAFF_FOCUS)}>
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current={current ? "page" : undefined}>{crumb.label}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : back ? (
        <Link
          href={back.href}
          className={cn("inline-flex w-fit items-center gap-1 rounded-sm text-sm font-bold text-ink-2 hover:text-ink", STAFF_FOCUS)}
        >
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-col gap-3 min-[834px]:flex-row min-[834px]:items-start min-[834px]:justify-between">
        <div className="min-w-0">
          {eyebrow ? <p className="mb-1 text-xs font-bold text-muted-strong">{eyebrow}</p> : null}
          <h1 id={titleId} className="break-words font-heading text-2xl font-bold text-ink min-[834px]:text-3xl">
            {title}
          </h1>
          {purpose ? <p data-testid="staff-page-purpose" className="mt-1.5 max-w-3xl text-base text-ink-2">{purpose}</p> : null}
          {meta ? <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div> : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2 min-[834px]:shrink-0 min-[834px]:justify-end">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}

/** Section card: 12px panel with an h2 header row. */
export function StaffSection({
  title,
  description,
  actions,
  headingId,
  headingLevel = 2,
  children,
  className,
  bodyClassName,
  ...rest
}: Omit<React.HTMLAttributes<HTMLElement>, "title"> & {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  headingId?: string;
  headingLevel?: 2 | 3;
  bodyClassName?: string;
}) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return (
    <section {...rest} aria-labelledby={rest["aria-labelledby"] ?? (title ? headingId : undefined)} className={cn(STAFF_PANEL, className)}>
      {title || actions ? (
        <div className="mb-4 flex flex-col gap-2 min-[834px]:flex-row min-[834px]:items-start min-[834px]:justify-between">
          <div className="min-w-0">
            {title ? (
              <Heading id={headingId} className="font-heading text-lg font-bold text-ink">
                {title}
              </Heading>
            ) : null}
            {description ? <p className="mt-0.5 text-sm text-ink-2">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export type StaffStateKind = "loading" | "empty" | "unavailable" | "denied" | "offline" | "stale";

const STATE_ICON: Record<StaffStateKind, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  loading: Loader2,
  empty: Inbox,
  unavailable: CircleSlash,
  denied: Lock,
  offline: WifiOff,
  stale: Clock,
};

/** Truthful state block. `unavailable` always names a reason; `empty` only for a confirmed-empty read. */
export function StaffStateBlock({
  kind,
  title,
  body,
  retryLabel,
  onRetry,
  action,
  compact,
  className,
  testId,
}: {
  kind: StaffStateKind;
  title: React.ReactNode;
  body?: React.ReactNode;
  retryLabel?: string;
  onRetry?: () => void;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
  /** Stable id for the state (design/e2e-state-contracts doc 09), never copy. */
  testId?: string;
}) {
  const Icon = STATE_ICON[kind];
  const alert = kind === "unavailable" || kind === "offline";
  return (
    <div
      role={kind === "loading" ? "status" : alert ? "alert" : "status"}
      aria-busy={kind === "loading" || undefined}
      data-state={kind}
      data-testid={testId}
      className={cn(
        "flex flex-col items-center gap-2 rounded-lg border text-center",
        kind === "unavailable" || kind === "offline"
          ? "border-journey-status-failure-border bg-card"
          : kind === "stale"
            ? "border-journey-status-waiting-border bg-journey-status-waiting-bg"
            : "border-default bg-card",
        compact ? "px-4 py-5" : "px-4 py-9",
        className,
      )}
    >
      <Icon
        className={cn(
          "size-6",
          kind === "loading" ? "animate-spin text-muted motion-reduce:animate-none" : kind === "unavailable" || kind === "offline" ? "text-journey-status-failure-fg" : "text-muted-strong",
        )}
        aria-hidden
      />
      <p className="font-heading text-base font-bold text-ink">{title}</p>
      {body ? <div className="max-w-md text-sm text-ink-2">{body}</div> : null}
      {onRetry && retryLabel ? (
        <button type="button" onClick={onRetry} className={cn(STAFF_SECONDARY_BUTTON, "mt-1 min-h-[40px]")}>
          <RotateCw className="size-4" aria-hidden />
          {retryLabel}
        </button>
      ) : null}
      {action}
    </div>
  );
}

/** Inline notice row (partial failure, stale data, compliance hint). */
export function StaffNotice({
  tone = "info",
  icon,
  children,
  action,
  role,
  className,
}: {
  tone?: StaffTone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  role?: "status" | "alert";
  className?: string;
}) {
  return (
    <div
      role={role}
      className={cn("flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-3 text-sm font-semibold", TONE[tone], className)}
    >
      <span className="flex min-w-0 items-start gap-2">
        {icon ? <span className="mt-0.5 shrink-0">{icon}</span> : null}
        <span className="min-w-0">{children}</span>
      </span>
      {action}
    </div>
  );
}

/** Key/value list for record metadata. */
export function StaffFacts({ items, className }: { items: readonly { term: React.ReactNode; value: React.ReactNode }[]; className?: string }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3 min-[480px]:grid-cols-2 min-[1100px]:grid-cols-4", className)}>
      {items.map((item, index) => (
        <div key={index} className="min-w-0">
          <dt className="text-xs font-bold text-muted-strong">{item.term}</dt>
          <dd className="mt-0.5 break-words text-sm font-semibold text-ink">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Two-column page body: main + 340px rail at ≥1280px, single column below. */
export function StaffSplit({ main, rail, className }: { main: React.ReactNode; rail?: React.ReactNode; className?: string }) {
  if (!rail) return <div className={cn("flex min-w-0 flex-col gap-5", className)}>{main}</div>;
  return (
    <div className={cn("grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]", className)}>
      <div className="flex min-w-0 flex-col gap-5">{main}</div>
      <aside className="flex min-w-0 flex-col gap-5">{rail}</aside>
    </div>
  );
}
