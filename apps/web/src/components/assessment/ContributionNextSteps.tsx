"use client";

/**
 * What a submitted adult assessment counted toward, and where the learner's
 * discovery stands (FD-1). Renders ONLY from the canonical readiness
 * projection, which assessment-svc already narrows to the contributor's own
 * rows — so a teacher, therapist or caregiver sees no child data beyond what
 * their role already reads. A failed read says so plainly and offers a retry.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Clock, HandHelping, RefreshCw } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { contributionSummaryFor, type ContributorReadinessState } from "@/lib/readiness/model";

const STATE_ICON: Record<ContributorReadinessState, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  ready: CheckCircle2,
  waiting: Clock,
  needs_decision: HandHelping,
};

export function ContributionNextSteps({
  learnerId,
  learnerName,
  role,
}: {
  learnerId: string;
  learnerName: string;
  role: string;
}) {
  const t = useTranslations("assessmentEcosystem.nextSteps");
  const readiness = useResult(() => api.getBaselineReadiness(learnerId), [learnerId]);

  return (
    <section
      aria-labelledby="contribution-next-steps-title"
      data-testid="contribution-next-steps"
      className="mt-5 rounded-lg border border-default bg-surface p-4 text-left"
    >
      <h2 id="contribution-next-steps-title" className="font-heading text-base font-bold text-ink">
        {t("title")}
      </h2>
      {readiness.status === "loading" ? (
        <p className="mt-1.5 text-sm text-muted">{t("loading")}</p>
      ) : readiness.status === "error" || !readiness.data ? (
        <div role="status">
          <p className="mt-1.5 text-sm leading-relaxed text-muted-strong">{t("unavailable")}</p>
          <button
            type="button"
            onClick={readiness.reload}
            className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-sm border border-default bg-white px-4 text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            <RefreshCw className="size-4" aria-hidden /> {t("retry")}
          </button>
        </div>
      ) : (
        <Summary readiness={readiness.data} role={role} learnerName={learnerName} />
      )}
    </section>
  );
}

function Summary({
  readiness,
  role,
  learnerName,
}: {
  readiness: api.BaselineReadiness;
  role: string;
  learnerName: string;
}) {
  const t = useTranslations("assessmentEcosystem.nextSteps");
  const summary = contributionSummaryFor(readiness, role);
  const Icon = STATE_ICON[summary.state];
  return (
    <div role="status" data-readiness-state={summary.state} data-counted={summary.counted}>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-strong">
        {t(`counted.${summary.counted}`, { name: learnerName })}
      </p>
      <p className="mt-2 flex items-start gap-2 text-sm font-bold leading-relaxed text-ink">
        <Icon className="mt-0.5 size-4 shrink-0 text-action" aria-hidden />
        {t(`state.${summary.state}`, { name: learnerName })}
      </p>
    </div>
  );
}
