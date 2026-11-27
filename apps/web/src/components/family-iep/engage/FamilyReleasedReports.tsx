"use client";

/**
 * `/family/:learnerId/reports` — the progress reports the school has released
 * to this family, over the canonical released-report resource.
 *
 *   - Only released reports are listed; a draft is never visible here.
 *   - "I have received this" acknowledges the EXACT content the page listed
 *     (its `contentHash`). If the school corrected the report since, the
 *     service refuses (`content_hash_mismatch`), the list is re-read, and the
 *     family acknowledges the corrected copy instead of an older one.
 *   - Acknowledging is a receipt. It is not agreement, consent or a signature.
 *   - The document is downloaded from the service through the same-origin
 *     canonical proxy; nothing is rendered from client-held report content.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import {
  FamilyCanonicalErrorState,
  FamilyPageHeader,
  GoalFreshnessMeta,
} from "@/components/family-iep/home/FamilyChrome";
import {
  isAccessRevokedError,
  isSessionExpiredError,
} from "@/components/family-iep/home/familyHomeState";
import {
  acknowledgeFamilyProgressReport,
  familyProgressReportDownloadPath,
  getFamilyProgressReport,
  isCanonicalNotEnabled,
  listFamilyProgressReports,
  newClientRequestId,
  type FamilyProgressReportDetailWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { fmtDateTime } from "@/components/family-iep/decide/shared";

export function FamilyReleasedReports({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.engage.reports");
  const tc = useTranslations("familyIep.engage.common");
  const result = useResult(() => listFamilyProgressReports(learnerId), [learnerId], {
    identity: learnerId,
  });
  const [busy, setBusy] = React.useState<string | null>(null);
  const [viewingId, setViewingId] = React.useState<string | null>(null);
  const [viewedReport, setViewedReport] = React.useState<FamilyProgressReportDetailWire | null>(null);
  const [notice, setNotice] = React.useState<{ tone: "ok" | "error"; text: string } | null>(null);
  // One idempotency key per (report, content): a retry is the same receipt.
  const keys = React.useRef<Record<string, string>>({});
  const learnerRef = React.useRef(learnerId);

  // Reset all local state when switching learners.
  React.useEffect(() => {
    learnerRef.current = learnerId;
    setBusy(null);
    setViewingId(null);
    setViewedReport(null);
    setNotice(null);
    keys.current = {};
  }, [learnerId]);

  const header = <FamilyPageHeader title={t("title")} description={t("description")} backHref={`/family/${learnerId}`} backLabel={t("back")} />;
  const shell = (children: React.ReactNode) => <div className="mx-auto w-full max-w-[720px] space-y-5 px-4 py-6 sm:px-6">{header}{children}</div>;

  if (result.status === "loading") return shell(<Loading label={tc("loading")} />);
  if (result.status === "error") {
    if (isCanonicalNotEnabled(result.error)) return <NotEnabledState />;
    return shell(
      <FamilyCanonicalErrorState
        error={result.error}
        fallbackTitle={tc("errorTitle")}
        fallbackBody={tc("errorBody")}
        deniedTitle={t("deniedTitle")}
        deniedBody={t("deniedBody")}
        onRetry={result.reload}
      />,
    );
  }

  const reports = result.data?.reports ?? [];
  const period = viewedReport?.reportingPeriod;
  const viewedAt = viewedReport?.delivery?.viewedAt ?? viewedReport?.viewedAt;

  async function viewReport(reportId: string) {
    if (viewingId) return;
    const activeLearner = learnerId;
    setViewingId(reportId);
    setNotice(null);
    const res = await getFamilyProgressReport(reportId).catch(() => null);
    if (learnerRef.current !== activeLearner) return;
    setViewingId(null);
    if (res?.status === "success" && res.data) {
      setViewedReport(res.data);
      // Re-read list so the separate server-side `viewed` receipt timestamp displays.
      result.reload();
      return;
    }
    const err = res?.status === "error" ? res.error : undefined;
    if (isAccessRevokedError(err)) {
      setViewedReport(null);
      result.reload();
      return;
    }
    if (isSessionExpiredError(err)) {
      setNotice({ tone: "error", text: "Your session has expired. Please sign in again to view this report." });
      return;
    }
    setNotice({ tone: "error", text: "Could not open this report right now. Please try again." });
  }

  async function acknowledge(reportId: string, contentHash: string) {
    if (busy) return;
    const activeLearner = learnerId;
    const slot = `${reportId}:${contentHash}`;
    const key = keys.current[slot] ?? newClientRequestId("pr-ack");
    keys.current[slot] = key;
    setBusy(reportId);
    setNotice(null);
    const res = await acknowledgeFamilyProgressReport(reportId, { contentHash, clientRequestId: key }).catch(() => null);
    if (learnerRef.current !== activeLearner) return;
    setBusy(null);
    if (res?.status === "success") {
      delete keys.current[slot];
      setNotice({ tone: "ok", text: t("acknowledged") });
    } else if (res?.error?.code === "content_hash_mismatch") {
      setNotice({ tone: "error", text: t("reportChanged") });
    } else if (isAccessRevokedError(res?.error)) {
      setViewedReport(null);
      result.reload();
      return;
    } else if (isSessionExpiredError(res?.error)) {
      setNotice({ tone: "error", text: "Your session has expired. Please sign in again and retry." });
      return;
    } else {
      setNotice({ tone: "error", text: t("notRecorded") });
      return; // nothing changed on the server: keep what is shown
    }
    // Show what the service holds now — the receipt, or the corrected report.
    result.reload();
  }

  return shell(
    <>
      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className="rounded-card border border-default bg-surface p-3 text-sm font-semibold text-ink">
          {notice.text}
        </p>
      )}

      {viewedReport && (
        <section
          aria-label="Viewed progress report"
          data-viewed-report={viewedReport.id}
          className="rounded-card border border-action bg-card p-4 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-ink">
                {viewedReport.periodLabel || (typeof period === "string" ? period : period?.label) || t("title")}
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-muted">
                {viewedAt ? t("viewedOn", { date: fmtDateTime(viewedAt) }) : ""}
                {viewedReport.contentHash ? ` · Hash ${viewedReport.contentHash.slice(0, 12)}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setViewedReport(null)}
              className="inline-flex min-h-[36px] items-center rounded-sm border border-default bg-card px-3 text-xs font-semibold text-ink hover:bg-canvas-cool"
            >
              Close
            </button>
          </div>
          {viewedReport.services?.map((service, index) => typeof service.deliveredMinutes === "number" &&
            <p key={index} className="text-sm text-ink">{t("serviceMinutes", {
              service: service.serviceType?.replace(/_/g, " ") || t("unnamedService"), minutes: service.deliveredMinutes,
            })}</p>)}
          {viewedReport.summary && (
            <p className="rounded-md bg-surface p-3 text-sm font-semibold leading-relaxed text-ink">
              {viewedReport.summary}
            </p>
          )}
          {Array.isArray(viewedReport.goals) && viewedReport.goals.length > 0 && (
            <ul className="space-y-2">
              {viewedReport.goals.map((g, idx) => (
                <li key={g.goalId ?? g.id ?? idx} className="rounded-md border border-subtle bg-surface p-3 text-sm">
                  {g.domain && (
                    <div className="text-xs font-semibold uppercase tracking-wide text-muted">
                      {g.domain.replace(/_/g, " ")}
                    </div>
                  )}
                  {g.statement && <div className="font-bold text-ink">{g.statement}</div>}
                  {g.progress && <div className="mt-0.5 text-xs font-semibold text-emerald-800">{g.progress}</div>}
                  {g.narrative && <p className="mt-1 text-xs leading-relaxed text-ink-2">{g.narrative}</p>}
                  <GoalFreshnessMeta
                    goal={{
                      progress: g.progress ?? "",
                      snapshotAsOf: g.snapshotAsOf,
                      snapshotStale: g.snapshotStale,
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs font-semibold text-muted">
            Viewing this report records a view receipt only — it is separate from confirming receipt, giving consent, or signing an IEP.
          </p>
        </section>
      )}

      {reports.length === 0 ? (
        <div role="status" className="rounded-card border border-default bg-surface p-4">
          <h2 className="text-sm font-extrabold text-ink">{t("emptyTitle")}</h2>
          <p className="mt-1 text-sm font-semibold text-ink-2">{t("emptyBody")}</p>
        </div>
      ) : (
        <ul className="space-y-3" aria-label={t("listLabel")}>
          {reports.map((report) => {
            const viewedAt = report.viewedAt ?? report.delivery?.viewedAt ?? null;
            const acknowledgedAt = report.acknowledgedAt ?? report.delivery?.acknowledgedAt ?? null;
            return (
              <li key={report.id} className="rounded-card border border-default bg-card p-4" data-report-id={report.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold text-ink">{report.periodLabel}</h2>
                  {!acknowledgedAt && (
                    <span className="rounded-sm border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900">
                      Action needed
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm font-semibold text-ink-2">
                  {report.releasedAt ? t("releasedOn", { date: fmtDateTime(report.releasedAt) }) : t("released")}
                  {" · "}
                  {t("goalCount", { count: report.goalCount })}
                </p>
                {viewedAt && (
                  <p className="mt-1 text-xs font-semibold text-muted-strong" data-viewed={viewedAt}>
                    Viewed {fmtDateTime(viewedAt)} (view receipt — separate from acknowledgement or consent)
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={viewingId !== null}
                    data-view-report={report.id}
                    onClick={() => void viewReport(report.id)}
                    className="inline-flex min-h-[44px] items-center rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool disabled:opacity-60"
                  >
                    {viewingId === report.id ? "Opening…" : "View report"}
                    <span className="sr-only"> — {report.periodLabel}</span>
                  </button>
                  <a
                    href={familyProgressReportDownloadPath(report.id)}
                    download
                    className="inline-flex min-h-[44px] items-center rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool"
                  >
                    {t("download")}
                    <span className="sr-only"> — {report.periodLabel}</span>
                  </a>
                  {acknowledgedAt ? (
                    <p className="text-sm font-semibold text-ink-2" data-acknowledged={acknowledgedAt}>
                      {t("acknowledgedOn", { date: fmtDateTime(acknowledgedAt) })}
                    </p>
                  ) : (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void acknowledge(report.id, report.contentHash)}
                      className="inline-flex min-h-[44px] items-center rounded-sm bg-action px-4 text-sm font-bold text-white disabled:opacity-60"
                    >
                      {t("acknowledge")}
                      <span className="sr-only"> — {report.periodLabel}</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-sm font-semibold text-ink-2">{t("receiptNote")}</p>
    </>,
  );
}
