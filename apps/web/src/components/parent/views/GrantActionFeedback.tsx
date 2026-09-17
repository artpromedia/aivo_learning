"use client";

/**
 * D05 `GrantActionFeedback` (R19, 2026-09-17 recheck).
 *
 * The grant status mutations previously rendered the API's raw `body.error`
 * text as the primary failure copy — unreviewed backend English (or a
 * technical sentinel) shown to a parent deciding who may see their child's
 * therapy notes. This component is the shared, reviewed error presentation:
 *
 *   - primary copy is LOCALIZED and reviewed, keyed by the action and a
 *     status-class detail (never raw service text);
 *   - it keeps the person context ("We couldn't update J. Torres's access")
 *     and states plainly that nothing changed;
 *   - retry is safe and in place;
 *   - a short opaque support reference sits behind a muted disclosure —
 *     the raw backend body never reaches the DOM.
 */
import * as React from "react";
import { useTranslations } from "next-intl";

export type GrantAction = "suspend" | "restore" | "revoke";

export interface GrantFailure {
  action: GrantAction;
  /** HTTP status when the server answered; undefined for a network failure. */
  status?: number;
  /** Stable error code when the service provided one. */
  code?: string;
}

/** Reviewed detail bucket for a failure — never raw service text. */
export function grantFailureDetailKey(failure: {
  status?: number;
  code?: string;
}): "notAuthorized" | "notFound" | "conflict" | "unavailable" | "network" | "generic" {
  if (failure.status === 401 || failure.status === 403) return "notAuthorized";
  if (failure.status === 404 || failure.status === 410) return "notFound";
  if (failure.status === 409) return "conflict";
  if (failure.status !== undefined && failure.status >= 500) return "unavailable";
  if (failure.status === undefined) return "network";
  return "generic";
}

/** Short opaque support reference: code or status class — never body text. */
export function grantFailureSupportRef(failure: { status?: number; code?: string }): string {
  if (failure.code) return failure.code;
  if (failure.status !== undefined) return `http_${failure.status}`;
  return "network";
}

export function GrantActionFeedback({
  failure,
  personName,
  retrying,
  onRetry,
}: {
  failure: GrantFailure;
  personName: string;
  /** True while the retried action is in flight (disables the button). */
  retrying: boolean;
  onRetry: () => void;
}) {
  const t = useTranslations("parent.team.grantFeedback");
  const detail = grantFailureDetailKey(failure);
  const supportRef = grantFailureSupportRef(failure);
  return (
    <div
      role="alert"
      className="mt-2 rounded-[12px] border border-rose-200 bg-rose-50 px-3 py-2.5"
    >
      <p className="text-[12.5px] font-extrabold text-rose-800">
        {t(`failedTitle.${failure.action}`, { person: personName })}
      </p>
      <p className="mb-2 mt-0.5 text-[12px] text-stone-600">
        {t("nothingChanged", { person: personName })} {t(`detail.${detail}`)}
      </p>
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={retrying}
          className="min-h-[44px] rounded-[10px] border border-rose-200 bg-white px-3 py-1 text-[12px] font-extrabold text-rose-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-rose-400 focus-visible:ring-offset-2"
          onClick={onRetry}
        >
          {t("retry")}
        </button>
        <details className="text-[11.5px] font-bold text-muted">
          <summary className="cursor-pointer list-none underline decoration-dotted underline-offset-2">
            {t("supportDetails")}
          </summary>
          {/* An opaque reference only — raw service text never renders. */}
          <span className="mt-1 block font-mono">{t("supportRef", { ref: supportRef })}</span>
        </details>
      </div>
    </div>
  );
}
