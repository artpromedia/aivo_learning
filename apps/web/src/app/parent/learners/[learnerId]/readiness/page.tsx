"use client";

/**
 * Baseline Readiness Center (board 1d) — the parent's single "what's next"
 * for the learner's baseline. Everything renders from the CANONICAL readiness
 * projection (assessment-svc baseline-readiness-2.0 via the BFF): the
 * 5-state banner, one gate row per requirement with remind/replace/waive/
 * reinstate, the optional-input section, and the persisted snapshot history.
 * The page never computes its own readiness — it only projects the server's.
 */
import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";
import * as api from "@/lib/api";
import { getBaselineRequirements } from "@/lib/api/school-proctoring";
import { useResult } from "@/lib/api/useResult";
import type { BaselineReadiness } from "@/lib/api";
import { baselineTargetUrl, resolveBaselineTarget } from "@/lib/onboarding/baseline-routing";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { ReadinessBanner } from "@/components/parent/readiness/ReadinessBanner";
import { ReadinessGateList } from "@/components/parent/readiness/ReadinessGateList";
import { ReadinessHistory } from "@/components/parent/readiness/ReadinessHistory";
import { GuardianConsentCard } from "@/components/parent/readiness/GuardianConsentCard";
import { hasGuardianConsentBlocker } from "@/lib/readiness/model";

export default function ReadinessCenterPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.readiness");
  const tc = useTranslations("common");
  const format = useFormatter();
  const router = useRouter();

  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const readinessResult = useResult(() => api.getBaselineReadiness(learnerId), [learnerId]);
  // Mutations hand back fresh canonical readiness; keep the freshest copy.
  const [override, setOverride] = React.useState<BaselineReadiness | null>(null);
  const readiness = override ?? readinessResult.data ?? null;
  const name = learner.data?.firstName ?? tc("aLearner");

  const onReadinessChanged = React.useCallback(
    async (next?: BaselineReadiness) => {
      if (next) {
        setOverride(next);
        return;
      }
      setOverride(null);
      readinessResult.reload();
    },
    [readinessResult],
  );

  const startBaseline = React.useCallback(async () => {
    const target = await resolveBaselineTarget();
    router.push(baselineTargetUrl(target, learnerId, name));
  }, [router, learnerId, name]);

  if (readinessResult.status === "loading" && !readiness) {
    return <ParentPageSurface><Loading label={tc("states.loading")} /></ParentPageSurface>;
  }
  if (readinessResult.status === "error" || !readiness) {
    return <ParentPageSurface><ErrorState title={t("error")} onRetry={readinessResult.reload} retryLabel={tc("actions.tryAgain")} /></ParentPageSurface>;
  }

  return (
    <ParentPageSurface><div>
      <header className="mb-6 border-b border-default pb-5">
        <h1 className="font-heading text-3xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t("subtitle", { learner: name })}</p>
      </header>

      <p className="mb-4"><a className="font-bold text-action underline" href={`/discovery-preparation/${encodeURIComponent(learnerId)}?source=family`}>Prepare discovery</a></p>
      <ReadinessBanner readiness={readiness} learnerName={name} onStartBaseline={() => void startBaseline()} />

      {hasGuardianConsentBlocker(readiness) ? <GuardianConsentCard learnerId={learnerId} learnerName={name} /> : null}

      <p className="mt-2 text-xs font-semibold text-muted">
        {t("asOf", { time: format.dateTime(new Date(readiness.evaluatedAt), { dateStyle: "medium", timeStyle: "short" }) })}
      </p>

      <ParentSchoolProctoringReadOnlyNote learnerId={learnerId} learnerName={name} />

      <div className="mt-6">
        <ReadinessGateList
          learnerId={learnerId}
          learnerName={name}
          readiness={readiness}
          onReadinessChanged={onReadinessChanged}
        />
      </div>

      <ReadinessHistory learnerId={learnerId} />
    </div></ParentPageSurface>
  );
}

/**
 * Parents never see a control for `schoolProctoring` (owned by district org
 * policy). When the district has permitted school proctoring for this learner,
 * surface a single read-only informational line confirming guardian permission
 * still governs every Discovery activity.
 */
function ParentSchoolProctoringReadOnlyNote({
  learnerId,
  learnerName,
}: {
  learnerId: string;
  learnerName: string;
}) {
  const t = useTranslations("parent.readiness.schoolProctoring");
  const reqs = useResult(() => getBaselineRequirements(learnerId), [learnerId]);
  if (reqs.status !== "success" || reqs.data?.requirementSet.schoolProctoring !== "permitted") {
    return null;
  }
  return (
    <p
      data-testid="parent-school-proctoring-readonly-note"
      className="mt-3 rounded-md border border-subtle bg-surface px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-ink-2"
    >
      {t("permittedReadOnlyNote", { name: learnerName })}
    </p>
  );
}
