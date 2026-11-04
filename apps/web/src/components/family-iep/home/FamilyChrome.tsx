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
