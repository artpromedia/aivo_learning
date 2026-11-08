"use client";

/**
 * K-A2 — teacher review of a K summative (contract K3 over the domain-review
 * decide route). Confirm is enabled only when every criterion has a level; a
 * concurrent decision (409) becomes a read-only "already checked" state.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { rubricComplete, type KResult, type KRubricReviewItem } from "./kModel";

export type KReviewDecision = "confirm" | "needs_another_look";

export interface KRubricReviewProps {
  review: KRubricReviewItem;
  onDecide: (scores: Record<string, number>, decision: KReviewDecision) => Promise<KResult<unknown>>;
}

export function KRubricReview({ review, onDecide }: KRubricReviewProps) {
  const t = useTranslations("learner.kindergarten");
  const [scores, setScores] = React.useState<Record<string, number>>({});
  const [state, setState] = React.useState<{ kind: "idle" | "saving" | "decided" | "failed" | "alreadyDecided"; by?: string }>({ kind: "idle" });

  React.useEffect(() => {
    setScores({});
    setState({ kind: "idle" });
  }, [review.responseId]);

  const locked = state.kind === "decided" || state.kind === "alreadyDecided";

  async function decide(decision: KReviewDecision) {
    if (decision === "confirm" && !rubricComplete(review.criteria, scores)) return;
    setState({ kind: "saving" });
    const r = await onDecide(scores, decision);
    if (r.ok) setState({ kind: "decided" });
    else if (r.status === 409) setState({ kind: "alreadyDecided", by: r.decidedBy ?? "" });
    else setState({ kind: "failed" });
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-[#e4def0] bg-white p-4" data-testid="k-rubric-review">
      <h3 className="font-bold">
        {review.title} · {review.learnerName}
      </h3>
      <p className="text-sm">{t("review.answer", { answer: review.answer })}</p>
      {review.touches != null && review.objects != null ? (
        <p className="text-sm">{t("review.trace", { touches: review.touches, objects: review.objects })}</p>
      ) : null}
      {review.criteria.map((c) => (
        <fieldset key={c.id} className="flex flex-col gap-1" data-criterion={c.id}>
          <legend className="text-sm font-bold">{c.description}</legend>
          <div className="flex gap-2">
            {c.levels.map((l) => (
              <button
                key={l.score}
                type="button"
                role="radio"
                aria-checked={scores[c.id] === l.score}
                title={l.descriptor}
                disabled={locked}
                data-testid={`k-rubric-${c.id}-${l.score}`}
                className={cn("flex-1 rounded-lg border-2 p-2 text-xs font-bold", scores[c.id] === l.score ? "border-violet-600 bg-violet-50" : "border-[#e4def0]")}
                onClick={() => setScores((s) => ({ ...s, [c.id]: l.score }))}
              >
                {l.label}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
      {state.kind === "alreadyDecided" ? (
        <p role="status" className="rounded-lg bg-violet-50 p-2 text-sm" data-testid="k-review-already">
          {t("review.alreadyChecked", { name: state.by ?? "" })}
        </p>
      ) : null}
      {state.kind === "failed" ? <p role="alert" className="rounded-lg bg-amber-100 p-2 text-sm">{t("submitFailed")}</p> : null}
      {!locked ? (
        <div className="flex gap-2">
          <button
            type="button"
            data-testid="k-review-confirm"
            disabled={!rubricComplete(review.criteria, scores) || state.kind === "saving"}
            className="rounded-full bg-violet-600 px-4 py-2 font-bold text-white disabled:bg-[#D9D2E6]"
            onClick={() => void decide("confirm")}
          >
            {t("review.confirm")}
          </button>
          <button type="button" disabled={state.kind === "saving"} className="rounded-full bg-[#FBF1DE] px-4 py-2 font-bold" onClick={() => void decide("needs_another_look")}>
            {t("review.anotherLook")}
          </button>
        </div>
      ) : null}
    </section>
  );
}
