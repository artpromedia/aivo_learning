"use client";

import * as React from "react";
import { AlertTriangle, Clock3, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export type BannerTone = "danger" | "warn";

/**
 * The inline explanation that sits between the transcript and the composer.
 *
 * Inline, not a toast: every state it carries (failed send, wrong destination,
 * ended access, stale transcript) leaves the parent with a decision to make,
 * and a notification that fades away takes the explanation with it. Glyph +
 * words + colour, so none of the four is told by colour alone.
 */
export function ThreadBanner({
  id,
  tone,
  title,
  body,
  detail,
  actionLabel,
  onAction,
  bannerRef,
}: {
  /** Set when a disabled control points at this banner for its reason. */
  id?: string;
  tone: BannerTone;
  title: string;
  body: string;
  /** Reviewed copy for the service's own reason, when the code resolved to one. */
  detail?: string | null;
  actionLabel?: string;
  onAction?: () => void;
  bannerRef?: React.Ref<HTMLDivElement>;
}) {
  const skin = TONES[tone];
  return (
    <div
      id={id}
      ref={bannerRef}
      tabIndex={-1}
      // A blocked composer is an alert (it takes an ability away); a stale
      // transcript is a status (what is shown is real, just older).
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex flex-wrap items-start gap-2.5 border-t px-[18px] py-3 text-xs leading-snug",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
        skin.box,
      )}
    >
      <span aria-hidden className="mt-px">
        <skin.icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-extrabold">{title}</div>
        <p className="mt-0.5">{body}</p>
        {detail ? <p className="mt-0.5 opacity-90">{detail}</p> : null}
      </div>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className={cn(
            // ≥44 px hit target (D01 a11y principles); the pill keeps its type size.
            "min-h-11 shrink-0 rounded-pill border px-3.5 py-2 text-xs font-extrabold",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            skin.action,
          )}
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

const TONES: Record<BannerTone, { icon: LucideIcon; box: string; action: string }> = {
  danger: {
    icon: AlertTriangle,
    box: "border-red-200 bg-red-50 text-red-800",
    action: "border-red-300 bg-card text-red-800 hover:bg-red-100",
  },
  warn: {
    icon: Clock3,
    box: "border-amber-200 bg-amber-50 text-amber-800",
    action: "border-amber-300 bg-card text-amber-900 hover:bg-amber-100",
  },
};
