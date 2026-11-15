"use client";

/**
 * Canonical evidence state for a requirement row (doc 04 truth ladder):
 * member status line + the sync claim ('Submitted — syncing' vs
 * 'Confirmed — counted ✓'). Rendered from state enums ONLY — the same
 * component serves both hubs and the readiness center.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, CloudUpload, AlertTriangle } from "lucide-react";
import type { BaselineReadinessEntry } from "@/lib/api";
import { ASSESSMENT_STATUSES, syncDisplayFor } from "@/lib/readiness/model";
import { cn } from "@/lib/cn";

const KNOWN_STATUSES = new Set<string>(ASSESSMENT_STATUSES);

export function EvidenceStateBadge({
  entry,
  className,
}: {
  entry: BaselineReadinessEntry;
  className?: string;
}) {
  const t = useTranslations("parent.readiness");
  const sync = syncDisplayFor(entry);
  const statusLabel = KNOWN_STATUSES.has(entry.assessmentStatus)
    ? t(`memberStatus.${entry.assessmentStatus}`)
    : entry.assessmentStatus;
  // The row's evidence state by id (doc 09), whichever line renders below.
  const stateAttrs = {
    "data-testid": "readiness-evidence-state",
    "data-sync": sync,
    "data-assessment-status": entry.assessmentStatus,
  } as const;

  if (sync === "confirmed") {
    return (
      <span {...stateAttrs} className={cn("inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700", className)}>
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
        {t("evidence.confirmedCounted")}
      </span>
    );
  }
  if (sync === "syncing") {
    return (
      <span {...stateAttrs} className={cn("inline-flex flex-col items-start gap-0.5", className)}>
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-700">
          <CloudUpload className="size-3.5 shrink-0" aria-hidden />
          {t("evidence.submittedSyncing")}
        </span>
        <span className="text-xs font-semibold text-muted-faint">{t("evidence.submittedSyncingNote")}</span>
      </span>
    );
  }
  if (sync === "sync_failed") {
    return (
      <span {...stateAttrs} className={cn("inline-flex items-center gap-1.5 text-xs font-extrabold text-orange-700", className)}>
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
        {t("evidence.syncFailed")}
      </span>
    );
  }
  return (
    <span {...stateAttrs} className={cn("text-xs font-bold text-muted", className)}>{statusLabel}</span>
  );
}
