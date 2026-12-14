"use client";

import * as React from "react";
import Link from "next/link";
import {
  ChevronLeft,
  CloudOff,
  Inbox,
  LockKeyhole,
  SearchX,
  WifiOff,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/states/Skeleton";
import { readAccessIssue, ReadAccessMessage, SignInLink } from "@/components/states/ReadAccess";

export function CarePage({
  children,
  className,
  width = "wide",
}: {
  children: React.ReactNode;
  className?: string;
  width?: "wide" | "narrow";
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full space-y-6 [--focus-ring-color:var(--action-bg)]",
        width === "wide" ? "max-w-[1200px]" : "max-w-[760px]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function CarePageHeader({
  title,
  titleId,
  description,
  eyebrow,
  actions,
  back,
  aside,
}: {
  title: React.ReactNode;
  titleId?: string;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
  aside?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 min-[834px]:flex-row min-[834px]:items-start min-[834px]:justify-between">
      <div className="min-w-0">
        {back ? (
          <Link
            href={back.href}
            className="mb-3 inline-flex items-center gap-1.5 text-sm font-bold text-ink hover:text-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <ChevronLeft className="size-4 rtl:-scale-x-100" aria-hidden />
            {back.label}
          </Link>
        ) : null}
        {eyebrow ? (
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">
            {eyebrow}
          </p>
        ) : null}
        <h1 id={titleId} className="break-words font-heading text-2xl font-bold leading-tight tracking-[-0.015em] text-ink sm:text-3xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 text-base text-ink-2">{description}</p>
        ) : null}
      </div>
      {actions || aside ? (
        <div className="flex min-w-0 flex-col gap-3 min-[834px]:shrink-0 min-[834px]:items-end">
          {actions ? (
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          ) : null}
          {aside}
        </div>
      ) : null}
    </header>
  );
}

export function CareSection({
  title,
  description,
  icon,
  action,
  children,
  className,
  as = "section",
}: {
  title: string;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  as?: React.ElementType;
}) {
  const id = React.useId();
  const Section = as;
  return (
    <Section
      aria-labelledby={id}
      className={cn(
        "min-w-0 rounded-lg border border-default bg-card p-5 sm:p-6",
        className,
      )}
    >
      <div className="mb-4 flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id={id}
            className="flex items-center gap-2 font-heading text-lg font-bold text-ink"
          >
            {icon ? <span aria-hidden>{icon}</span> : null}
            {title}
          </h2>
          {description ? (
            <p className="mt-1 text-sm text-ink-2">{description}</p>
          ) : null}
        </div>
        {action}
      </div>
      {children}
    </Section>
  );
}

const stateIcons = {
  empty: Inbox,
  unavailable: CloudOff,
  denied: LockKeyhole,
  offline: WifiOff,
  notFound: SearchX,
} as const;

export function CareState({
  kind,
  code,
  title,
  body,
  onRetry,
  retryLabel,
  action,
}: {
  kind: "empty" | "unavailable" | "denied" | "offline" | "notFound";
  code?: string;
  title: string;
  body?: string;
  onRetry?: () => void;
  retryLabel?: string;
  action?: React.ReactNode;
}) {
  const access = readAccessIssue(code);
  const state = access ? "denied" : kind;
  const Icon = stateIcons[state];
  const retry = state === "denied" ? undefined : onRetry;
  return (
    <div
      role={state === "unavailable" ? "alert" : "status"}
      className="flex min-w-0 flex-col gap-3 rounded-md border border-default bg-surface p-4 sm:flex-row sm:items-start"
    >
      <Icon className="size-5 shrink-0 text-ink-2" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-ink">{access ? <ReadAccessMessage issue={access} /> : title}</p>
        {!access && body ? <p className="mt-1 break-words text-sm text-ink-2">{body}</p> : null}
        {retry || action || access === "signedOut" ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {access === "signedOut" && <SignInLink />}
            {retry ? (
              <button
                type="button"
                onClick={retry}
                className={careButtonClass("secondary", "sm")}
              >
                {retryLabel}
              </button>
            ) : null}
            {action}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function careButtonClass(
  variant: "primary" | "secondary" | "quiet",
  size: "sm" | "md" = "md",
) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-not-allowed disabled:opacity-50";
  const sizing = size === "sm" ? "min-h-9 px-3 text-sm" : "min-h-10 px-4 text-sm";
  const tone =
    variant === "primary"
      ? "bg-action text-action-fg hover:bg-action-hover"
      : variant === "secondary"
        ? "border border-default bg-card text-ink hover:bg-surface"
        : "text-ink hover:bg-surface";
  return `${base} ${sizing} ${tone}`;
}

export function careChipClass(
  tone: "success" | "warning" | "danger" | "neutral" | "info",
) {
  const colors = {
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    warning: "border-amber-200 bg-amber-50 text-amber-800",
    danger: "border-red-200 bg-red-50 text-red-800",
    neutral: "border-default bg-surface text-ink-2",
    info: "border-default bg-surface text-ink-2",
  } as const;
  return `inline-flex items-center rounded-sm border px-2 py-1 text-xs font-bold ${colors[tone]}`;
}

export function CareSkeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className="space-y-4 rounded-lg border border-default bg-card p-5"
    >
      <div aria-hidden className="space-y-3">
        <Skeleton className="h-7 w-1/3" />
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="space-y-2 rounded-md border border-subtle bg-surface p-4"
          >
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="w-4/5" />
          </div>
        ))}
      </div>
    </div>
  );
}
