"use client";
/**
 * L03 — Keep-It-Fresh delayed retrieval (LEARNER-RETENTION-03,
 * design_handoff_aivo_day_one_intelligence).
 *
 * The SERVER scores every response and owns the outcome — this component
 * renders the verdict, it never computes one (answer-leakage rule). A failed
 * submit renders the explicit queued state with NO outcome claim: nothing is
 * marked without the check. Outcomes are learner-safe: remembered / almost
 * there / support restored — never pass/fail, never red.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type {
  ReviewCheckVM,
  ReviewOutcome,
  ReviewOutcomeVM,
  SourceEnvelope,
} from "@aivo/adaptive-states";
import { nextReviewLabelKey } from "@aivo/adaptive-states";
import { fetchReviewCheck, submitReviewResponse } from "@/lib/api/adaptive-plan";
import { useReceiptToast } from "@/components/adaptive/ReceiptToast";
import { StateChip } from "@/components/adaptive/StateChip";
import { SubjectIcon } from "@/components/learner/stage/SubjectIcon";
import { subjectKeyForTutor } from "@/components/learner/stage/subject-identity";
import { subjectDisplayName } from "@/lib/subjects/canonical";

type Phase =
  | { step: "question"; attempt: number; submitting: boolean }
  | { step: "result"; outcome: ReviewOutcomeVM }
  | { step: "queued"; attempt: number; choiceId: string };

const CHIP_KEY: Record<ReviewOutcome, string> = {
  remembered: "chipRemembered",
  almost: "chipAlmost",
  restored: "chipRestored",
};

export function ReviewCheck({ checkId }: { checkId: string }) {
  const t = useTranslations("learner.review");
  const tSubject = useTranslations("subjectNames");
  const { show } = useReceiptToast();
  const [envelope, setEnvelope] = useState<SourceEnvelope<ReviewCheckVM> | null>(null);
  const [phase, setPhase] = useState<Phase>({ step: "question", attempt: 1, submitting: false });

  useEffect(() => {
    void fetchReviewCheck(checkId).then(setEnvelope);
  }, [checkId]);

  const respond = useCallback(
    async (choiceId: string, attempt: number) => {
      setPhase({ step: "question", attempt, submitting: true });
      const result = await submitReviewResponse(checkId, choiceId, attempt);
      if (result.ok && result.data?.outcome) {
        setPhase({ step: "result", outcome: result.data.outcome });
        show({ message: t(CHIP_KEY[result.data.outcome.outcome]), receipt: result.receipt });
      } else {
        // Honest queued state: the answer is saved locally in this session's
        // state, nothing is marked, and the learner can retry the sync.
        setPhase({ step: "queued", attempt, choiceId });
      }
    },
    [checkId, show, t],
  );

  if (!envelope) {
    return (
      <div
        aria-hidden
        data-testid="review-skeleton"
        className="mx-auto mt-4 h-72 max-w-2xl rounded-3xl border border-slate-100 bg-white motion-safe:animate-pulse"
      />
    );
  }
  const check = envelope.data;
  if (!check) {
    return (
      <section className="mx-auto max-w-2xl rounded-3xl border border-slate-100 bg-white p-9 text-center shadow-none">
        <h1 className="font-heading text-2xl font-semibold text-slate-900">
          {t("unavailableTitle")}
        </h1>
        <p className="mt-2 text-sm font-bold text-slate-600">{t("unavailableBody")}</p>
        <Link
          href="/learner"
          className="mt-5 inline-block min-h-12 rounded-full bg-gradient-to-r from-violet-600 to-violet-700 px-6 py-2.5 text-sm font-extrabold text-white shadow-2xl shadow-none-900/40"
        >
          {t("backToday")}
        </Link>
      </section>
    );
  }

  const alreadyAnswered = check.answered && phase.step === "question";
  const rawSubject = check.tutor.subjectKey ?? subjectKeyForTutor(check.tutor.id) ?? check.tutor.subjectLabel;
  const subjectLabel = rawSubject ? subjectDisplayName(rawSubject, tSubject) : "";

  return (
    <section className="mx-auto max-w-2xl">
      <Link href="/learner" className="text-sm font-extrabold text-violet-600">
        ← {t("backToday")}
      </Link>
      <div className="mt-3 rounded-3xl border border-slate-100 bg-white p-7 shadow-none">
        <header className="mb-4 flex items-center gap-3">
          <span
            aria-hidden
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-subtle bg-surface text-ink"
          >
            <SubjectIcon subjectKey={rawSubject} tutorId={check.tutor.id} className="h-5 w-5" />
          </span>
          <div className="flex-1">
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-amber-700">
              {t("kicker")}
              {subjectLabel ? " · " + subjectLabel : ""}
            </p>
            <p className="text-xs font-bold text-slate-600">
              {t("learnedAgo", { days: check.delayDays, minutes: check.estMinutes })}
            </p>
          </div>
          {phase.step === "queued" ? <StateChip tone="early">{t("queued")}</StateChip> : null}
        </header>

        {alreadyAnswered ? (
          <AnsweredPanel outcome={check.outcome ?? null} />
        ) : phase.step === "question" ? (
          <>
            <h1 className="font-heading text-xl font-semibold leading-snug text-slate-900">
              {check.prompt}
            </h1>
            <p className="mb-4 mt-2 text-sm font-bold text-slate-600">{t("noRush")}</p>
            <div className="flex flex-col gap-2.5" role="group" aria-label={check.prompt}>
              {check.choices.map((choice, idx) => (
                <button
                  key={choice.id}
                  type="button"
                  data-testid={"review-choice-" + idx}
                  disabled={phase.submitting}
                  onClick={() => respond(choice.id, phase.attempt)}
                  className="flex min-h-[52px] items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 text-left text-base font-extrabold text-slate-900 hover:border-violet-200 hover:bg-violet-50/30 focus-visible:ring-[3px] focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  <span aria-hidden className="h-6 w-6 shrink-0 rounded-full border-2 border-slate-300" />
                  {choice.emoji ? <span aria-hidden>{choice.emoji}</span> : null}
                  {choice.label}
                </button>
              ))}
            </div>
            <div className="mt-4 flex gap-2 text-xs">
              <span className="flex-1" />
              <Link href="/learner" className="self-center font-extrabold text-slate-600">
                {t("skip")}
              </Link>
            </div>
          </>
        ) : phase.step === "queued" ? (
          <div data-testid="review-queued">
            <div className="rounded-2xl bg-amber-50 p-5 text-amber-900">
              <h2 className="font-heading text-xl font-semibold">{t("queuedTitle")}</h2>
              <p className="mt-1.5 text-sm font-bold leading-relaxed">{t("queuedBody")}</p>
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => respond(phase.choiceId, phase.attempt)}
                className="min-h-12 rounded-full bg-gradient-to-r from-violet-600 to-violet-700 px-6 text-sm font-extrabold text-white shadow-2xl shadow-none-900/40"
              >
                {t("queuedRetry")}
              </button>
              <Link
                href="/learner"
                className="min-h-12 rounded-full border border-slate-200 bg-white px-6 py-2.5 text-sm font-extrabold text-slate-600"
              >
                {t("backToday")}
              </Link>
            </div>
          </div>
        ) : (
          <ResultPanel
            result={phase.outcome}
            days={check.delayDays}
            onRetry={
              phase.outcome.outcome === "restored" && phase.outcome.attempt < 2
                ? () => setPhase({ step: "question", attempt: 2, submitting: false })
                : null
            }
          />
        )}
      </div>
      <p className="mt-3 text-center text-xs font-bold text-slate-600">{t("footer")}</p>
    </section>
  );
}

function AnsweredPanel({ outcome }: { outcome: ReviewOutcome | null }) {
  const t = useTranslations("learner.review");
  return (
    <div data-testid="review-answered">
      <div className="rounded-2xl bg-slate-50 p-5 text-slate-800">
        <h2 className="font-heading text-xl font-semibold">{t("answeredTitle")}</h2>
        <p className="mt-1.5 text-sm font-bold leading-relaxed">{t("answeredBody")}</p>
      </div>
      {outcome ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <StateChip
            tone={outcome === "remembered" ? "positive" : outcome === "almost" ? "early" : "brand"}
          >
            {t(CHIP_KEY[outcome])}
          </StateChip>
        </div>
      ) : null}
      <div className="mt-5">
        <Link
          href="/learner"
          className="inline-block min-h-12 rounded-full bg-gradient-to-r from-violet-600 to-violet-700 px-6 py-2.5 text-sm font-extrabold text-white shadow-2xl shadow-none-900/40"
        >
          {t("backToday")}
        </Link>
      </div>
    </div>
  );
}

function ResultPanel({
  result,
  days,
  onRetry,
}: {
  result: ReviewOutcomeVM;
  days: number;
  onRetry: (() => void) | null;
}) {
  const t = useTranslations("learner.review");
  const { outcome, nextReviewDays, supportBody } = result;
  const tone =
    outcome === "remembered"
      ? "bg-emerald-50 text-emerald-900"
      : outcome === "almost"
        ? "bg-amber-50 text-amber-900"
        : "bg-violet-50 text-violet-950";
  const next = t(nextReviewLabelKey(nextReviewDays));
  return (
    <div data-testid={"review-result-" + outcome}>
      <div className={"rounded-2xl p-5 " + tone}>
        <h2 className="font-heading text-xl font-semibold">{t(outcome + "Title")}</h2>
        <p className="mt-1.5 text-sm font-bold leading-relaxed">
          {t(outcome + "Body", { days, next })}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <StateChip
          tone={outcome === "remembered" ? "positive" : outcome === "almost" ? "early" : "brand"}
        >
          {t(CHIP_KEY[outcome])}
        </StateChip>
        <StateChip tone="unknown">{t("chipNext", { next })}</StateChip>
      </div>
      {outcome !== "remembered" && supportBody ? (
        <div className="mt-3 rounded-2xl bg-violet-50/60 p-4">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-violet-600">
            {t("supportKicker")}
          </p>
          <p className="mt-1 text-sm font-semibold leading-relaxed text-slate-700">{supportBody}</p>
        </div>
      ) : null}
      <div className="mt-5 flex gap-2.5">
        <Link
          href="/learner"
          className="min-h-12 rounded-full bg-gradient-to-r from-violet-600 to-violet-700 px-6 py-2.5 text-sm font-extrabold text-white shadow-2xl shadow-none-900/40"
        >
          {t("backToday")}
        </Link>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="min-h-12 rounded-full border border-slate-200 bg-white px-6 text-sm font-extrabold text-slate-600"
          >
            {t("tryAgain")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
