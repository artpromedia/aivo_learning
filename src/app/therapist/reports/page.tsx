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

const THERAPIST_ID = "david-reyes";

export default function TherapistReportsPage() {
  const t = useTranslations("therapist.reports");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const reports = useResult(() => api.listTherapistReports(THERAPIST_ID), []);

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-4">
        {reports.status === "loading" && <Loading label={tc("states.loading")} />}
        {reports.status === "error" && (
          <ErrorState title={t("errorTitle")} onRetry={reports.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />
        )}
        {reports.status === "success" && (reports.data?.length ?? 0) === 0 && <EmptyState title={t("empty")} variant="compact" />}
        {reports.status === "success" && (reports.data?.length ?? 0) > 0 && (
          <div className="flex flex-col gap-2.5">
            {reports.data!.map((r) => (
              <div key={r.id} className="flex items-center gap-4 rounded-[16px] border border-default bg-card px-[18px] py-4">
                <span className="grid size-[42px] shrink-0 place-items-center rounded-[12px] bg-pink-50">
                  <FileText className="size-5 text-pink-700" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[14.5px] font-extrabold text-ink">{r.title}</div>
                  <div className="text-[12.5px] text-muted">{t(`reportDesc.${r.type}`)}</div>
                </div>
                <div className="hidden text-[12.5px] font-bold text-muted-strong sm:block">{formatDate(r.generatedAt)}</div>
                <button
                  type="button"
                  onClick={() => {
                    downloadPdf(`${r.title.replace(/\s+/g, "-").toLowerCase()}.pdf`, r.title, [
                      t(`reportType.${r.type}`),
                      t(`reportDesc.${r.type}`),
                      `Generated ${formatDate(r.generatedAt)}`,
                    ]);
                    toast(tc("states.downloadToast"));
                  }}
                  className="shrink-0 rounded-[10px] border border-subtle bg-card px-4 py-2.5 text-[13px] font-extrabold text-pink-700 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >{t("view")}</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
