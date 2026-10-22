"use client";

/**
 * The learner's required supports, made visible IN the lesson (Prompt 2 §2).
 *
 * Only the server's plan is rendered — labels are the server's learner-safe
 * wording, never a diagnosis or a policy code. Required supports never fade
 * with scaffolding: this strip stays on every step for as long as the plan
 * carries them. A support that could not be set up is an access fact with a
 * retry, never a silent fall back to an inaccessible default.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { LessonSupportsWire } from "@aivo/lesson-shell";
import type { LessonSessionView, SupportsReconcileNotice } from "@/lib/lesson-shell/useLessonSession";

export interface RequiredSupportsStripProps {
  supports: LessonSupportsWire | null;
  stepId: string | null;
  onReport: LessonSessionView["reportSupport"];
  onRetry: () => void | Promise<void>;
  /** The last reconcile's refusal; the plan in force and saved work stay. */
  notice?: SupportsReconcileNotice | null;
}

const NOTICE_KEY: Record<SupportsReconcileNotice, string> = {
  authority_withdrawn: "reconcile.authorityWithdrawn",
  temporarily_unavailable: "reconcile.temporarilyUnavailable",
  failed: "reconcile.failed",
};

export function RequiredSupportsStrip({ supports, stepId, onReport, onRetry, notice }: RequiredSupportsStripProps) {
  const t = useTranslations("learner.lesson.requiredSupports");
  const [retrying, setRetrying] = React.useState(false);
  const shown = React.useMemo(
    () => (supports?.supports ?? []).filter((s) => s.level === "required" && s.taskValidity !== "not_applicable"),
    [supports],
  );

  React.useEffect(() => {
    if (!stepId) return;
    for (const s of shown) {
      if (s.state === "available") onReport(s.key, "presented");
    }
  }, [shown, stepId, onReport]);

  const noticeEl = notice ? (
    <p role="status" data-testid="supports-reconcile-notice" data-notice={notice} className="mx-auto mb-3 max-w-3xl rounded-xl border border-default bg-surface px-4 py-2 text-[13.5px] text-ink-2">
      {t(NOTICE_KEY[notice])}
    </p>
  ) : null;
  if (!supports || shown.length === 0) return noticeEl;
  const anyUnavailable = shown.some((s) => s.state === "unavailable");
  return (
    <section
      aria-label={t("label")}
      data-testid="required-supports"
      data-revision={supports.revision}
      className="mx-auto mb-3 w-full max-w-3xl rounded-2xl border border-default bg-card px-4 py-3"
    >
      <h2 className="text-[12.5px] font-extrabold text-ink-2">{t("title")}</h2>
      <ul className="mt-1.5 flex flex-wrap gap-2">
        {shown.map((s) => {
          const status = s.state === "unavailable" ? "unavailable" : s.route === "equivalent" || s.route === "adult_provided" ? "equivalent" : s.state === "available" ? "on" : "checking";
          return (
            <li
              key={s.key}
              data-testid="required-support"
              data-support={s.key}
              data-status={status}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-bold ${
                status === "unavailable" ? "border-orange-300 bg-orange-50 text-orange-900" : "border-default bg-surface text-ink"
              }`}
            >
              <span aria-hidden>{status === "unavailable" ? "!" : "✓"}</span>
              <span>{s.label}</span>
              <span className="font-semibold text-muted">
                · {status === "equivalent" && s.equivalent ? s.equivalent : t(`status.${status}`)}
              </span>
            </li>
          );
        })}
      </ul>
      {noticeEl}
      {anyUnavailable && notice !== "authority_withdrawn" && (
        <div role="status" className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
          <span>{t("unavailableHelp")}</span>
          <button
            type="button"
            data-testid="required-supports-retry"
            disabled={retrying}
            onClick={async () => {
              setRetrying(true);
              try {
                await onRetry();
              } finally {
                setRetrying(false);
              }
            }}
            className="min-h-11 rounded-xl px-3 font-extrabold text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {retrying ? t("retrying") : t("retry")}
          </button>
        </div>
      )}
    </section>
  );
}

/** Calm learner message for an answer the server recorded as an access barrier. */
export function AccessBarrierNotice({ supportKeys, supports }: { supportKeys: string[]; supports: LessonSupportsWire | null }) {
  const t = useTranslations("learner.lesson.requiredSupports");
  const labels = supportKeys
    .map((k) => supports?.supports.find((s) => s.key === k)?.label)
    .filter((l): l is string => Boolean(l));
  return (
    <p role="status" data-testid="access-barrier-notice" className="mx-auto mb-3 max-w-3xl rounded-xl border border-orange-200 bg-orange-50 px-4 py-2 text-[13.5px] text-orange-900">
      {labels.length > 0 ? t("barrierNamed", { supports: labels.join(", ") }) : t("barrier")}
    </p>
  );
}
