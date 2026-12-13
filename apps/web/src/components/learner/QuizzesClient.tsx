"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, ArrowRight, Check, Medal, NotebookPen } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { masteryColor } from "@/lib/grade";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

/**
 * Learner "my quizzes" surface (design handoff D10, board 4c). Lists the
 * PUBLISHED quizzes family-svc scopes to THIS learner (ACCEPTED teacher link
 * or classroom enrollment) with the learner's own done/score state, never a
 * fabricated status. Each card links to the runner at /quiz/[id].
 *
 * Real status only, and no time pressure by default: a card says "New" or
 * "Done", and a score renders ONLY where the server really returned one. No
 * due date is shown, because quizzes carry none anywhere in the pipeline.
 */
export function QuizzesClient() {
  const t = useTranslations("learner.quizzes");
  const tc = useTranslations("common");
  const tt = useTranslations("tutors");
  const quizzes = useResult(() => api.listQuizzesForLearner(), []);
  // Wire subjects are enum-ish keys ("math"), not learner copy: they render
  // through the catalog, and an unmapped one renders as it arrived rather
  // than as a guess.
  const subjectLabel = (subject: string | null | undefined): string | null => {
    if (!subject) return null;
    const key = `subjects.${subject}`;
    return tt.has(key as never) ? tt(key as never) : subject;
  };

  return (
    <div className="mx-auto max-w-[1040px] px-4 pb-16 pt-6 sm:px-6" data-testid="quiz-list-root">
      <div className="mb-5 flex items-center gap-3.5">
        <Link href="/learner" className="flex items-center gap-1.5 rounded-input border border-subtle bg-white px-[18px] py-2.5 text-sm font-bold text-primary">
          <ChevronLeft className="size-4" aria-hidden /> {t("back")}
        </Link>
        <div className="hidden items-center gap-3 sm:flex">
          <img src="/assets/cloud-coach/icon.svg" alt="" className="h-12 w-auto" aria-hidden />
          <div className="rounded-[14px_14px_14px_2px] border border-subtle bg-white px-4 py-2.5 text-sm font-semibold text-muted">{t("coach")}</div>
        </div>
      </div>

      <header className="mb-6 border-b border-subtle pb-6">
        <h1 className="font-heading text-2xl font-semibold text-ink">{t("title")}</h1>
        <p className="mt-2 max-w-prose text-base text-muted">{t("intro")}</p>
      </header>

      {quizzes.status === "loading" && <Loading label={tc("states.loading")} />}
      {quizzes.status === "error" && (
        <ErrorState onRetry={quizzes.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      )}
      {quizzes.status === "success" && (quizzes.data?.length ?? 0) === 0 && (
        <div className="rounded-lg border border-subtle bg-white px-6 py-9 text-center">
          <NotebookPen className="mx-auto size-8" aria-hidden />
          <div className="mt-1.5 font-heading text-lg font-bold text-ink">{t("emptyTitle")}</div>
          <p className="mx-auto mt-1.5 max-w-sm text-sm font-semibold text-muted">{t("emptyBody")}</p>
        </div>
      )}
      {quizzes.status === "success" && (quizzes.data?.length ?? 0) > 0 && (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {quizzes.data!.map((q) => (
            <Link
              key={q.id}
              href={`/quiz/${q.id}`}
              className="flex min-h-[92px] items-center gap-4 rounded-lg border border-subtle bg-white p-5 shadow-none hover:border-primary-light focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <span className="grid size-[52px] shrink-0 place-items-center rounded-lg bg-primary/10" aria-hidden>
                {q.submitted ? <Medal className="size-7" /> : <NotebookPen className="size-7" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words font-heading text-lg font-semibold text-ink">{q.title}</span>
                <span className="mt-0.5 block text-xs font-bold text-muted">
                  {subjectLabel(q.subject) ? `${subjectLabel(q.subject)} · ` : ""}
                  {t("questions", { count: q.questionCount })}
                </span>
                <span className="mt-1.5 flex items-center gap-2">
                  {q.submitted ? (
                    <>
                      <span
                        className="inline-flex items-center gap-1 rounded-input px-2.5 py-1 text-xs font-extrabold"
                        style={{ background: "var(--learner-floor-bg, #ECFDF5)", color: "var(--learner-floor-fg, #065F46)" }}
                      >
                        <Check className="size-3" aria-hidden /> {t("done")}
                      </span>
                      {/* A score renders only where the server really has one. */}
                      {typeof q.pctCorrect === "number" && (
                        <span className="text-xs font-extrabold" style={{ color: masteryColor(q.pctCorrect) }}>
                          {t("score", { pct: q.pctCorrect })}
                        </span>
                      )}
                    </>
                  ) : (
                    <span
                      className="inline-flex items-center rounded-input px-2.5 py-1 text-xs font-extrabold"
                      style={{ background: "var(--brand-wash)", color: "var(--brand-600)" }}
                    >
                      {t("new")}
                    </span>
                  )}
                </span>
              </span>
              <span className={cn("grid size-[38px] shrink-0 place-items-center rounded-full", q.submitted ? "bg-surface" : "bg-primary shadow-none")}>
                <ArrowRight className={cn("size-[18px]", q.submitted ? "text-muted-strong" : "text-white")} aria-hidden />
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
