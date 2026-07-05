"use client";

/**
 * Teacher → student → Work: authorized review of a learner's scratch pad
 * work (lesson prompt, submitted artifact preview, AI/tutor feedback,
 * recognition confidence). Server-side scope allows only the learner's own
 * teachers (ACCEPTED link) — every view is ledgered and audited.
 */
import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { ScratchPadHistory } from "@/lib/contracts/types";
import { ScratchPadWorkReview } from "@/components/shared/ScratchPadWorkReview";

export default function TeacherStudentWorkPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("scratchPadReview");
  const history = useResult<ScratchPadHistory>(() => api.getScratchPadHistory(learnerId), [learnerId]);

  return (
    <div className="mx-auto max-w-[880px]">
      <h1 className="mb-1 font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      <p className="mb-4 text-[13px] leading-relaxed text-muted">{t("teacherIntro")}</p>
      <ScratchPadWorkReview learnerId={learnerId} result={history} />
    </div>
  );
}
