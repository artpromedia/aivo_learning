"use client";

/**
 * Per-session review — one completed adaptive-lesson session, for parents.
 * Design: AIVO Parent Educator Review spec §1.
 *
 * The shared LessonShellSummaryCard (the same one-payload card every adult
 * surface renders) is the centerpiece; below it a provenance block lists
 * ONLY fields the SessionSummary payload actually carries — tutor, lesson,
 * date, active supports, tutor observations, and the explainer outcome when
 * present — plus the honest content-source label when the payload carries
 * persisted provenance (lib/lesson/source-label; never provider names,
 * never guessed). Absent fields render nothing.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft } from "lucide-react";
import type { SessionSummary } from "@aivo/lesson-shell/client";
import { getLessonShellSummary } from "@/lib/api/lesson-shell";
import { readContentProvenance } from "@/lib/lesson/source-label";
import { SourceLabel } from "@/components/lesson/SourceLabel";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { LessonShellSummaryCard } from "@/components/parent/views/LessonShellSummaryCard";
import {
  EvidencePanel,
  IndependentVsSupportedPanel,
  ProvenancePanel,
  ScaffoldsPanel,
  TutorActionsTimeline,
} from "@/components/parent/SessionReviewPanels";

const NOT_FOUND_CODES = new Set(["NOT_FOUND", "SVC_404"]);

function explainerOutcomeKey(outcome: SessionSummary["explainerOutcome"]): string {
  switch (outcome) {
    case "watched":
      return "explainerWatched";
    case "partial":
      return "explainerPartial";
    case "skipped":
      return "explainerSkipped";
    case "fallback":
      return "explainerFallback";
    case "unavailable":
      return "explainerUnavailable";
    default:
      return "explainerOffered";
  }
}

export function SessionReviewClient({
  learnerId,
  sessionId,
}: {
  learnerId: string;
  sessionId: string;
}) {
  const t = useTranslations("parent.sessionReview");
  const ts = useTranslations("parent.lessonSummary");
  const tc = useTranslations("common");

  const row = useResult(
    () => getLessonShellSummary(sessionId),
    [sessionId],
    { enabled: Boolean(sessionId), identity: sessionId },
  );

  const back = (
    <Link
      href="/parent/sessions"
      data-testid="session-review-back"
      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-extrabold text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
    >
      <ChevronLeft className="size-4" aria-hidden /> {t("back")}
    </Link>
  );

  if (row.status === "loading") {
    return (
      <div>
        {back}
        <div className="mt-4">
          <Loading label={tc("states.loading")} />
        </div>
      </div>
    );
  }

  if (row.status === "error" && NOT_FOUND_CODES.has(row.error?.code ?? "")) {
    return (
      <div data-testid="session-review-root">
        {back}
        <div className="mt-4" data-testid="session-review-not-found">
          <EmptyState variant="compact" title={t("notFoundTitle")} body={t("notFoundBody")} />
        </div>
      </div>
    );
  }

  if (row.status === "error" || !row.data?.summary) {
    return (
      <div data-testid="session-review-root">
        {back}
        <div className="mt-4">
          <ErrorState
            title={t("errorTitle")}
            onRetry={row.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        </div>
      </div>
    );
  }

  const summary = row.data.summary;
  const provenance = readContentProvenance(summary as unknown as Record<string, unknown>);
  const dateMs = Date.parse(summary.date);
  const dateText = Number.isFinite(dateMs) ? new Date(dateMs).toLocaleDateString() : summary.date;

  return (
    <div className="mx-auto max-w-4xl" data-testid="session-review-root" data-learner={learnerId}>
      {back}
      <header className="mb-6 mt-3 border-b border-default pb-5">
        <h1 className="font-heading text-3xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t("purpose")}</p>
      </header>

      <div className="mt-4">
        <div data-testid="session-review-completed">
          <LessonShellSummaryCard summary={summary} />
        </div>
      </div>

      {/* Provenance block — real payload fields only. */}
      <section className="mt-4 rounded-card border border-subtle bg-card p-5 shadow-none" aria-label={t("aboutTitle")}>
        <h2 className="font-heading text-base font-bold text-ink">{t("aboutTitle")}</h2>
        <dl className="mt-3 flex flex-col gap-2.5">
          <div className="flex justify-between gap-4 border-b border-subtle pb-2.5">
            <dt className="text-sm font-bold text-muted">{t("fieldTutor")}</dt>
            <dd className="text-right text-sm font-extrabold text-ink">{summary.tutorName}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-subtle pb-2.5">
            <dt className="text-sm font-bold text-muted">{t("fieldLesson")}</dt>
            <dd className="text-right text-sm font-extrabold text-ink">{summary.lesson}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-subtle pb-2.5">
            <dt className="text-sm font-bold text-muted">{t("fieldDate")}</dt>
            <dd className="text-right text-sm font-extrabold text-ink">{dateText}</dd>
          </div>
          {(summary.supportsActive ?? []).length > 0 && (
            <div className="flex justify-between gap-4 border-b border-subtle pb-2.5">
              <dt className="text-sm font-bold text-muted">{t("fieldSupports")}</dt>
              <dd className="text-right text-sm font-semibold text-ink-2">
                {(summary.supportsActive ?? []).join(" · ")}
              </dd>
            </div>
          )}
          {(summary.flagsUsed ?? []).length > 0 && (
            <div className="flex flex-col gap-1 border-b border-subtle pb-2.5">
              <dt className="text-sm font-bold text-muted">{t("fieldNoticed")}</dt>
              <dd>
                <ul className="mt-0.5 flex flex-col gap-1">
                  {(summary.flagsUsed ?? []).map((flag) => (
                    <li key={flag} className="text-sm text-ink-2">
                      {flag}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
          {summary.explainerOffered && (
            <div className="flex justify-between gap-4 border-b border-subtle pb-2.5">
              <dt className="text-sm font-bold text-muted">{t("fieldExplainer")}</dt>
              <dd className="text-right text-sm font-semibold text-ink-2">
                {ts(explainerOutcomeKey(summary.explainerOutcome))}
              </dd>
            </div>
          )}
        </dl>
        {/* Honest content-source label — renders only from persisted
            provenance enums; absent provenance renders nothing at all. */}
        {provenance && (
          <div className="mt-3">
            <SourceLabel provenance={provenance} expanded />
          </div>
        )}
      </section>

      {/* Spec 4 panels — each renders ONLY from real data: summary fields the
          persist path could genuinely derive, and the tutor-svc decision /
          evidence ledgers (quiet when the agent surface isn't wired here). */}
      <ScaffoldsPanel summary={summary} />
      <IndependentVsSupportedPanel summary={summary} />
      <TutorActionsTimeline sessionId={sessionId} tutorName={summary.tutorName} />
      <EvidencePanel sessionId={sessionId} />
      <ProvenancePanel summary={summary} />
    </div>
  );
}
