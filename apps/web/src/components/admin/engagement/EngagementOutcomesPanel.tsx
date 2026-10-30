"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  getDistrictEngagementReport,
  getEngagementCohortOutcomes,
  type EngagementReport,
} from "@/lib/api/engagement-report";

function value(value: number | null, unknown: string, suffix = ""): string {
  return value == null ? unknown : `${value.toLocaleString()}${suffix}`;
}

export function EngagementOutcomesPanel() {
  const t = useTranslations("redteamD03Engagement");
  const [report, setReport] = React.useState<EngagementReport | null>(null);
  const [reportFailed, setReportFailed] = React.useState(false);
  const [outcomesFailed, setOutcomesFailed] = React.useState(false);
  const [outcomes, setOutcomes] = React.useState<Awaited<ReturnType<typeof getEngagementCohortOutcomes>> | null>(null);

  React.useEffect(() => {
    const controller = new AbortController();
    let live = true;
    void getDistrictEngagementReport(controller.signal).then((data) => {
      if (live) setReport(data);
    }).catch(() => {
      if (live) setReportFailed(true);
    });
    void getEngagementCohortOutcomes(controller.signal).then((result) => {
      if (!live) return;
      setOutcomes(result);
      setOutcomesFailed(result.status !== "success");
    }).catch(() => {
      if (live) setOutcomesFailed(true);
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
  const data = report;
  const outcomesData = outcomes?.status === "success" ? outcomes.data : null;
  return (
    <section className="my-6 rounded-[18px] border border-default bg-card p-5" aria-labelledby="engagement-report-title">
      <h2 id="engagement-report-title" className="font-heading text-lg font-bold text-ink">{t("reportTitle")}</h2>
      {reportFailed && <p role="status" className="mt-3 text-sm text-muted">{t("reportUnavailable")}</p>}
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
            {metric("XP DAU", data.xpDau, t("rewardOnly"))}
            {metric("XP WAU", data.xpWau, t("rewardOnly"))}
            {metric("XP MAU", data.xpMau, t("rewardOnly"))}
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
        <h3 className="text-sm font-bold text-ink">{outcomesFailed ? t("outcomesUnavailable") : t("outcomesTitle")}</h3>
        {outcomesFailed && <p role="status" className="mt-2 text-sm text-muted">{t("outcomesUnavailable")}</p>}
        {outcomesData && (
          <>
            <p className="mt-2 text-sm text-muted">
              {"status" in outcomesData.abandonment
                ? t("outcomesUnavailable")
                : `${outcomesData.abandonment.abandonedRuns} / ${outcomesData.abandonment.startedRuns} · ${value(outcomesData.abandonment.abandonmentPct, t("unknown"), "%")}`}
            </p>
            {"status" in outcomesData.interventions && (
              <p className="mt-1 text-sm text-muted">{t("outcomesUnavailable")}</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
