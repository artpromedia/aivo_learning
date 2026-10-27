"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import type { IEPGoal, Result } from "@/lib/contracts/types";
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

const AREA_COLOR: Record<string, { text: string; bg: string; bar: string }> = {
  Articulation: { text: "text-pink-700", bg: "bg-pink-50", bar: "#EC4899" },
  Language: { text: "text-primary-dark", bg: "bg-primary/10", bar: "#8B5CF6" },
  Fluency: { text: "text-teal-700", bg: "bg-teal-50", bar: "#0D9488" },
};
const areaColor = (a: string | null | undefined) =>
  (a ? AREA_COLOR[a] : undefined) ?? { text: "text-pink-700", bg: "bg-pink-50", bar: "#EC4899" };

export default function TherapistGoalsPage() {
  const t = useTranslations("therapist.goals");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [contributing, setContributing] = React.useState(false);

  // F-37a: resolve the REAL client from the signed-in therapist's scope/caseload
  // (mirrors therapist/notes + TherapistScope) instead of a hardcoded demo learner.
  const search = useSearchParams();
  const exactRoute = useTherapistExactRouteOverride();
  const requestedLearnerId = exactRoute.unpinned ? null : search.get("learner");
  const requestedGoalId = exactRoute.unpinned ? null : search.get("goal");
  const { scope, selectionLoading, unavailable } =
    useRequestedTherapistLearner(requestedLearnerId);
  const clientId = requestedLearnerId ?? scope.activeLearnerId;

  // Human-readable client name for the heading — the caseload composite carries names,
  // scope only carries ids. Falls back to the id when the name hasn't resolved yet.
  const caseload = useResult(() => api.listCaseload(), []);
  const activeClient = React.useMemo(
    () => (caseload.data ?? []).find((c) => c.id === clientId) ?? null,
    [caseload.data, clientId],
  );
  const requestedLearnerMissing = Boolean(
    requestedLearnerId &&
      (unavailable || (caseload.status === "success" && !activeClient)),
  );
  // A client whose name has not resolved is described in words; the id is
  // never shown as if it were a name.
  const clientName = activeClient?.name ?? (clientId ? tc("nameUnavailable") : null);

  // Only fetch goals once we know which client to fetch them for; re-runs on client switch.
  const goals = useResult<IEPGoal[]>(
    () => (clientId &&
      scope.status === "ready" &&
      !requestedLearnerMissing &&
      (!requestedLearnerId || (!selectionLoading && scope.status === "ready"))
      ? api.listTherapyGoals(clientId)
      : Promise.resolve({ status: "success", data: [] } as Result<IEPGoal[]>)),
    requestedLearnerId
      ? [clientId, requestedLearnerMissing, requestedLearnerId, selectionLoading, scope.status]
      : [clientId, requestedLearnerMissing, scope.status],
  );
  const exactGoals = requestedGoalId ? (goals.data ?? []).filter((goal) => goal.id === requestedGoalId) : goals.data ?? [];
  const hasExactQuery = Boolean(requestedLearnerId || requestedGoalId);

  const scopeLoading = scope.status === "loading" || selectionLoading;
  const scopeError = scope.status === "error";
  const noClient = !scopeLoading && !scopeError && !clientId;

  if (scope.status === "ready" && scope.learners.length === 0 && !unavailable) {
    return <TherapistContextSwitcher onContextChange={exactRoute.clearExactRoute} />;
  }

  return (
    <div>
        <TherapistContextSwitcher onContextChange={exactRoute.clearExactRoute} />
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-[30px] font-bold text-ink">
            {clientName ? t("title", { name: clientName }) : t("titleGeneric")}
          </h1>
          <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>
        </div>
        {clientId && !requestedLearnerMissing && !scopeLoading && !scopeError && (
          <div className="flex gap-2.5">
            {/* The IEP contribution is the page's only write; success is claimed
                only after the API confirms it (was: fire-and-forget + a decoy
                "Save" button that persisted nothing). */}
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
              className="rounded-[11px] bg-pink-700 px-[18px] py-2.5 text-[13.5px] font-extrabold text-white hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60"
            >{t("contribute")}</button>
          </div>
        )}
      </div>

      {scopeLoading && <Loading label={tc("states.loading")} />}
      {scopeError && (
        <ErrorState title={t("errorTitle")} onRetry={scope.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      )}
      {noClient && <EmptyState title={t("noClient")} body={t("noClientBody")} variant="compact" />}

      {clientId && !scopeLoading && !scopeError && (
        <>
          {goals.status === "loading" && <Loading label={tc("states.loading")} />}
          {goals.status === "error" && (
            <ErrorState title={t("errorTitle")} onRetry={goals.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
          )}
          {goals.status === "success" && exactGoals.length === 0 && <EmptyState title={hasExactQuery ? tc("states.notFoundTitle") : t("empty")} body={hasExactQuery ? tc("states.notFoundBody") : undefined} variant="compact" />}
          {goals.status === "success" && exactGoals.length > 0 && (
            <div className="flex flex-col gap-3">
              {exactGoals.map((g) => {
                const c = areaColor(g.area);
                return (
                  <div key={g.id} className="rounded-[14px] border border-default bg-card p-5 shadow-card">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className={cn("rounded-pill px-2.5 py-1 text-[11px] font-extrabold", c.bg, c.text)}>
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
                          className="h-[7px] flex-1 overflow-hidden rounded-full bg-[#F1ECE2]"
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
    </div>
  );
}
