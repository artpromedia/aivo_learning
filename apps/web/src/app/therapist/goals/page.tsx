"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { displayName } from "@aivo/identity-display";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { TherapistContextSwitcher } from "@/components/therapist/TherapistContextSwitcher";
import {
  useRequestedTherapistLearner,
  useTherapistExactRouteOverride,
} from "@/components/therapist/TherapistScope";
import { useEducatorChoice } from "@/components/teacher/EducatorChoice";
import { GoalsWorkspace } from "./GoalsWorkspace";
import { CarePage, CarePageHeader } from "@/components/care-workspace/CarePage";

const AREA_COLOR: Record<string, { text: string; bg: string; bar: string }> = {
  Articulation: { text: "text-action", bg: "bg-surface", bar: "var(--action-bg)" },
  Language: { text: "text-action", bg: "bg-surface", bar: "var(--action-bg)" },
  Fluency: { text: "text-action", bg: "bg-surface", bar: "var(--action-bg)" },
};
const areaColor = (a: string | null | undefined) =>
  (a ? AREA_COLOR[a] : undefined) ?? { text: "text-action", bg: "bg-surface", bar: "var(--action-bg)" };

export default function TherapistGoalsPage() {
  const educator = useEducatorChoice();
  const t = useTranslations("therapist.goals");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const profiles = useTranslations("therapist.caseload");
  const { toast } = useToast();
  const [contributing, setContributing] = React.useState(false);

  // The URL requests a selection. Only the resolved scope can authorize a client.
  const search = useSearchParams();
  const exactRoute = useTherapistExactRouteOverride();
  const requestedLearnerId = exactRoute.unpinned ? null : search.get("learner");
  const requestedGoalId = exactRoute.unpinned ? null : search.get("goal");
  const { scope, selectionLoading, unavailable } =
    useRequestedTherapistLearner(requestedLearnerId);
  const clientId = scope.status === "ready" && !selectionLoading && !unavailable &&
    (!requestedLearnerId || scope.activeLearnerId === requestedLearnerId)
    ? scope.activeLearnerId : null;

  // Names are presentation only. Retrying this read must leave the goals and
  // contribution controls in place, including on a direct link to one goal.
  const caseload = useResult(() => api.listCaseload(), []);
  const profile = clientId ? caseload.data?.find((row) => row.id === clientId) : undefined;
  const clientName = clientId ? displayName(profile?.name) ?? tc("nameUnavailable") : null;
  const goals = useResult(() => api.listTherapyGoals(clientId!), [clientId], { enabled: !!clientId });
  const exactGoals = requestedGoalId ? (goals.data ?? []).filter((goal) => goal.id === requestedGoalId) : goals.data ?? [];
  const hasExactQuery = Boolean(requestedLearnerId || requestedGoalId);

  const scopeLoading = scope.status === "loading" || selectionLoading;
  const scopeError = scope.status === "error";
  const noClient = !scopeLoading && !scopeError && !clientId;

  if (educator) {
    return (
      <GoalsWorkspace
        onContextChange={exactRoute.clearExactRoute}
        emptyWorkspace={scope.status === "ready" && scope.learners.length === 0 && !unavailable}
        scopeLoading={scopeLoading}
        scopeError={scopeError ? { code: scope.errorCode, retry: scope.reload } : undefined}
        clientId={clientId}
        name={displayName(profile?.name)}
        requestedLearner={Boolean(requestedLearnerId)}
        exact={hasExactQuery}
        caseload={caseload}
        goals={goals}
        rows={exactGoals.filter((goal) => goal.learnerId === clientId)}
      />
    );
  }

  if (scope.status === "ready" && scope.learners.length === 0 && !unavailable) {
    return (
      <CarePage>
        <CarePageHeader title={t("titleGeneric")} description={t("subtitle")} />
        <TherapistContextSwitcher onContextChange={exactRoute.clearExactRoute} />
      </CarePage>
    );
  }

  return (
    <CarePage>
      <TherapistContextSwitcher onContextChange={exactRoute.clearExactRoute} />
      <CarePageHeader
        title={clientName ? t("title", { name: clientName }) : t("titleGeneric")}
        description={t("subtitle")}
        actions={clientId ? (
            <button
              type="button"
              disabled={contributing}
              onClick={async () => {
                setContributing(true);
                const r = await api.contributeToIep(clientId);
                setContributing(false);
                if (r.status === "success") toast(t("contributedToast"), { tone: "success" });
                else toast(errorText(r.error, tc("states.errorBody")), { tone: "error" });
              }}
              className="rounded-sm bg-action px-[18px] py-2.5 text-sm font-extrabold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:opacity-60"
            >{t("contribute")}</button>
        ) : null}
      />

      {scopeLoading && <Loading label={tc("states.loading")} />}
      {scopeError && (
        <ErrorState title={t("errorTitle")} code={scope.errorCode} onRetry={scope.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      )}
      {noClient && <EmptyState
        title={requestedLearnerId ? tc("states.notFoundTitle") : t("noClient")}
        body={requestedLearnerId ? tc("states.notFoundBody") : t("noClientBody")}
        variant="compact"
      />}

      {clientId && (
        <>
          {caseload.status === "error" && (
            <ErrorState title={profiles("errorTitle")} code={caseload.error?.code} onRetry={caseload.reload} />
          )}
          {goals.status === "loading" && <Loading label={tc("states.loading")} />}
          {goals.status === "error" && (
            <ErrorState title={t("errorTitle")} code={goals.error?.code} onRetry={goals.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
          )}
          {goals.status === "success" && exactGoals.length === 0 && <EmptyState title={hasExactQuery ? tc("states.notFoundTitle") : t("empty")} body={hasExactQuery ? tc("states.notFoundBody") : undefined} variant="compact" />}
          {goals.status === "success" && exactGoals.length > 0 && (
            <div className="flex flex-col gap-3">
              {exactGoals.map((g) => {
                const c = areaColor(g.area);
                return (
                  <div key={g.id} className="rounded-lg border border-default bg-card p-5 ">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className={cn("rounded-sm px-2.5 py-1 text-xs font-extrabold", c.bg, c.text)}>
                        {g.area ?? t("areaUnrecorded")}
                      </span>
                      {/* GL-F05: a trial TARGET is not recorded anywhere, so
                          "0 of 0 trials" was a fabricated denominator. Show the
                          real count of sessions that worked this goal. */}
                      <span className="text-xs font-bold text-muted-faint">
                        {g.sessionsTotal !== null
                          ? t("trialsOf", { done: g.sessionsDone, total: g.sessionsTotal })
                          : t("trialsDone", { done: g.sessionsDone })}
                      </span>
                    </div>
                    <div className="text-sm font-semibold leading-relaxed text-ink">{g.title}</div>
                    {/* GL-F05: progressPct === null means NOT MEASURED. The
                        pre-fix projection sent 0 for every unmeasured goal and
                        this drew a 0% bar — a clinical fact nobody recorded. */}
                    {g.progressPct !== null ? (
                      <div className="mt-3 flex items-center gap-2.5">
                        <div
                          className="h-[7px] flex-1 overflow-hidden rounded-full bg-surface"
                          role="progressbar"
                          aria-valuenow={g.progressPct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={t("progressLabel", { title: g.title })}
                        >
                          <div className="h-full rounded-full" style={{ width: `${g.progressPct}%`, background: c.bar }} />
                        </div>
                        <span className={cn("text-xs font-extrabold", c.text)}>{g.progressPct}%</span>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs font-bold text-muted-faint">
                        {g.measurement?.kind === "insufficient_evidence" && g.measurement.recorded
                          ? t("progressRecordedNotQuantified", { recorded: g.measurement.recorded })
                          : t("progressNotMeasured")}
                      </p>
                    )}
                    {g.measurement?.kind === "stale" && (
                      <p className="mt-1.5 text-xs font-bold text-amber-700">
                        {t("progressStale", { days: g.measurement.staleAfterDays })}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </CarePage>
  );
}
