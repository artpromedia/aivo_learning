"use client";

/**
 * D03 — "This week the class is working on": the PLANNED pacing position in
 * plain labels. The scheduled ≠ evidenced-taught distinction is rendered as
 * two separate chips — scheduling a topic is never presented as evidence it
 * was covered in class.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClassSyncOverviewData } from "@/lib/api/class-sync";

export function CurrentClassFocus({ focus }: { focus: ClassSyncOverviewData["focus"] }) {
  const t = useTranslations("teacher.classSync.focus");
  return (
    <section aria-labelledby="class-focus-title" className="rounded-card border border-default bg-card p-4">
      <h2 id="class-focus-title" className="text-[13px] font-bold uppercase tracking-wide text-muted-strong">
        {t("title")}
      </h2>
      {focus ? (
        <>
          <p className="mt-1 font-heading text-[20px] font-bold text-ink">{focus.unitTitle}</p>
          {focus.objectiveText && (
            <p className="mt-0.5 text-[13px] text-muted-strong">
              {t("objective")}: {focus.objectiveText}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-pill border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-extrabold text-sky-800">
              📋 {t("scheduled", { week: focus.week })}
            </span>
            <span className="inline-flex items-center gap-1 rounded-pill border border-default bg-card px-2 py-0.5 text-[11px] font-extrabold text-muted-strong">
              ○ {t("notEvidenced")}
            </span>
          </div>
          <p className="mt-3 text-[12px] leading-5 text-muted-strong">{t("explain")}</p>
        </>
      ) : (
        <p className="mt-2 text-[13px] text-muted-strong">{t("empty")}</p>
      )}
    </section>
  );
}
