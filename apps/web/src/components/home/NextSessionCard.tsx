"use client";

import * as React from "react";
import Link from "next/link";
import type { Session } from "@/lib/contracts/types";
import { HomeSectionHeader, ForwardArrow } from "./HomeBits";

/**
 * NextSessionCard (doc 11) — the one next-session module shared by parent,
 * caregiver (row variant) and therapist compositions. Times render inside
 * `<time>` with the app locale; an absent session is a compact none-row,
 * never a hidden module.
 */
export function NextSessionCard({
  session,
  title,
  emptyLabel,
  href,
  openLabel,
  locale,
  variant = "card",
  supportNote,
}: {
  session: Session | undefined;
  title: string;
  emptyLabel: string;
  href?: string;
  openLabel?: string;
  /** App locale from useLocale() — never the browser default. */
  locale: string;
  variant?: "card" | "row";
  /** Optional pre-localized support line (caregiver "a calm snack helps"). */
  supportNote?: string;
}) {
  const body = session ? (
    <>
      <div className="text-sm font-extrabold text-ink">{session.title}</div>
      <div className="mt-0.5 text-[13px] text-muted">
        <time dateTime={session.startsAt}>{dateTimeLabel(session.startsAt, locale)}</time>
        {session.provider ? ` · ${session.provider}` : null}
      </div>
      {supportNote && <p className="mt-1 text-[12.5px] text-muted-faint">{supportNote}</p>}
      {href && openLabel && (
        <Link
          href={href}
          className="mt-2 inline-block text-[13px] font-extrabold text-primary hover:underline"
        >
          {openLabel} <ForwardArrow />
        </Link>
      )}
    </>
  ) : (
    <p className="text-[13px] text-muted">{emptyLabel}</p>
  );

  if (variant === "row") {
    return (
      <div className="rounded-[14px] border border-default bg-card px-4 py-3 shadow-card">
        <div className="mb-1 text-[12.5px] font-extrabold uppercase tracking-[0.06em] text-muted-faint">
          {title}
        </div>
        {body}
      </div>
    );
  }

  return (
    <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <HomeSectionHeader title={title} />
      {body}
    </section>
  );
}

/* Shared session-time helpers — locale is always threaded explicitly. */

export function nextUpcomingSession(sessions: Session[]): Session | undefined {
  const now = Date.now();
  return [...sessions]
    .filter((s) => Date.parse(s.endsAt ?? s.startsAt) >= now - 15 * 60000)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
}

export function isToday(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function timeLabel(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(
    new Date(iso),
  );
}

export function dateLabel(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(new Date(iso));
}

export function dateTimeLabel(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}
