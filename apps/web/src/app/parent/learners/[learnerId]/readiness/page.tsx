"use client";

/**
 * Baseline Readiness Center (board 1d) — the parent's single "what's next"
 * for the learner's baseline. Everything renders from the CANONICAL readiness
 * projection (assessment-svc baseline-readiness-2.0 via the BFF): the
 * 5-state banner, one gate row per requirement with remind/replace/waive/
 * reinstate, the optional-input section, and the persisted snapshot history.
 * The page never computes its own readiness — it only projects the server's.
 */
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { BaselineReadiness } from "@/lib/api";
import { baselineTargetUrl, resolveBaselineTarget } from "@/lib/onboarding/baseline-routing";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { ReadinessBanner } from "@/components/parent/readiness/ReadinessBanner";
import { ReadinessGateList } from "@/components/parent/readiness/ReadinessGateList";
import { ReadinessHistory } from "@/components/parent/readiness/ReadinessHistory";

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
    return <Loading label={tc("states.loading")} />;
  }
  if (readinessResult.status === "error" || !readiness) {
    return <ErrorState title={t("error")} onRetry={readinessResult.reload} retryLabel={tc("actions.tryAgain")} />;
  }

  return (
    <div>
      <p className="mb-4 text-[14px] text-muted">{t("subtitle", { learner: name })}</p>

      <ReadinessBanner readiness={readiness} learnerName={name} onStartBaseline={() => void startBaseline()} />

      <p className="mt-2 text-[11.5px] font-semibold text-muted-faint">
        {t("asOf", { time: format.dateTime(new Date(readiness.evaluatedAt), { dateStyle: "medium", timeStyle: "short" }) })}
      </p>

      <div className="mt-6">
        <ReadinessGateList
          learnerId={learnerId}
          learnerName={name}
          readiness={readiness}
          onReadinessChanged={onReadinessChanged}
        />
      </div>

      <ReadinessHistory learnerId={learnerId} />
    </div>
  );
}
