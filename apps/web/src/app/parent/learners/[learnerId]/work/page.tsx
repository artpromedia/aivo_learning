"use client";

/**
 * Parent → learner → Work tab: recent scratch pad work (subject, tutor,
 * prompt, artifact preview, tutor feedback, support level), with the option
 * to leave encouragement. Access is learner-scoped server-side; every view
 * is ledgered.
 */
import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { ScratchPadHistory } from "@/lib/contracts/types";
import { ScratchPadWorkReview } from "@/components/shared/ScratchPadWorkReview";

export default function WorkTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("scratchPadReview");
  const history = useResult<ScratchPadHistory>(() => api.getScratchPadHistory(learnerId), [learnerId]);

  return (
    <ParentPageSurface><div>
      <h1 className="mb-2 font-heading text-3xl font-bold text-ink">{t("title")}</h1>
      <p className="mb-6 border-b border-default pb-5 text-sm leading-relaxed text-muted">{t("parentIntro")}</p>
      <ScratchPadWorkReview learnerId={learnerId} result={history} />
    </div></ParentPageSurface>
  );
}
