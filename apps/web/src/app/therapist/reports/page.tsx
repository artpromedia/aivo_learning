"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { FileText } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { formatDate } from "@/lib/time";
import { downloadPdf } from "@/lib/download";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { CarePage, CarePageHeader } from "@/components/care-workspace/CarePage";


export default function TherapistReportsPage() {
  const t = useTranslations("therapist.reports");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const reports = useResult(() => api.listTherapistReports(), []);

  return (
    <CarePage>
      <CarePageHeader title={t("title")} description={t("subtitle")} />

      <div className="mt-4">
        {reports.status === "loading" && <Loading label={tc("states.loading")} />}
        {reports.status === "error" && (
          <ErrorState title={t("errorTitle")} code={reports.error?.code} onRetry={reports.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {reports.status === "success" && (reports.data?.length ?? 0) === 0 && <EmptyState title={t("empty")} variant="compact" />}
        {reports.status === "success" && (reports.data?.length ?? 0) > 0 && (
          <div className="flex flex-col gap-2.5">
            {reports.data!.map((r) => (
              <div key={r.id} className="flex items-center gap-4 rounded-lg border border-default bg-card px-[18px] py-4">
                <span className="grid size-[42px] shrink-0 place-items-center rounded-lg bg-surface">
                  <FileText className="size-5 text-action" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold text-ink">{r.title}</div>
                  <div className="text-xs text-muted">{r.summary ?? t(`reportDesc.${r.type}`)}</div>
                </div>
                <div className="hidden text-xs font-bold text-muted-strong sm:block">{formatDate(r.sourceAsOf ?? r.generatedAt)}</div>
                <button
                  type="button"
                  onClick={() => {
                    const asOf = r.sourceAsOf ?? r.generatedAt;
                    const lines = [
                      t(`reportType.${r.type}`),
                      t(`reportDesc.${r.type}`),
                      r.derivedLive ? `Data as of ${formatDate(asOf)}` : `Generated ${formatDate(asOf)}`,
                      r.datasetVersion ? `Snapshot version: ${r.datasetVersion}` : "",
                      "",
                      r.summary ?? "",
                      r.currentSummary ?? "",
                      r.supportSummary ?? "",
                      ...(Array.isArray(r.domainLines) && r.domainLines.length > 0
                        ? ["", "Recorded evidence:", ...r.domainLines.map((line) => `  - ${line}`)]
                        : ["", "No detailed session or goal observations recorded in this window."]),
                    ].filter(Boolean);
                    downloadPdf(`${r.title.replace(/\s+/g, "-").toLowerCase()}.pdf`, r.title, lines);
                    toast(tc("states.downloadToast"));
                  }}
                  className="shrink-0 rounded-md border border-subtle bg-card px-4 py-2.5 text-sm font-extrabold text-action hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
                >{t("view")}</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </CarePage>
  );
}
