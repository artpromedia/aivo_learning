import * as React from "react";
import Link from "next/link";
import { ChevronRight, CircleSlash, Inbox, Lock, RotateCw, WifiOff } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Teacher workspace page kit (warm adult system). Flat 1px-bordered
 * surfaces, 6px controls, 8px cards/rows, 12px panels, forest focus outline.
 * Focus uses an outline, never a ring: the warm `.action-primary` rule drops
 * box-shadow, which would hide a Tailwind ring. Copy is always passed in by
 * the page so every string stays in that page's own namespace.
 */
export const TEACHER_FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

export const TEACHER_PRIMARY_BUTTON = `action-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-sm bg-action px-4 text-sm font-bold text-action-fg transition-colors hover:bg-action-hover disabled:cursor-not-allowed disabled:opacity-50 ${TEACHER_FOCUS}`;

export const TEACHER_SECONDARY_BUTTON = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-sm border border-default bg-card px-4 text-sm font-bold text-ink transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50 ${TEACHER_FOCUS}`;

export const TEACHER_COMPACT_BUTTON = `inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-sm border border-default bg-card px-3 text-sm font-bold text-ink transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50 ${TEACHER_FOCUS}`;

export const TEACHER_ICON_BUTTON = `inline-grid size-9 place-items-center rounded-sm border border-default bg-card text-ink transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50 ${TEACHER_FOCUS}`;

export const TEACHER_TEXT_LINK = `rounded-sm font-semibold text-ink underline underline-offset-2 hover:no-underline ${TEACHER_FOCUS}`;

export const TEACHER_INPUT = `min-h-[44px] w-full rounded-sm border border-default bg-card px-3 text-sm text-ink placeholder:text-ink-2 ${TEACHER_FOCUS}`;

export const TEACHER_LABEL = "text-sm font-bold text-ink";
export const TEACHER_FIELD = "min-w-0 rounded-sm border border-default bg-card [&:focus-within]:border-action [&:focus-within]:ring-0 [&:focus-within]:outline [&:focus-within]:outline-2 [&:focus-within]:outline-offset-2 [&:focus-within]:outline-action [&_input]:min-w-0 [&_input]:w-full [&_input]:text-sm [&_input]:placeholder:text-ink-2";

export const TEACHER_HINT = "text-xs text-ink-2";

export const TEACHER_MODAL = "max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-lg border border-default shadow-none [&>p]:text-ink-2 [&>button]:rounded-sm [&>button]:text-ink-2 [&>button:focus-visible]:outline [&>button:focus-visible]:outline-2 [&>button:focus-visible]:outline-offset-2 [&>button:focus-visible]:outline-action";
export const TEACHER_CARD = "rounded-md border border-default bg-card";

export const TEACHER_ROW = "rounded-md border border-default bg-card px-4 py-3";

export const TEACHER_TABLE_WRAP = "min-w-0 max-w-full overflow-x-auto rounded-md border border-default bg-card";

export const TEACHER_TH = "border-b border-default px-4 py-2.5 text-start text-xs font-bold text-ink-2";

export const TEACHER_TD = "border-b border-default px-4 py-3 text-sm text-ink";

export function teacherMasteryTone(pct: number): string {
  if (pct >= 80) return "text-journey-status-complete-fg";
  if (pct >= 65) return "text-ink";
  if (pct >= 40) return "text-journey-status-waiting-fg";
  return "text-journey-status-failure-fg";
}

export type TeacherTone = "neutral" | "positive" | "attention" | "critical" | "info";

const TONES: Record<TeacherTone, string> = {
  neutral: "border-default bg-surface text-ink-2",
  positive: "border-journey-status-complete-border bg-journey-status-complete-bg text-journey-status-complete-fg",
  attention: "border-journey-status-waiting-border bg-journey-status-waiting-bg text-journey-status-waiting-fg",
  critical: "border-journey-status-failure-border bg-journey-status-failure-bg text-journey-status-failure-fg",
  info: "border-default bg-surface text-ink-2",
};

export function TeacherChip({
  tone = "neutral",
  icon,
  children,
  className,
}: {
  tone?: TeacherTone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex min-h-[24px] items-center gap-1 whitespace-nowrap rounded-sm border px-2 text-xs font-bold",
        TONES[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

/** Page frame: consistent width and vertical rhythm for every teacher page. */
export function TeacherPage({
  children,
  width = "wide",
  className,
}: {
  children: React.ReactNode;
  width?: "wide" | "narrow" | "full";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full min-w-0 space-y-5",
        width === "wide" && "max-w-[1200px]",
        width === "narrow" && "max-w-3xl",
        className,
      )}
    >
      {children}
    </div>
  );
}

export interface TeacherCrumb {
  label: string;
  /** Omit for the current page. */
  href?: string;
}

/** Title, short purpose line and the page's single primary action. */
export function TeacherPageHeader({
  title,
  description,
  actions,
  crumbs,
  crumbsLabel,
  meta,
  className,
  titleRef,
  titleTabIndex,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  crumbs?: readonly TeacherCrumb[];
  /** Accessible name for the breadcrumb nav (required when crumbs are shown). */
  crumbsLabel?: string;
  /** Small status line under the description (freshness, counts the page confirmed). */
  meta?: React.ReactNode;
  className?: string;
  titleRef?: React.Ref<HTMLHeadingElement>;
  titleTabIndex?: number;
}) {
  return (
    <header data-teacher-page-header="" className={cn("min-w-0", className)}>
      {crumbs?.length ? (
        <nav aria-label={crumbsLabel} className="mb-3">
          <ol className="flex flex-wrap items-center gap-1 text-xs text-ink-2">
            {crumbs.map((crumb, index) => {
              const current = index === crumbs.length - 1;
              return (
                <li key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1">
                  {index > 0 ? <ChevronRight className="size-3.5 shrink-0 rtl:rotate-180" aria-hidden /> : null}
                  {crumb.href && !current ? (
                    <Link href={crumb.href} className={cn("rounded-sm underline-offset-2 hover:text-ink hover:underline", TEACHER_FOCUS)}>
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current={current ? "page" : undefined} className="truncate">
                      {crumb.label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}
      <div className="flex flex-col gap-3 min-[834px]:flex-row min-[834px]:items-start min-[834px]:justify-between">
        <div className="min-w-0">
          <h1 ref={titleRef} tabIndex={titleTabIndex} className="break-words font-heading text-2xl font-bold text-ink min-[834px]:text-3xl">{title}</h1>
          {description ? <p className="mt-1.5 max-w-prose text-base text-ink-2">{description}</p> : null}
          {meta ? <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-2">{meta}</div> : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2 min-[834px]:shrink-0 min-[834px]:justify-end">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}

/** Section card: 12px panel with an optional heading row. */
export function TeacherSection({
  title,
  description,
  actions,
  children,
  headingLevel = 2,
  padded = true,
  className,
  id,
  "aria-label": ariaLabel,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  headingLevel?: 2 | 3;
  padded?: boolean;
  className?: string;
  id?: string;
  "aria-label"?: string;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const generatedId = React.useId();
  const headingId = `${id ?? generatedId}-title`;
  return (
    <section
      id={id}
      aria-labelledby={title ? headingId : undefined}
      aria-label={title ? undefined : ariaLabel}
      className={cn("min-w-0 rounded-lg border border-default bg-card", padded && "p-4 min-[834px]:p-5", className)}
    >
      {title || actions ? (
        <div className={cn("mb-4 flex flex-wrap items-start justify-between gap-3", !padded && "px-4 pt-4 min-[834px]:px-5 min-[834px]:pt-5")}>
          <div className="min-w-0">
            {title ? (
              <Heading id={headingId} className="font-heading text-lg font-bold text-ink">
                {title}
              </Heading>
            ) : null}
            {description ? <p className="mt-1 text-sm text-ink-2">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export type TeacherStateKind = "empty" | "unavailable" | "denied" | "offline";

const STATE_ICON: Record<TeacherStateKind, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  empty: Inbox,
  unavailable: CircleSlash,
  denied: Lock,
  offline: WifiOff,
};

/**
 * Truthful section state: confirmed-empty, unavailable (failed read, reason +
 * retry), permission-denied and offline are visually distinct and never a 0.
 */
export function TeacherStatePanel({
  kind,
  title,
  body,
  onRetry,
  retryLabel,
  action,
  className,
}: {
  kind: TeacherStateKind;
  title: string;
  body?: React.ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  const Icon = STATE_ICON[kind];
  const alert = kind === "unavailable" || kind === "offline";
  return (
    <div
      role={alert ? "alert" : "status"}
      data-teacher-state={kind}
      className={cn(
        "flex flex-col items-center gap-2 rounded-md border px-4 py-9 text-center",
        kind === "empty" ? "border-dashed border-default bg-card" : "border-default bg-surface",
        className,
      )}
    >
      <Icon className="size-6 text-ink-2" aria-hidden />
      <p className="font-heading text-base font-bold text-ink">{title}</p>
      {body ? <p className="max-w-md text-sm text-ink-2">{body}</p> : null}
      {onRetry && retryLabel ? (
        <button type="button" onClick={onRetry} className={cn(TEACHER_COMPACT_BUTTON, "mt-1")}>
          <RotateCw className="size-3.5" aria-hidden />
          {retryLabel}
        </button>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

/**
 * Flattens a shared state component (Loading / EmptyState / ErrorState /
 * PermissionDenied) to the warm system without changing its behaviour:
 * drops its static shadow, mascot size and pill radius from the outside.
 */
export function TeacherStateFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "min-w-0 [&>*]:rounded-md [&>*]:shadow-none [&_.shadow-card]:shadow-none [&_.rounded-card]:rounded-md [&_button]:rounded-sm [&_button:focus-visible]:ring-0 [&_button:focus-visible]:outline [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-action [&_a:focus-visible]:ring-0 [&_a:focus-visible]:outline [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2 [&_a:focus-visible]:outline-action",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Loading skeleton rows with an accessible busy label. */
export function TeacherSkeleton({ label, rows = 4, className }: { label: string; rows?: number; className?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={cn("space-y-2", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-md border border-default bg-surface motion-reduce:animate-none" aria-hidden />
      ))}
    </div>
  );
}

/** Small stat tile — render only with a confirmed value. */
export function TeacherStat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-md border border-default bg-card px-4 py-3">
      <p className="text-xs font-bold text-ink-2">{label}</p>
      <p className="mt-1 font-heading text-2xl font-bold text-ink">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-ink-2">{hint}</p> : null}
    </div>
  );
}
