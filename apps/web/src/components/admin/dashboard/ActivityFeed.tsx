"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

/**
 * Audited-activity list (SPEC §8). The server ships machine action codes
 * (P2-2); the client localizes known codes and humanizes unknown ones the
 * same way the old server fallback did. Relative times come from
 * Intl.RelativeTimeFormat via next-intl (kills the hardcoded relTime()).
 */
export interface ActivityRow {
  id: string;
  action: string;
  subtitle: string | null;
  createdAt: string;
}

/** Action codes with dedicated localized titles (admin.dashboard.activityCodes). */
const KNOWN_CODES = new Set([
  "sis.sync.completed",
  "admin.invited",
  "report.generated",
  "compliance.check.passed",
  "school.created",
  "branding.updated",
]);

/** Fallback for unmapped machine codes — readable, but flagged for i18n. */
function humanize(code: string): string {
  return code
    .split(/[._]/)
    .join(" ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function ActivityFeed({ items }: { items: ActivityRow[] }) {
  const t = useTranslations("admin.dashboard");
  const format = useFormatter();

  return (
    <div className="flex flex-col gap-2.5">
      {items.map((row) => (
        <div key={row.id} className="flex items-start gap-3 border-b border-subtle py-2.5 last:border-0">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-ink">
              {KNOWN_CODES.has(row.action)
                ? t(`activityCodes.${row.action.replace(/\./g, "_")}`)
                : humanize(row.action)}
            </div>
            {row.subtitle ? <div className="text-[12px] text-muted-faint">{row.subtitle}</div> : null}
          </div>
          <span className="shrink-0 text-[12px] text-muted-faint">
            {format.relativeTime(new Date(row.createdAt))}
          </span>
        </div>
      ))}
    </div>
  );
}
