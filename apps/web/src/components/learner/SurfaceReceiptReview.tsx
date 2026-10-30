"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { receiptEvidence } from "@/lib/tutor-stage/surfaceScoring";
import type { SurfaceSubmission } from "@/lib/tutor-stage/useSurfaceSubmission";

export function SurfaceReceiptReview({ review, lessonApplyUnavailable = false }: { review: SurfaceSubmission; lessonApplyUnavailable?: boolean }) {
  const t = useTranslations("surfaceScoring");
  const [interpretation, setInterpretation] = React.useState("");
  const inputId = React.useId();
  const evidence = review.receipt ? receiptEvidence(review.receipt) : null;
  return (
    <section className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4" aria-label={t("title")} data-testid="surface-receipt-review">
      <p role="status" aria-live="polite">{t(review.status === "receipt" && evidence ? evidence : review.status)}</p>
      {!review.artifact && review.canRecover && <p>{t("requestReferenceOnly")}</p>}
      {review.receipt && <p className="mt-2 text-sm">{review.receipt.feedback}</p>}
      {review.receipt && !review.receipt.receiptId && evidence === "needs_confirmation" && <p>{t("ux_only")}</p>}
      {review.receipt && lessonApplyUnavailable && <p>{t("lessonApplyUnavailable")}</p>}
      {review.artifact && (
        <div className="mt-2 text-sm">
          <p>{t("captured")}</p>
          <p className="whitespace-pre-wrap break-words">{review.artifact.answer !== undefined ? String(review.artifact.answer) : review.artifact.selectedChoiceId ?? t("ink", { count: review.artifact.inkStrokes?.length ?? 0 })}</p>
        </div>
      )}
      {review.receipt?.verdict === "needs_confirmation" && (
        review.confirmationPolicy !== "text" ? <p>{t(review.confirmationPolicy)}</p> :
        <div className="mt-3">
          <label className="block" htmlFor={inputId}>{t("interpretation")}</label>
          <textarea id={inputId} maxLength={4000} value={interpretation} onChange={(e) => setInterpretation(e.target.value)} className="mt-1 min-h-24 w-full rounded-lg border p-3 text-ink" />
          <p className="text-sm">{t("confirmationNote")}</p>
          <button type="button" disabled={!review.canConfirm || !interpretation.trim()} onClick={() => void review.confirm(interpretation)} className="mt-2 min-h-12 rounded-lg border px-4 font-bold focus-visible:outline focus-visible:outline-2 disabled:opacity-50">{t("confirm")}</button>
        </div>
      )}
      {review.canRecover && <button type="button" onClick={() => void review.recover()} className="mt-2 min-h-12 rounded-lg border px-4 font-bold focus-visible:outline focus-visible:outline-2">{t("recover")}</button>}
    </section>
  );
}
