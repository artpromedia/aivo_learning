"use client";

/**
 * What a submitted adult assessment counted toward, and where the learner's
 * discovery stands (FD-1). Renders ONLY from two canonical reads, both already
 * narrowed by assessment-svc to the contributor's own rows: the readiness
 * projection and the adult's next action. A teacher, therapist or caregiver
 * sees no child data beyond what their role already reads.
 *
 * The next action is needed because a requirement addressed to a whole role
 * ("any teacher") belongs to no member until a submission is confirmed, so
 * readiness alone has no row for it and a required submission that was still
 * syncing read as "discovery doesn't wait for it". A failed read says so
 * plainly and offers a retry; the panel never guesses.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Clock, HandHelping, RefreshCw } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { getAdultNextAction } from "@/lib/api/onboarding-projection";
import { contributionSummaryFor, type ContributorReadinessState, type OwnObligationForSummary } from "@/lib/readiness/model";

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
  const nextAction = useResult(() => getAdultNextAction(learnerId), [learnerId]);
  const reload = () => {
    readiness.reload();
    nextAction.reload();
  };
  /** The adult's own obligations, or null when that read did not succeed. */
  const obligations: OwnObligationForSummary[] | null =
    nextAction.status === "success" && nextAction.data ? nextAction.data.obligations : null;
  const summary =
    readiness.status === "success" && readiness.data ? contributionSummaryFor(readiness.data, role, obligations) : null;
  // Without the next action, "no row of your own" cannot be told apart from
  // "a role-wide requirement that is yours": say the status is unavailable.
  const undecided = summary !== null && obligations === null && summary.counted === "context_only";

  return (
    <section
      aria-labelledby="contribution-next-steps-title"
      data-testid="contribution-next-steps"
      className="mt-5 rounded-lg border border-default bg-surface p-4 text-left"
    >
      <h2 id="contribution-next-steps-title" className="font-heading text-base font-bold text-ink">
        {t("title")}
      </h2>
      {readiness.status === "loading" || nextAction.status === "loading" ? (
        <p className="mt-1.5 text-sm text-muted">{t("loading")}</p>
      ) : !summary || undecided ? (
        <div role="status" data-testid="contribution-next-steps-unavailable">
          <p className="mt-1.5 text-sm leading-relaxed text-muted-strong">{t("unavailable")}</p>
          <button
            type="button"
            onClick={reload}
            className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-sm border border-default bg-white px-4 text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            <RefreshCw className="size-4" aria-hidden /> {t("retry")}
          </button>
        </div>
      ) : (
        <Summary summary={summary} learnerName={learnerName} />
      )}
    </section>
  );
}

function Summary({
  summary,
  learnerName,
}: {
  summary: ReturnType<typeof contributionSummaryFor>;
  learnerName: string;
}) {
  const t = useTranslations("assessmentEcosystem.nextSteps");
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
