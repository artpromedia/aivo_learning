"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { TeacherReadFailure, useTeacherList } from "@/components/teacher/TeacherListRead";
import { MasteryBar, MasteryChip } from "@/components/teacher/MasteryChip";
import {
  TeacherPage,
  TeacherPageHeader,
  TeacherSection,
  TeacherStateFrame,
  TeacherStatePanel,
  TeacherSkeleton,
  TEACHER_TABLE_WRAP,
  TEACHER_TH,
  TEACHER_TD,
} from "@/components/teacher/ui/TeacherPage";

/**
 * Read-only learner list for paraprofessionals in the teacher shell (D15 Choice 7 / E7).
 * Shows assigned learners without teacher write controls, provisioning links,
 * gradebook/assignment actions, or oversight approval controls.
 */
export function ParaprofessionalStudentsList() {
  const t = useTranslations("teacher.students");
  const tc = useTranslations("common");
  const students = useTeacherList(() => api.listStudentsForTeacher());
  const rows = students.rows;
  const ready = rows !== undefined;

  return (
    <TeacherPage>
      <TeacherPageHeader
        title={t("title")}
        description={
          ready
            ? t("subtitle", { count: rows.length })
            : students.loading
              ? tc("states.loading")
              : undefined
        }
      />

      {students.failed ? (
        <TeacherReadFailure title={t("title")} read={students} />
      ) : students.loading && !ready ? (
        <TeacherStateFrame>
          <TeacherSkeleton label={tc("states.loading")} rows={4} />
        </TeacherStateFrame>
      ) : ready && rows.length === 0 ? (
        <TeacherStateFrame>
          <TeacherStatePanel kind="empty" title={t("title")} body={t("subtitle", { count: 0 })} />
        </TeacherStateFrame>
      ) : ready ? (
        <TeacherSection>
          <div className={TEACHER_TABLE_WRAP}>
            <table className="w-full border-collapse text-left" data-testid="paraprofessional-readonly-list">
              <thead>
                <tr>
                  <th className={TEACHER_TH}>{t("colStudent")}</th>
                  <th className={TEACHER_TH}>{t("colActive")}</th>
                  <th className={TEACHER_TH}>{t("colMastery")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((student) => (
                  <tr key={student.id}>
                    <td className={TEACHER_TD}>{student.name}</td>
                    <td className={TEACHER_TD}>{student.lastActive}</td>
                    <td className={TEACHER_TD}>
                      <div className="flex items-center gap-2">
                        <MasteryChip mastery={student.mastery} pct={student.masteryPct} />
                        <MasteryBar mastery={student.mastery} pct={student.masteryPct} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TeacherSection>
      ) : null}
    </TeacherPage>
  );
}
