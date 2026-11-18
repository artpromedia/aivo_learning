"use client";

/**
 * Teacher will-teach preview (syllabus-sync S3): what each learner will
 * actually be taught for a subject, resolved per learner through the SAME
 * canonical resolver the Lesson Shell uses — the preview can never
 * disagree with the runtime. Failed resolutions render as an honest
 * failures block, never fabricated rows.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { SUBJECT_IDS, SUBJECT_NAME_KEYS, type SubjectId } from "@/lib/subjects/canonical";
import { useResult } from "@/lib/api/useResult";
import { getTeacherWillTeach, type WillTeachRow } from "@/lib/api/will-teach";
import { Card } from "@/components/primitives/Card";
import { DataStateBoundary } from "@/components/curriculum-truth/DataStateBoundary";
import { SourceProvenance } from "@/components/curriculum-truth/SourceProvenance";
import { StatusBadge } from "@/components/curriculum-truth/StatusBadge";
import type { StateCode } from "@/components/curriculum-truth/states";
import { cn } from "@/lib/cn";


function rowState(r: WillTeachRow["resolution"]): StateCode {
  if (r.degradationReason === "no_authoritative_curriculum_source") return "NO_AUTHORITATIVE_SOURCE";
  if (r.resolutionState === "unavailable") return "RESOLVER_UNAVAILABLE";
  if (r.deliveryMode === "holiday_prep") return "HOLIDAY_PREP";
  if (r.deliveryMode === "summer_bridge") return "SUMMER_BRIDGE";
  if (r.curriculumSource && ["teacher_uploaded_plan", "school_curriculum", "district_curriculum"].includes(r.curriculumSource)) {
    return "READY_SCHOOL_SYNC";
  }
  if (r.degradationReason) return "NO_AUTHORITATIVE_SOURCE";
  return "READY_PUBLISHED_CURRICULUM";
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function WillTeachClient({ initialOn }: { initialOn?: string } = {}) {
  const t = useTranslations("teacher.willTeach");
  const tsn = useTranslations("subjectNames");
  const [subject, setSubject] = React.useState<SubjectId>("math");
  const [selectedDate, setSelectedDate] = React.useState<string>(() =>
    initialOn && ISO_DATE_RE.test(initialOn) ? initialOn : todayIsoDate(),
  );

  const effectiveOn = ISO_DATE_RE.test(selectedDate) ? selectedDate : undefined;
  const result = useResult(() => getTeacherWillTeach(subject, effectiveOn), [subject, effectiveOn]);

  const handleDateChange = (nextDate: string) => {
    setSelectedDate(nextDate);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (ISO_DATE_RE.test(nextDate)) {
        url.searchParams.set("on", nextDate);
      } else {
        url.searchParams.delete("on");
      }
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mt-2 font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-sm font-semibold text-muted">{t("subtitle")}</p>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("subjectLabel")}>
          {SUBJECT_IDS.map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={subject === s}
              onClick={() => setSubject(s)}
              className={cn(
                "min-h-[44px] rounded-pill border px-4 py-2 text-sm font-extrabold",
                subject === s
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-default bg-card text-muted-strong hover:bg-surface",
              )}
            >
              {tsn(SUBJECT_NAME_KEYS[s])}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="will-teach-date" className="text-xs font-extrabold text-muted-strong">
            {t.has("dateLabel") ? t("dateLabel") : "Preview date"}
          </label>
          <input
            id="will-teach-date"
            data-testid="will-teach-date-input"
            type="date"
            value={selectedDate}
            onChange={(e) => handleDateChange(e.target.value)}
            className="min-h-[44px] rounded-input border border-default bg-card px-3 py-1.5 text-sm font-bold text-ink focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      <DataStateBoundary
        result={result}
        onRetry={result.reload}
        loadingLabel={t("loading")}
        isEmpty={(d) => d.rows.length === 0 && d.failures.length === 0}
        emptyTitle={t("emptyTitle")}
        emptyBody={t("emptyBody")}
      >
        {(data) => (
          <div className="mt-4 flex flex-col gap-2.5">
            {data.rows.map((row) => (
              <Card key={row.learner.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-extrabold text-ink">
                    {row.learner.name}
                    {row.learner.gradeLevel && (
                      <span className="ml-2 text-xs font-bold text-muted">
                        {t("gradeLabel", { grade: row.learner.gradeLevel })}
                      </span>
                    )}
                  </p>
                  <StatusBadge state={rowState(row.resolution)} size="sm" />
                </div>
                {row.resolution.unitTitle && (
                  <p className="mt-1.5 text-sm font-extrabold text-muted-strong">{row.resolution.unitTitle}</p>
                )}
                {row.resolution.objectiveTexts.length > 0 && (
                  <ul className="mt-1 list-inside list-disc text-sm font-semibold text-muted-strong">
                    {row.resolution.objectiveTexts.map((o) => (
                      <li key={o}>{o}</li>
                    ))}
                  </ul>
                )}
                <SourceProvenance
                  audience="staff"
                  source={row.resolution.curriculumSource}
                  versionLabel={row.resolution.framework}
                  checkedAt={data.generatedAt}
                  className="mt-2"
                />
                {row.resolution.curriculumVersionId ? (
                  <p
                    data-testid="will-teach-curriculum-version"
                    className="mt-1.5 font-mono text-xs font-bold text-muted-strong"
                  >
                    Curriculum version: {row.resolution.curriculumVersionId}
                  </p>
                ) : null}
                {row.resolution.degradationReason && (
                  <p className="mt-1.5 text-xs font-bold text-amber-800">
                    {t("degradedLine", { reason: row.resolution.degradationReason })}
                  </p>
                )}
              </Card>
            ))}
            {data.failures.length > 0 && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3">
                <p className="text-sm font-extrabold text-red-800">
                  {t("failuresHeading", { count: data.failures.length })}
                </p>
                <ul className="mt-1 list-inside list-disc text-xs font-semibold text-red-700">
                  {data.failures.map((f) => (
                    <li key={f.learnerId}>{f.error}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </DataStateBoundary>
    </div>
  );
}
