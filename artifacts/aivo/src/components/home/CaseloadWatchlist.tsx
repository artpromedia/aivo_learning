"use client";

import * as React from "react";
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { cn } from "@/lib/cn";
import { CompactEmptyState } from "./HomeBits";

/**
 * CaseloadWatchlist (doc 11) — the ONE attention-row list shared by teacher
 * and therapist homes. Row anatomy: initials avatar · name · reason
 * (tag + note, never a bare badge) · server-provided freshness · one action.
 * Role differences (labels, hrefs, how the reason text is produced) are
 * props — never a per-role fork of the row itself (invariant 8).
 */

export interface WatchlistItem {
  id: string;
  initials: string;
  /** Server-provided avatar color (passed through style, same as legacy). */
  avatarColor: string;
  name: string;
  reasonTag: string;
  reasonTone: "warn" | "info" | "ok";
  reasonNote: string;
  /** Rendered only when the server provided a freshness label. */
  freshnessLabel?: string;
  actionLabel: string;
  actionHref: string;
}

const TONE_TEXT: Record<WatchlistItem["reasonTone"], string> = {
  warn: "text-amber-700",
  info: "text-sky-600",
  ok: "text-emerald-600",
};

export function CaseloadWatchlist({
  items,
  emptyMessage,
  className,
}: {
  items: WatchlistItem[];
  /** "Everyone's on track" copy for the genuine-zero state. */
  emptyMessage: string;
  className?: string;
}) {
  if (items.length === 0) {
    return (
      <CompactEmptyState
        icon={<CircleCheck className="size-4" aria-hidden />}
        message={emptyMessage}
        className={className}
      />
    );
  }
  return (
    <ul className={cn("flex flex-col gap-2.5", className)}>
      {items.map((item) => (
        <WatchlistRow key={item.id} item={item} />
      ))}
    </ul>
  );
}

function WatchlistRow({ item }: { item: WatchlistItem }) {
  const meta = [item.reasonNote, item.freshnessLabel].filter(Boolean).join(" · ");
  return (
    <li className="flex items-center gap-3 rounded-ws-row border border-default bg-card px-4 py-3">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white"
        style={{ background: item.avatarColor }}
      >
        {item.initials}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-extrabold text-ink" title={item.name}>
            {item.name}
          </span>
          <span className={cn("text-xs font-extrabold", TONE_TEXT[item.reasonTone])}>
            {item.reasonTag}
          </span>
        </div>
        {meta && <p className="mt-0.5 truncate text-xs text-muted">{meta}</p>}
      </div>
      <Link
        href={item.actionHref}
        className="shrink-0 rounded-md border border-default bg-card px-3.5 py-2 text-sm font-extrabold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        aria-label={`${item.actionLabel}: ${item.name}`}
      >
        {item.actionLabel}
      </Link>
    </li>
  );
}
