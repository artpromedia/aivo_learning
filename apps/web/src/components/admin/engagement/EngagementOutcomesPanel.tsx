"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  getDistrictEngagementReport,
  getEngagementCohortOutcomes,
  type EngagementReport,
} from "@/lib/api/engagement-report";
import type { Result } from "@/lib/contracts/types";

const MISSING_ROUTE_CODES = new Set(["NOT_FOUND", "SVC_404", "SVC_405", "SVC_501"]);

function isAccessDenial(code: string | null | undefined): boolean {
  return code === "UNAUTHORIZED" || code === "FORBIDDEN" || code === "SVC_401" || code === "SVC_403";
}

function value(value: number | null, unknown: string, suffix = ""): string {
  return value == null ? unknown : `${value.toLocaleString()}${suffix}`;
}

export function EngagementOutcomesPanel() {
  const t = useTranslations("redteamD03Engagement");
  const [reportResult, setReportResult] = React.useState<Result<EngagementReport> | null>(null);
  const [reportLoading, setReportLoading] = React.useState(true);
  const [outcomesLoading, setOutcomesLoading] = React.useState(true);
  const [outcomes, setOutcomes] = React.useState<Awaited<ReturnType<typeof getEngagementCohortOutcomes>> | null>(null);

  React.useEffect(() => {
    const controller = new AbortController();
    let live = true;
    void getDistrictEngagementReport(controller.signal).then((result) => {
      if (!live) return;
      setReportResult(result);
      setReportLoading(false);
    }).catch(() => {
      if (live) {
        setReportResult({ status: "error", error: { code: "SERVICE_UNAVAILABLE", message: "Engagement report unavailable" } });
        setReportLoading(false);
      }
    });
    void getEngagementCohortOutcomes(controller.signal).then((result) => {
      if (!live) return;
      setOutcomes(result);
      setOutcomesLoading(false);
    }).catch(() => {
      if (live) {
        setOutcomes({ status: "error", error: { code: "SERVICE_UNAVAILABLE", message: "Engagement outcomes unavailable" } });
        setOutcomesLoading(false);
      }
    });
    return () => {
      live = false;
      controller.abort();
    };
  }, []);

  const metric = (label: string, count: number, note: string) => (
    <div className="rounded-xl border border-default bg-card p-4">
      <dt className="text-xs font-bold text-muted">{label}</dt>
      <dd className="mt-1 text-xl font-extrabold text-ink">{count.toLocaleString()}</dd>
      <p className="mt-1 text-xs text-muted">{note}</p>
    </div>
  );
  const data = reportResult?.status === "success" ? reportResult.data : null;
  const reportErrorCode = reportResult?.status === "error" ? reportResult.error?.code : null;
  const reportUnauthorized = isAccessDenial(reportErrorCode);
  const outcomesData = outcomes?.status === "success" ? outcomes.data : null;
  const outcomesErrorCode = outcomes?.status === "error" ? outcomes.error?.code : null;
  const outcomesUnauthorized = isAccessDenial(outcomesErrorCode);
  const outcomesMissing = outcomesErrorCode != null && MISSING_ROUTE_CODES.has(outcomesErrorCode);
  return (
    <section className="my-6 rounded-[18px] border border-default bg-card p-5" aria-labelledby="engagement-report-title">
      <h2 id="engagement-report-title" className="font-heading text-lg font-bold text-ink">{t("reportTitle")}</h2>
      {reportLoading && <p role="status" className="mt-3 text-sm text-muted">{t("reportLoading")}</p>}
      {!reportLoading && reportUnauthorized && <p role="status" className="mt-3 text-sm text-muted">{t("unauthorized")}</p>}
      {!reportLoading && reportErrorCode && !reportUnauthorized && <p role="status" className="mt-3 text-sm text-muted">{t("reportUnavailable")}</p>}
      {data && (
        <>
          <h3 className="mt-4 text-sm font-bold text-ink">{t("activity")}</h3>
          <dl className="mt-2 grid gap-3 sm:grid-cols-3">
            {metric(t("dau"), data.dau, t("activity"))}
            {metric(t("wau"), data.wau, t("activity"))}
            {metric(t("mau"), data.mau, t("activity"))}
          </dl>
          <h3 className="mt-5 text-sm font-bold text-ink">{t("rewardOnly")}</h3>
          <dl className="mt-2 grid gap-3 sm:grid-cols-3">
            {metric(t("xpDau"), data.xpDau, t("rewardOnly"))}
            {metric(t("xpWau"), data.xpWau, t("rewardOnly"))}
            {metric(t("xpMau"), data.xpMau, t("rewardOnly"))}
          </dl>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-surface p-4">
              <dt className="text-xs font-bold text-muted">{t("cohortReturn")}</dt>
              <dd className="mt-1 font-bold text-ink">{value(data.cohortReturn30dPct, t("unknown"), "%")}</dd>
              <p className="mt-1 text-xs text-muted">{t("enrolledLearners", { value: value(data.enrolledLearners, t("unknown")) })}</p>
            </div>
            <div className="rounded-xl bg-surface p-4">
              <dt className="text-xs font-bold text-muted">{t("learningMinutes")}</dt>
              <dd className="mt-1 font-bold text-ink">{data.learningMinutes.toLocaleString()}</dd>
              <p className="mt-1 text-xs text-muted">{data.learningMinutesBasis}</p>
            </div>
            <div className="rounded-xl bg-surface p-4 sm:col-span-2">
              <dt className="text-xs font-bold text-muted">{t("attendanceProxy")}</dt>
              <dd className="mt-1 font-bold text-ink">{data.attendanceProxyPct}%</dd>
            </div>
          </dl>
        </>
      )}
      <div className="mt-5 border-t border-default pt-4">
        <h3 className="text-sm font-bold text-ink">{t("outcomesTitle")}</h3>
        {outcomesLoading && <p role="status" className="mt-2 text-sm text-muted">{t("outcomesLoading")}</p>}
        {!outcomesLoading && outcomesUnauthorized && <p role="status" className="mt-2 text-sm text-muted">{t("unauthorized")}</p>}
        {!outcomesLoading && outcomesErrorCode && !outcomesUnauthorized && (
          <p role="status" className="mt-2 text-sm text-muted">
            {t(outcomesMissing ? "outcomesUnavailable" : "outcomesTemporarilyUnavailable")}
          </p>
        )}
        {outcomesData && (
          <>
            <p className="mt-2 text-xs text-muted" data-testid="engagement-outcomes-context">
              {t("outcomesContext", {
                windowDays: outcomesData.windowDays,
                asOf: new Date(outcomesData.asOf).toLocaleString(),
                cohortSize: value(outcomesData.cohortSize, t("unknown")),
              })}
            </p>
            {"status" in outcomesData.abandonment && (
              <p role="status" className="mt-2 text-sm text-muted">{t("abandonmentNotMeasured")}</p>
            )}
            {!("status" in outcomesData.abandonment) && (
              <>
                <p className="mt-2 text-sm text-muted">
                  {t("abandonmentValue", {
                    abandoned: outcomesData.abandonment.abandonedRuns,
                    started: outcomesData.abandonment.startedRuns,
                    pct: value(outcomesData.abandonment.abandonmentPct, t("unknown"), "%"),
                  })}
                </p>
                <p className="mt-1 text-xs text-muted">{t("basis", { basis: outcomesData.abandonment.basis })}</p>
              </>
            )}
            {!("status" in outcomesData.interventions) && (
              <>
                <p className="mt-2 text-sm text-muted">{t("interventionsReviewed", { count: outcomesData.interventions.reviewed })}</p>
                <ul className="mt-1 space-y-1 text-sm text-muted">
                  {outcomesData.interventions.outcomes.map((outcome, index) => (
                    <li key={`${outcome.interventionType}-${index}`}>
                      {t("interventionOutcome", {
                        type: outcome.interventionType,
                        delivered: outcome.delivered,
                        returned: outcome.returnedWithin7d,
                        returnPct: value(outcome.returnPct, t("unknown"), "%"),
                      })}
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-muted">{t("basis", { basis: outcomesData.interventions.basis })}</p>
              </>
            )}
            {"status" in outcomesData.interventions && (
              <p role="status" className="mt-2 text-sm text-muted">{t("interventionsNotMeasured")}</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
