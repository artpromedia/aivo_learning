"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { CircleSlash, Lock } from "lucide-react";
import { cn } from "@/lib/cn";
import { ProvenanceFooter } from "./ProvenanceFooter";
import { isReadable, type AdminReadState } from "./read-state";

/**
 * Decision-panel shell (SPEC §3/§11). The panel owns the honesty states so a
 * composition can't accidentally render children over a failed read:
 *  - unreadable → the state word block ("unavailable, not zero") with retry;
 *  - `permission_limited` → the policy wording, no data;
 *  - `empty` → "No observations yet" — never a zeroed chart;
 *  - readable → children + provenance footer.
 */
export function Panel({
  title,
  context,
  state,
  source,
  readAt,
  methodology,
  emptyTitle,
  emptyBody,
  onRetry,
  actions,
  children,
  className,
}: {
  title: string;
  /** One muted context line under the title. */
  context?: string;
  state: AdminReadState;
  source: string;
  readAt: string;
  methodology?: string;
  emptyTitle?: string;
  emptyBody?: string;
  onRetry?: () => void;
  /** Header-right slot (e.g. a drill-down link). */
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const t = useTranslations("admin.dashboard");
  const tf = useTranslations("admin.freshness");
  const readable = isReadable(state);

  return (
    <section
      aria-label={title}
      className={cn("rounded-[18px] border border-default bg-card p-5 shadow-card", className)}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-heading text-base font-bold text-ink">{title}</h2>
          {context ? <p className="text-[13px] text-muted-faint">{context}</p> : null}
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>

      {!readable ? (
        state === "permission_limited" ? (
          <div className="flex items-center gap-2.5 rounded-[12px] border border-dashed border-subtle bg-surface px-4 py-6 text-[13px] font-bold text-muted">
            <Lock className="size-4 shrink-0" aria-hidden />
            {t("permissionLimitedPanel")}
          </div>
        ) : state === "not_configured" ? (
          <div className="rounded-[12px] border border-dashed border-subtle bg-surface px-4 py-6 text-[13px] font-bold text-muted">
            {t("notConfiguredPanel")}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5 rounded-[12px] border border-subtle bg-surface px-4 py-6">
            <CircleSlash className="size-4 shrink-0 text-muted" aria-hidden />
            <span className="text-[13px] font-bold text-muted">{tf("unavailableHint")}</span>
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="rounded-pill border border-default px-2.5 py-1 text-[12px] font-extrabold text-muted hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {tf("retry")}
              </button>
            ) : null}
          </div>
        )
      ) : state === "empty" ? (
        <div className="rounded-[12px] border border-dashed border-subtle bg-surface px-4 py-6 text-center">
          <p className="text-[13.5px] font-extrabold text-muted">{emptyTitle ?? t("noObservations")}</p>
          {emptyBody ? <p className="mt-0.5 text-[12.5px] text-muted-faint">{emptyBody}</p> : null}
        </div>
      ) : (
        children
      )}

      <ProvenanceFooter
        source={source}
        state={state}
        readAt={readAt}
        methodology={readable ? methodology : undefined}
        className="mt-3"
      />
    </section>
  );
}
