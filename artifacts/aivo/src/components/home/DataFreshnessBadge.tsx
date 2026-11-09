"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { freshnessBadge, type FreshnessInput } from "./contract";

export function useNow(intervalMs = 30_000) {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/**
 * Doc-13 freshness vocabulary. The ONLY component allowed to render "Live",
 * and it will only do so when the caller proves a streaming transport
 * (`streaming: true`, gap G6). A pulsing dot accompanies Live and nothing
 * else — pulsing beside static data is the exact defect this replaces.
 */
export function DataFreshnessBadge({
  input,
  className,
}: {
  input: FreshnessInput;
  className?: string;
}) {
  const t = useTranslations("home.freshness");
  const locale = useLocale();
  const now = useNow();
  const badge = freshnessBadge({ ...input, now, locale });

  const label =
    badge.kind === "updated"
      ? t("updated", { time: badge.time ?? "" })
      : badge.kind === "offline"
        ? t("offline", { day: badge.day ?? "" })
        : t(badge.kind);

  const tone =
    badge.kind === "live"
      ? "text-emerald-600"
      : badge.kind === "unavailable" || badge.kind === "delayed"
        ? "text-amber-600"
        : "text-muted";

  return (
    <span
      className={cn("inline-flex items-center gap-1.5 text-xs font-bold", tone, className)}
      aria-live="polite"
    >
      {badge.pulse && (
        <span className="size-2 animate-pulse-soft rounded-full bg-emerald-500" aria-hidden />
      )}
      {label}
    </span>
  );
}
