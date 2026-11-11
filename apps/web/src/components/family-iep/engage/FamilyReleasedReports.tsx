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
import { FamilyPageHeader } from "@/components/family-iep/home/FamilyChrome";
import {
  acknowledgeFamilyProgressReport,
  familyProgressReportDownloadPath,
  isCanonicalNotEnabled,
  listFamilyProgressReports,
  newClientRequestId,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { fmtDateTime, isPermissionDenied } from "@/components/family-iep/decide/shared";

export function FamilyReleasedReports({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.engage.reports");
  const tc = useTranslations("familyIep.engage.common");
  const result = useResult(() => listFamilyProgressReports(learnerId), [learnerId]);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<{ tone: "ok" | "error"; text: string } | null>(null);
  // One idempotency key per (report, content): a retry is the same receipt.
  const keys = React.useRef<Record<string, string>>({});

  const header = <FamilyPageHeader title={t("title")} description={t("description")} backHref={`/family/${learnerId}`} backLabel={t("back")} />;
  const shell = (children: React.ReactNode) => <div className="mx-auto w-full max-w-[720px] space-y-5 px-4 py-6 sm:px-6">{header}{children}</div>;

  if (result.status === "loading") return shell(<Loading label={tc("loading")} />);
  if (result.status === "error") {
    if (isCanonicalNotEnabled(result.error)) return <NotEnabledState />;
    return shell(
      isPermissionDenied(result.error) ? (
        <div role="status" className="rounded-card border border-default bg-surface p-4">
          <h2 className="text-sm font-extrabold text-ink">{t("deniedTitle")}</h2>
          <p className="mt-1 text-sm font-semibold text-ink-2">{t("deniedBody")}</p>
        </div>
      ) : (
        <ErrorState title={tc("errorTitle")} body={tc("errorBody")} onRetry={result.reload} />
      ),
    );
  }

  const reports = result.data?.reports ?? [];

  async function acknowledge(reportId: string, contentHash: string) {
    if (busy) return;
    const slot = `${reportId}:${contentHash}`;
    const key = keys.current[slot] ?? newClientRequestId("pr-ack");
    keys.current[slot] = key;
    setBusy(reportId);
    setNotice(null);
    const res = await acknowledgeFamilyProgressReport(reportId, { contentHash, clientRequestId: key }).catch(() => null);
    setBusy(null);
    if (res?.status === "success") {
      delete keys.current[slot];
      setNotice({ tone: "ok", text: t("acknowledged") });
    } else if (res?.error?.code === "content_hash_mismatch") {
      setNotice({ tone: "error", text: t("reportChanged") });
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
      {reports.length === 0 ? (
        <div role="status" className="rounded-card border border-default bg-surface p-4">
          <h2 className="text-sm font-extrabold text-ink">{t("emptyTitle")}</h2>
          <p className="mt-1 text-sm font-semibold text-ink-2">{t("emptyBody")}</p>
        </div>
      ) : (
        <ul className="space-y-3" aria-label={t("listLabel")}>
          {reports.map((report) => (
            <li key={report.id} className="rounded-card border border-default bg-card p-4" data-report-id={report.id}>
              <h2 className="text-base font-extrabold text-ink">{report.periodLabel}</h2>
              <p className="mt-1 text-sm font-semibold text-ink-2">
                {report.releasedAt ? t("releasedOn", { date: fmtDateTime(report.releasedAt) }) : t("released")}
                {" · "}
                {t("goalCount", { count: report.goalCount })}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <a
                  href={familyProgressReportDownloadPath(report.id)}
                  download
                  className="inline-flex min-h-[44px] items-center rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool"
                >
                  {t("download")}
                  <span className="sr-only"> — {report.periodLabel}</span>
                </a>
                {report.acknowledgedAt ? (
                  <p className="text-sm font-semibold text-ink-2" data-acknowledged>
                    {t("acknowledgedOn", { date: fmtDateTime(report.acknowledgedAt) })}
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
          ))}
        </ul>
      )}
      <p className="text-sm font-semibold text-ink-2">{t("receiptNote")}</p>
    </>,
  );
}
