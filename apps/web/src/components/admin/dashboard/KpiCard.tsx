"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight, OctagonAlert, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import { UnavailableValue } from "@/components/admin/PermissionStates";
import { ProvenanceFooter } from "./ProvenanceFooter";
import { isReadable, type AdminReadState } from "./read-state";

/**
 * Dashboard KPI card (SPEC §11):
 *  - value in tabular figures, or the source's STATE WORD — never a zero
 *    from a failed read (honesty rule 1) and never a 0% from no
 *    observations (rule 2: `empty` renders its empty label);
 *  - neutral by default; amber/red ONLY when a documented threshold is
 *    crossed, and always word+glyph, never colour alone (P3-1 closed);
 *  - provenance footer on every card (P1-4 closed);
 *  - interactive cards carry a link affordance (chevron + hover border);
 *    static cards never pretend to lift (P2-3 closed).
 */
export function KpiCard({
  label,
  value,
  caption,
  scopeChip,
  periodLabel,
  state,
  source,
  readAt,
  methodology,
  emptyLabel,
  stateLabel,
  href,
  status,
  statusLabel,
  onRetry,
}: {
  label: string;
  /** Formatted figure; pass null when the state makes a number dishonest. */
  value: string | null;
  /** Sub-line under the value (e.g. "+3 added in 30 days"). Real data only. */
  caption?: string | null;
  /** Scope chip, e.g. "Organization" / "School" / "Caseload". */
  scopeChip?: string;
  /** Period pill — ONLY on trend-backed KPIs (SPEC §8). */
  periodLabel?: string;
  state: AdminReadState;
  source: string;
  readAt: string;
  methodology?: string;
  /** Rendered when state is `empty` — e.g. "No observations yet". */
  emptyLabel?: string;
  /** Rendered for `not_configured` — e.g. "Not set up". */
  stateLabel?: string;
  href?: string;
  /** Documented-threshold severity only — never decorative. */
  status?: "warn" | "danger";
  /** The severity word that accompanies the glyph (never colour alone). */
  statusLabel?: string;
  onRetry?: () => void;
}) {
  const t = useTranslations("admin.dashboard");
  const readable = isReadable(state);
  const showNumber = readable && value !== null;

  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="text-[12.5px] font-extrabold text-muted">{label}</div>
        {href ? <ChevronRight className="size-4 shrink-0 text-muted-faint" aria-hidden /> : null}
      </div>
      <div className="mt-1 min-h-[34px]">
        {showNumber ? (
          <span
            className={cn(
              "font-heading text-[26px] font-bold tabular-nums leading-none",
              status === "danger" ? "text-red-700" : status === "warn" ? "text-amber-700" : "text-ink",
            )}
          >
            {value}
          </span>
        ) : state === "empty" ? (
          <span className="text-[14px] font-bold text-muted">{emptyLabel ?? t("noObservations")}</span>
        ) : state === "not_configured" ? (
          <span className="text-[14px] font-bold text-muted">{stateLabel ?? t("notConfigured")}</span>
        ) : (
          <UnavailableValue onRetry={onRetry} />
        )}
      </div>
      {status && statusLabel && showNumber ? (
        <span
          className={cn(
            "mt-1 inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-[12px] font-extrabold",
            status === "danger" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-800",
          )}
        >
          {status === "danger" ? (
            <OctagonAlert className="size-3 shrink-0" aria-hidden />
          ) : (
            <TriangleAlert className="size-3 shrink-0" aria-hidden />
          )}
          {statusLabel}
        </span>
      ) : null}
      {caption && showNumber ? (
        <div className="mt-0.5 text-[12px] font-bold text-muted">{caption}</div>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {scopeChip ? (
          <span className="rounded-pill border border-subtle bg-surface px-2 py-0.5 text-[12px] font-bold text-muted">
            {scopeChip}
          </span>
        ) : null}
        {periodLabel ? (
          <span className="rounded-pill border border-subtle bg-surface px-2 py-0.5 text-[12px] font-bold text-muted">
            {periodLabel}
          </span>
        ) : null}
      </div>
      <ProvenanceFooter
        source={source}
        state={state}
        readAt={readAt}
        methodology={methodology}
        className="mt-2"
      />
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        aria-label={`${label}: ${showNumber ? value : t("stateAria")}`}
        className="block rounded-[16px] border border-default bg-card p-[18px] transition-colors hover:border-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {body}
      </Link>
    );
  }
  return <div className="rounded-[16px] border border-default bg-card p-[18px]">{body}</div>;
}
