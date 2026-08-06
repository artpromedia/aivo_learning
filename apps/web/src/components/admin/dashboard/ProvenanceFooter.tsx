"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Info } from "lucide-react";
import { cn } from "@/lib/cn";
import { FreshnessBadge } from "@/components/admin/PermissionStates";
import { freshnessOf, type AdminReadState } from "./read-state";

/**
 * The provenance line every dashboard figure carries (SPEC §3/§11, closes
 * P1-4): freshness word+glyph, source name, read time, and — only for
 * derived values — a "how this is calculated" disclosure. Metadata stays at
 * or above the 12px floor (P3-3).
 */
export function ProvenanceFooter({
  source,
  state,
  readAt,
  sourceAsOf,
  methodology,
  className,
}: {
  /** Human source name, e.g. "admin-svc · roster". */
  source: string;
  state: AdminReadState;
  /** ISO timestamp of the serving read; empty string when unknown. */
  readAt: string;
  /** Backend-reported data timestamp, when the source emits one. */
  sourceAsOf?: string | null;
  /** Present ONLY on derived figures — a raw count explains itself. */
  methodology?: string;
  className?: string;
}) {
  const t = useTranslations("admin.freshness");
  const format = useFormatter();
  const timeOf = (iso: string) =>
    format.dateTime(new Date(iso), { hour: "numeric", minute: "numeric" });
  const readLabel = readAt ? timeOf(readAt) : null;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted-faint",
        className,
      )}
    >
      <FreshnessBadge
        freshness={freshnessOf(state)}
        asOf={sourceAsOf ? timeOf(sourceAsOf) : readLabel ?? undefined}
      />
      <span className="truncate">
        {t("source", { service: source })}
        {readLabel ? <> · {t("updated", { when: readLabel })}</> : null}
      </span>
      {methodology ? (
        <span
          className="inline-flex cursor-help items-center gap-1 underline decoration-dotted underline-offset-2"
          title={methodology}
        >
          <Info className="size-3 shrink-0" aria-hidden />
          {t("methodology")}
        </span>
      ) : null}
    </div>
  );
}
