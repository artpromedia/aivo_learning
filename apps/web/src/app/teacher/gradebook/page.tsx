"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { TeacherGradebookLearner } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { masteryColor, masteryBand, classAverage, trendArrow } from "@/lib/grade";
import { Modal } from "@/components/primitives/Modal";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { TeacherStateRegion } from "@/components/states/TeacherStateRegion";
import { MasteryChip } from "@/components/teacher/MasteryChip";

function Cell({ pct }: { pct: number | null | undefined }) {
  if (pct == null) return <span className="text-[13px] text-muted-faint">—</span>;
  return <span className="text-[13.5px] font-extrabold" style={{ color: masteryColor(pct) }}>{pct}%</span>;
}

/** A class-level average, or "—" when nothing in the column is measured. */
function AvgCell({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-muted-faint">—</span>;
  return <span style={{ color: masteryColor(pct) }}>{pct}%</span>;
}

export default function TeacherGradebookPage() {
  const t = useTranslations("teacher.gradebook");
  const tc = useTranslations("common");
  const gb = useResult(() => api.getTeacherGradebook(), []);
  const [selected, setSelected] = React.useState<TeacherGradebookLearner | null>(null);

  const data = gb.data ?? { subjects: [], learners: [] };
  const { subjects, learners } = data;
  const hasData = learners.length > 0 && (subjects.length > 0 || learners.some((l) => l.entries.length > 0));

  // Per-subject class averages (only learners with a value for that subject).
  const subjectClassAvg = (subject: string) =>
    classAverage(learners.map((l) => l.subjectAvgs[subject]).filter((v): v is number => v != null));
  // Only learners with a real average contribute; an unmeasured learner is
  // excluded, not counted as 0 (which used to pull the class figure down).
  const overallClassAvg = classAverage(
    learners.map((l) => l.avgMastery).filter((v): v is number => v != null),
  );

  // grid columns: Student | <subjects...> | Average
  const cols = `minmax(0,1.6fr) ${subjects.map(() => "1fr").join(" ")} 0.9fr`;

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-4">
        <TeacherStateRegion
          area="gradebook"
          status={gb.status}
          errorCode={gb.error?.code}
          empty={!hasData}
          loading={<Loading label={tc("states.loading")} />}
          unavailable={<ErrorState onRetry={gb.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} retryTestId="teacher-gradebook-retry" />}
          emptyView={<EmptyState title={t("empty")} body={t("emptyBody")} variant="compact" />}
        >
          <div className="overflow-x-auto rounded-[18px] border border-default bg-card">
            <div className="min-w-[640px]">
              {/* header */}
              <div className="grid items-center gap-2.5 border-b border-subtle px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint" style={{ gridTemplateColumns: cols }}>
                <span>{t("colStudent")}</span>
                {subjects.map((s) => <span key={s} className="truncate" title={s}>{s}</span>)}
                <span>{t("colAverage")}</span>
              </div>
              {/* rows */}
              {learners.map((l) => (
                <button
                  key={l.learnerId}
                  type="button"
                  onClick={() => setSelected(l)}
                  className="grid w-full items-center gap-2.5 border-b border-subtle px-5 py-3 text-left last:border-0 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                  style={{ gridTemplateColumns: cols }}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="truncate text-[13.5px] font-extrabold text-ink">{l.name}</span>
                    {l.hasIep && <span className="shrink-0 rounded-pill bg-primary/10 px-2 py-0.5 text-[10px] font-extrabold text-primary-dark">IEP</span>}
                  </span>
                  {subjects.map((s) => <span key={s}><Cell pct={l.subjectAvgs[s]} /></span>)}
                  <MasteryChip
                    mastery={
                      l.masteryStatus
                        ? {
                            status: l.masteryStatus,
                            value: l.avgMastery,
                            observationCount: l.observationCount ?? 0,
                          }
                        : undefined
                    }
                    pct={l.avgMastery}
                  />
                </button>
              ))}
              {/* class average footer */}
              <div className="grid items-center gap-2.5 border-t border-default bg-surface/50 px-5 py-3 text-[12.5px] font-extrabold text-muted-strong" style={{ gridTemplateColumns: cols }}>
                <span>{t("classAverage")}</span>
                {subjects.map((s) => <span key={s}><AvgCell pct={subjectClassAvg(s)} /></span>)}
                <span><AvgCell pct={overallClassAvg} /></span>
              </div>
            </div>
          </div>
        </TeacherStateRegion>
      </div>

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.name}
        description={
          selected
            ? selected.avgMastery === null
              ? t("noObservations")
              : `${masteryBand(selected.avgMastery)} · ${selected.avgMastery}% overall`
            : undefined
        }
      >
        {selected && (
          selected.entries.length === 0 ? (
            <p className="py-4 text-center text-[14px] text-muted">{t("noSkills")}</p>
          ) : (
            <div>
              <div className="mb-2 text-xs font-bold text-muted-faint">{t("skillsTitle")}</div>
              <div className="flex flex-col gap-2">
                {selected.entries.map((e, i) => (
                  <div key={`${e.subject}-${e.skill}-${i}`} className="flex items-center gap-3 rounded-[12px] border border-subtle px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-extrabold text-ink">{e.skill}</div>
                      <div className="text-xs text-muted">{e.subject}{e.lastAssessedAt ? ` · ${formatDate(e.lastAssessedAt)}` : ""}</div>
                    </div>
                    <span className="shrink-0 text-[12px] font-bold text-muted-strong" title={`trend: ${e.trend}`}>{trendArrow(e.trend)}</span>
                    <span className="shrink-0 text-[13.5px] font-extrabold"><Cell pct={e.mastery} /></span>
                  </div>
                ))}
              </div>
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
