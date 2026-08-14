"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

/**
 * "Refreshed HH:MM" → "stale — last refreshed HH:MM" past `staleAfterMs`,
 * always with an explicit refresh action (05-states.md "stale: shows the
 * timestamp and the refresh path — `◷ stale 26h`"). `fetchedAt` is the
 * client's OWN capture time of a successful read, not a server-authoritative
 * timestamp — screens using this never claim otherwise.
 */
export function Freshness({
  fetchedAt,
  onRefresh,
  staleAfterMs = 15 * 60 * 1000,
}: {
  fetchedAt: number | null;
  onRefresh: () => void;
  staleAfterMs?: number;
}) {
  const t = useTranslations("iep.canonical.freshness");
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  if (fetchedAt == null) return null;
  const stale = now - fetchedAt > staleAfterMs;
  const timestamp = new Date(fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="flex items-center gap-2 text-[11px] font-bold text-muted-faint">
      {stale ? (
        <span className="inline-flex items-center gap-1 text-amber-700">
          <span aria-hidden="true">◷</span> {t("stale", { time: timestamp })}
        </span>
      ) : (
        <span>{t("refreshed", { time: timestamp })}</span>
      )}
      <button
        type="button"
        onClick={onRefresh}
        className="font-extrabold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {t("refresh")}
      </button>
    </div>
  );
}
