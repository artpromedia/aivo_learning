"use client";

import { useEducatorChoice } from "@/components/teacher/EducatorChoice";
import styles from "@/components/teacher/ClassworkTable.module.css";
import * as React from "react";
import { useTranslations } from "next-intl";
import type { TeacherGradebookLearner } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { masteryBand, classAverage, trendArrow } from "@/lib/grade";
import { Modal } from "@/components/primitives/Modal";
import { ErrorState } from "@/components/states/ErrorState";
import { TeacherStateRegion } from "@/components/states/TeacherStateRegion";
import { MasteryChip } from "@/components/teacher/MasteryChip";
import { TeacherPage, TeacherPageHeader, TeacherSection, TeacherStateFrame, TeacherStatePanel, TeacherSkeleton, TeacherChip, TEACHER_MODAL, TEACHER_TABLE_WRAP, TEACHER_TH, TEACHER_TD, TEACHER_FOCUS, teacherMasteryTone } from "@/components/teacher/ui/TeacherPage";

function Cell({ pct }: { pct: number | null | undefined }) {
  if (pct == null) return <span className="text-sm text-ink-2">—</span>;
  return <span className={cn("font-bold", teacherMasteryTone(pct))}>{pct}%</span>;
}

/** A class-level average, or "—" when nothing in the column is measured. */
function AvgCell({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-ink-2">—</span>;
  return <span className={cn("font-bold", teacherMasteryTone(pct))}>{pct}%</span>;
}

export default function TeacherGradebookPage() {
  const rebuilt = useEducatorChoice();
  const t = useTranslations("teacher.gradebook");
  const tc = useTranslations("common");
  const ts = useTranslations("teacher.students");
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
    <TeacherPage>
      <TeacherPageHeader title={t("title")} description={t("subtitle")} />

      <TeacherSection padded={false} aria-label={t("title")}>
        <TeacherStateRegion
          area="gradebook"
          status={gb.status}
          errorCode={gb.error?.code}
          empty={!hasData}
          loading={<TeacherStateFrame className="p-4"><TeacherSkeleton label={tc("states.loading")} /></TeacherStateFrame>}
          unavailable={<TeacherStateFrame><ErrorState onRetry={gb.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} retryTestId="teacher-gradebook-retry" /></TeacherStateFrame>}
          emptyView={<TeacherStatePanel kind="empty" title={t("empty")} body={t("emptyBody")} />}
        >
          {rebuilt ? (
            <div role="region" tabIndex={0} aria-label={t("title")} className={styles.scroller}>
              <table aria-label={t("title")} className={styles.table}>
                <thead><tr>
                  <th scope="col">{t("colStudent")}</th>
                  {subjects.map(subject => <th key={subject} scope="col">{subject}</th>)}
                  <th scope="col">{t("colAverage")}</th>
                </tr></thead>
                <tbody>{learners.map(learner => (
                  <tr key={learner.learnerId}>
                    <th scope="row">
                      <button type="button" onClick={() => setSelected(learner)}><bdi>{learner.name}</bdi></button>
                      {learner.hasIep && <TeacherChip>{ts("iepYes")}</TeacherChip>}
                    </th>
                    {subjects.map(subject => (
                      <td key={subject}>{learner.subjectAvgs[subject] == null
                        ? t("noObservations") : <Cell pct={learner.subjectAvgs[subject]} />}</td>
                    ))}
                    <td><MasteryChip mastery={{
                      status: learner.masteryStatus,
                      value: learner.avgMastery,
                      observationCount: learner.observationCount,
                    }} /></td>
                  </tr>
                ))}</tbody>
                <tfoot><tr>
                  <th scope="row">{t("classAverage")}</th>
                  {subjects.map(subject => <td key={subject}><AvgCell pct={subjectClassAvg(subject)} /></td>)}
                  <td><AvgCell pct={overallClassAvg} /></td>
                </tr></tfoot>
              </table>
            </div>
          ) : (
          <div className={cn(TEACHER_MODAL, TEACHER_TABLE_WRAP, "border-0")}>
            <div className="min-w-[640px]">
              {/* header */}
              <div className={cn(TEACHER_TH, "grid items-center gap-3")} style={{ gridTemplateColumns: cols }}>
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
                  className={cn(TEACHER_TD, TEACHER_FOCUS, "grid w-full items-center gap-3 text-start last:border-0 hover:bg-surface")}
                  style={{ gridTemplateColumns: cols }}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="truncate text-sm font-bold text-ink">{l.name}</span>
                    {l.hasIep && <TeacherChip>{ts("iepYes")}</TeacherChip>}
                  </span>
                  {subjects.map((s) => <span key={s}><Cell pct={l.subjectAvgs[s]} /></span>)}
                  <MasteryChip
                    mastery={{
                      status: l.masteryStatus,
                      value: l.avgMastery,
                      observationCount: l.observationCount,
                    }}
                  />
                </button>
              ))}
              {/* class average footer */}
              <div className="grid items-center gap-2.5 border-t border-default bg-surface/50 px-5 py-3 text-xs font-bold text-ink-2" style={{ gridTemplateColumns: cols }}>
                <span>{t("classAverage")}</span>
                {subjects.map((s) => <span key={s}><AvgCell pct={subjectClassAvg(s)} /></span>)}
                <span><AvgCell pct={overallClassAvg} /></span>
              </div>
            </div>
          </div>
          )}
        </TeacherStateRegion>
      </TeacherSection>

      <Modal
        className={TEACHER_MODAL}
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
            <p className="py-4 text-center text-sm text-ink-2">{t("noSkills")}</p>
          ) : (
            <div>
              <div className="mb-2 text-xs font-bold text-ink-2">{t("skillsTitle")}</div>
              <div className="flex flex-col gap-2">
                {selected.entries.map((e, i) => (
                  <div key={`${e.subject}-${e.skill}-${i}`} className="flex items-center gap-3 rounded-md border border-default px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-ink">{e.skill}</div>
                      <div className="text-xs text-ink-2">{e.subject}{e.lastAssessedAt ? ` · ${formatDate(e.lastAssessedAt)}` : ""}</div>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-ink-2" title={`trend: ${e.trend}`}>{trendArrow(e.trend)}</span>
                    <span className="shrink-0 text-sm font-bold"><Cell pct={e.mastery} /></span>
                  </div>
                ))}
              </div>
            </div>
          )
        )}
      </Modal>
    </TeacherPage>
  );
}
