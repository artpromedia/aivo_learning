"use client";

/**
 * Teacher → student → Work: authorized review of a learner's scratch pad
 * work (lesson prompt, submitted artifact preview, AI/tutor feedback,
 * recognition confidence). Server-side scope allows only the learner's own
 * teachers (ACCEPTED link) — every view is ledgered and audited.
 */
import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { TeacherPageHeader, TeacherSection } from "@/components/teacher/ui/TeacherPage";
import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { ScratchPadHistory } from "@/lib/contracts/types";
import { TeacherHomeworkReviews } from "@/components/shared/HomeworkOversightReview";
import { ScratchPadWorkReview } from "@/components/shared/ScratchPadWorkReview";

export default function TeacherStudentWorkPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("scratchPadReview");
  const history = useResult<ScratchPadHistory>(() => api.getScratchPadHistory(learnerId), [learnerId]);

  return (
    <TeacherSurface className="max-w-4xl space-y-5">
      <TeacherPageHeader title={t("title")} description={t("teacherIntro")} />
      <TeacherSection><ScratchPadWorkReview learnerId={learnerId} result={history} /></TeacherSection>
      <TeacherSection><TeacherHomeworkReviews learnerId={learnerId} /></TeacherSection>
    </TeacherSurface>
  );
}
