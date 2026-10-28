"use client";

/**
 * The quiz runner (design handoff D10, board 4d).
 *
 * What this surface promises, and what makes each promise real:
 *
 *  · NO TIME LIMIT, and it says so. There is no timer anywhere in this file,
 *    and the header states the fact rather than leaving the learner to guess
 *    whether a clock is running somewhere.
 *  · COME BACK TO THIS ONE. A flag is real state: it is saved with the
 *    answers through /api/quiz-sessions/[quizId], announced when it changes,
 *    and shown again in the review pass before anything is submitted.
 *  · A BREAK AND A WAY OUT. Break pauses nothing (there is nothing to pause)
 *    and loses nothing. "Finish later" saves and says so ONLY when the save
 *    really landed; a failed save says the answers are on this screen only.
 *  · NOTHING IS GRADED HERE. Submission stays the one-shot family-svc write
 *    that grades server-side. The local attempt row carries answers and
 *    flags, never a score, and it is marked submitted only after the real
 *    submission succeeded.
 *
 * The runner sits OUTSIDE the learner app shell, so the affordances the shell
 * would have provided (read aloud, break, a way back, the analytics
 * transport) are wired here rather than assumed.
 */

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check, ChevronLeft, ChevronRight, Flag, Volume2, X } from "lucide-react";
import type { QuizForTaking, QuizSubmissionResult } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { getQuizSession, saveQuizSession } from "@/lib/api/learner-home";
import { useResult } from "@/lib/api/useResult";
import {
  configureLearnerAnalytics,
  flushLearnerAnalytics,
  trackLearnerEvent,
  _resetLearnerAnalytics,
} from "@/lib/learner-analytics";
import { useSpeech } from "@/lib/useSpeech";
import { cn } from "@/lib/cn";
import { masteryColor } from "@/lib/grade";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { FOCUS_RING, PRIMARY_CTA_STYLE } from "@/components/learner/lesson-shell/identity";

type Question = QuizForTaking["questions"][number];
type SaveState = "idle" | "saving" | "saved" | "failed";
type View = "question" | "review" | "break" | "later";

export interface QuizRunnerClientProps {
  quizId: string;
  /** The signed-in learner, when this really is a learner session. */
  learnerId: string | null;
}

export function QuizRunnerClient({ quizId, learnerId }: QuizRunnerClientProps) {
  const t = useTranslations("learner.quizzes");
  const tr = useTranslations("learner.quizzes.runner");
  const tc = useTranslations("common");
  const { speak, supported: speechSupported } = useSpeech();

  const quiz = useResult(() => api.getQuizForTaking(quizId), [quizId]);
  // The in-flight attempt. Only a learner has one: an adult opening this route
  // is not taking the quiz, and the route says so rather than 403-ing at them.
  const attempt = useResult(
    () => (learnerId ? getQuizSession(quizId) : Promise.resolve({ status: "success" as const, data: { session: null } })),
    [quizId, learnerId],
  );

  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [flagged, setFlagged] = React.useState<string[]>([]);
  const [index, setIndex] = React.useState(0);
  const [view, setView] = React.useState<View>("question");
  const [restored, setRestored] = React.useState(false);
  const [resumed, setResumed] = React.useState(false);
  const [saveState, setSaveState] = React.useState<SaveState>("idle");
  const [announcement, setAnnouncement] = React.useState("");
  const [result, setResult] = React.useState<QuizSubmissionResult | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState(false);

  // The learner-analytics transport belongs to the learner client boundary,
  // and this route is its own boundary (no LearnerAppShell above it).
  React.useEffect(() => {
    configureLearnerAnalytics({ surface: "web" });
    return () => {
      void flushLearnerAnalytics();
      _resetLearnerAnalytics();
    };
  }, []);

  const data = quiz.data;
  const questions: Question[] = React.useMemo(() => data?.questions ?? [], [data]);

  /* ----------------------------- restore ---------------------------------- */
  // A reload lands back on the real attempt: the answers and the flags the
  // learner left. Nothing is restored from a guess; an absent row restores
  // nothing at all.
  React.useEffect(() => {
    if (restored || attempt.status === "loading") return;
    const session = attempt.status === "success" ? (attempt.data?.session ?? null) : null;
    if (session) {
      setAnswers(session.answers);
      setFlagged(session.flaggedQuestionIds);
      setResumed(
        Object.keys(session.answers).length > 0 || session.flaggedQuestionIds.length > 0,
      );
    }
    setRestored(true);
  }, [attempt.status, attempt.data, restored]);

  /* ------------------------------- save ----------------------------------- */
  const save = React.useCallback(
    async (
      next: { answers: Record<string, string>; flaggedQuestionIds: string[] },
      status?: "in_progress" | "submitted",
    ): Promise<boolean> => {
      if (!learnerId) return false;
      setSaveState("saving");
      const res = await saveQuizSession(quizId, { learnerId, ...next, status });
      const ok = res.status === "success";
      setSaveState(ok ? "saved" : "failed");
      return ok;
    },
    [learnerId, quizId],
  );

  // Answers save on a short delay so typing is not a write per keystroke.
  // The very first pass (before the restore lands) writes nothing: it would
  // overwrite a real attempt with an empty one.
  const pendingRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => {
    if (!restored || !learnerId || result) return;
    if (pendingRef.current) clearTimeout(pendingRef.current);
    pendingRef.current = setTimeout(() => {
      void save({ answers, flaggedQuestionIds: flagged });
    }, 600);
    return () => {
      if (pendingRef.current) clearTimeout(pendingRef.current);
    };
  }, [answers, flagged, restored, learnerId, result, save]);

  /* ------------------------------ actions --------------------------------- */
  const question: Question | undefined = questions[index];
  const answeredCount = questions.filter((q) => (answers[q.id] ?? "").trim() !== "").length;
  const unansweredCount = questions.length - answeredCount;

  const setAnswer = (questionId: string, value: string) => {
    setAnswers((a) => ({ ...a, [questionId]: value }));
  };

  const toggleFlag = (q: Question, position: number) => {
    const on = !flagged.includes(q.id);
    setFlagged((f) => (on ? [...f, q.id] : f.filter((id) => id !== q.id)));
    setAnnouncement(
      on
        ? tr("flagAnnounced", { n: position + 1 })
        : tr("unflagAnnounced", { n: position + 1 }),
    );
    trackLearnerEvent("quiz_flagged", { state: on ? "on" : "off" });
  };

  const submit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(false);
    const payload = questions.map((q) => ({ questionId: q.id, response: answers[q.id] ?? null }));
    const res = await api.submitQuiz(quizId, { answers: payload });
    setSubmitting(false);
    if (res.status === "success" && res.data) {
      setResult(res.data);
      setView("question");
      trackLearnerEvent("quiz_submitted", { count: questions.length });
      // The local attempt is finished. This records only that; the score and
      // the submission record belong to family-svc.
      void save({ answers, flaggedQuestionIds: flagged }, "submitted");
    } else {
      setSubmitError(true);
    }
  };

  const readAloud = () => {
    if (!question) return;
    speak(question.prompt);
  };

  const resultById = new Map((result?.results ?? []).map((x) => [x.questionId, x]));
  const flaggedSet = new Set(flagged);

  /* ------------------------------- render --------------------------------- */
  return (
    <div className="mx-auto max-w-[680px] px-5 py-8" data-testid="quiz-take-root" data-record={quizId}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link
          href="/learner/quizzes"
          className={cn("inline-flex items-center gap-1.5 rounded-pill border border-subtle bg-white px-4 py-2.5 text-[13px] font-extrabold text-primary", FOCUS_RING)}
        >
          <ChevronLeft className="size-4" aria-hidden /> {tr("backToList")}
        </Link>
      </div>

      {quiz.status === "loading" && <Loading label={tc("states.loading")} />}

      {quiz.status === "error" && (
        <div data-testid="quiz-take-notfound">
          <ErrorState
            title={tr("unavailableTitle")}
            body={tr("unavailableBody")}
            onRetry={quiz.reload}
            retryLabel={tc("actions.tryAgain")}
          />
        </div>
      )}

      {quiz.status === "success" && data && (
        <>
          <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="font-heading text-[22px] font-bold text-ink">{data.quiz.title}</h1>
            {/* Board 4d: the no-time-limit fact, stated, not implied. */}
            <span
              className="inline-flex items-center rounded-pill px-3 py-1 text-[11.5px] font-extrabold"
              style={{
                background: "var(--learner-floor-bg, #ECFDF5)",
                color: "var(--learner-floor-fg, #065F46)",
                border: "1px solid var(--learner-floor-border, #A7F3D0)",
              }}
              data-testid="quiz-no-time-limit"
            >
              {tr("noTimeLimit")}
            </span>
          </header>
          {data.quiz.description && (
            <p className="mt-1 text-[14px] text-muted">{data.quiz.description}</p>
          )}
          <p className="mt-1 text-[12.5px] font-semibold text-muted">{tr("noTimeLimitNote")}</p>

          {resumed && !result && (
            <p
              className="mt-3 rounded-[14px] px-3.5 py-2.5 text-[13px] font-bold"
              style={{ background: "var(--brand-wash, #F3EEFE)", color: "var(--brand-800, #5B21B6)" }}
              data-testid="quiz-resumed"
            >
              {tr("resumed")}
            </p>
          )}

          {/* State changes the learner cannot see happen are announced. */}
          <p aria-live="polite" className="sr-only" data-testid="quiz-announcer">
            {announcement}
          </p>

          {result && (
            <div className="mt-4 rounded-[16px] border border-default bg-card p-5 text-center shadow-card" data-testid="quiz-result">
              <div className="text-[13px] font-extrabold uppercase tracking-wide text-muted-faint">
                {tr("resultTitle")}
              </div>
              <div
                className="mt-1 font-heading text-[40px] font-bold"
                style={{ color: masteryColor(result.pctCorrect) }}
              >
                {t("score", { pct: result.pctCorrect })}
              </div>
              <div className="text-[14px] text-muted">
                {tr("resultPoints", { score: result.score, max: result.maxScore })}
              </div>
              <Link
                href="/learner/quizzes"
                className={cn("mt-3 inline-flex min-h-11 items-center rounded-pill px-5 font-heading text-[15px] font-semibold text-white", FOCUS_RING)}
                style={PRIMARY_CTA_STYLE}
              >
                {tr("backToList")}
              </Link>
            </div>
          )}

          {view === "break" && !result && (
            <section
              className="mt-5 rounded-[20px] bg-white px-6 py-8 text-center"
              style={{ border: "1px solid var(--learner-warm-card-border, #EFE8DF)" }}
              data-testid="quiz-break"
            >
              <h2 className="font-heading text-[20px] font-semibold text-ink">{tr("breakTitle")}</h2>
              <p className="mx-auto mt-2 max-w-sm text-[14px] font-semibold text-muted">{tr("breakBody")}</p>
              <button
                type="button"
                onClick={() => setView("question")}
                className={cn("mt-5 inline-flex min-h-12 items-center rounded-pill px-6 font-heading text-[15px] font-semibold text-white", FOCUS_RING)}
                style={PRIMARY_CTA_STYLE}
              >
                {tr("breakBack")}
              </button>
            </section>
          )}

          {view === "later" && !result && (
            <section
              className="mt-5 rounded-[20px] bg-white px-6 py-8 text-center"
              style={{ border: "1px solid var(--learner-warm-card-border, #EFE8DF)" }}
              data-testid="quiz-finish-later"
            >
              <h2 className="font-heading text-[20px] font-semibold text-ink">
                {saveState === "saved" ? tr("finishLaterTitle") : tr("unavailableTitle")}
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-[14px] font-semibold text-muted">
                {/* Never "saved" unless the write really landed. */}
                {saveState === "saved" ? tr("finishLaterBody") : tr("finishLaterUnsaved")}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Link
                  href="/learner/quizzes"
                  className={cn("inline-flex min-h-12 items-center rounded-pill px-6 font-heading text-[15px] font-semibold text-white", FOCUS_RING)}
                  style={PRIMARY_CTA_STYLE}
                >
                  {tr("backToList")}
                </Link>
                {saveState !== "saved" && (
                  <button
                    type="button"
                    onClick={() => void save({ answers, flaggedQuestionIds: flagged })}
                    className={cn("inline-flex min-h-12 items-center rounded-pill bg-white px-5 text-[13.5px] font-extrabold", FOCUS_RING)}
                    style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", color: "#5B4B8A" }}
                  >
                    {tr("saveRetry")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setView("question")}
                  className={cn("inline-flex min-h-12 items-center rounded-pill bg-white px-5 text-[13.5px] font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", color: "#5B4B8A" }}
                >
                  {tr("reviewGoBack")}
                </button>
              </div>
            </section>
          )}

          {/* The review pass: what is answered, what is not, and what the
              learner marked, before anything is sent. */}
          {view === "review" && !result && (
            <section className="mt-5" data-testid="quiz-review">
              <h2 className="font-heading text-[20px] font-semibold text-ink">{tr("reviewTitle")}</h2>
              <p className="mt-1 text-[13px] font-semibold text-muted">{tr("reviewBody")}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                <li className="rounded-pill bg-surface px-3 py-1.5 text-[12.5px] font-extrabold text-muted-strong">
                  {tr("reviewAnswered", { count: answeredCount })}
                </li>
                <li className="rounded-pill bg-surface px-3 py-1.5 text-[12.5px] font-extrabold text-muted-strong">
                  {tr("reviewUnanswered", { count: unansweredCount })}
                </li>
                <li className="rounded-pill bg-surface px-3 py-1.5 text-[12.5px] font-extrabold text-muted-strong">
                  {tr("reviewFlagged", { count: flagged.length })}
                </li>
              </ul>
              <ul className="mt-4 flex flex-col gap-2">
                {questions.map((q, i) => {
                  const answered = (answers[q.id] ?? "").trim() !== "";
                  return (
                    <li key={q.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setIndex(i);
                          setView("question");
                        }}
                        aria-label={tr("goToQuestion", { n: i + 1 })}
                        className={cn("flex w-full min-h-[56px] items-center gap-3 rounded-[14px] bg-white px-4 text-left", FOCUS_RING)}
                        style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)" }}
                        data-testid={`quiz-review-row-${i}`}
                      >
                        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-[12px] font-extrabold text-primary">
                          {i + 1}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-ink">{q.prompt}</span>
                        {flaggedSet.has(q.id) && (
                          <span
                            className="shrink-0 rounded-pill px-2.5 py-1 text-[11px] font-extrabold"
                            style={{ background: "var(--state-degraded-bg, #FFFBEB)", color: "var(--state-degraded-fg, #92400E)" }}
                          >
                            {tr("flagged")}
                          </span>
                        )}
                        {!answered && (
                          <span className="shrink-0 rounded-pill bg-surface px-2.5 py-1 text-[11px] font-extrabold text-muted-strong">
                            {tr("reviewUnanswered", { count: 1 })}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="quiz-take-submit"
                  onClick={() => void submit()}
                  disabled={submitting}
                  className={cn("inline-flex min-h-[52px] flex-1 items-center justify-center rounded-[14px] font-heading text-[16px] font-semibold text-white disabled:opacity-60", FOCUS_RING)}
                  style={PRIMARY_CTA_STYLE}
                >
                  {submitting ? t("sending") : t("submitQuiz")}
                </button>
                <button
                  type="button"
                  onClick={() => setView("question")}
                  className={cn("inline-flex min-h-[52px] items-center rounded-[14px] bg-white px-5 text-[13.5px] font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", color: "#5B4B8A" }}
                >
                  {tr("reviewGoBack")}
                </button>
              </div>
              {submitError && (
                <p aria-live="polite" className="mt-3 text-[13px] font-bold text-error" data-testid="quiz-submit-error">
                  {t("submitError")}
                </p>
              )}
            </section>
          )}

          {view === "question" && question && (
            <>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-extrabold uppercase tracking-[0.05em] text-muted-strong" data-testid="quiz-position">
                  {tr("questionOf", { n: index + 1, total: questions.length })}
                </span>
                {flaggedSet.has(question.id) && (
                  <span
                    className="inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-[11px] font-extrabold"
                    style={{ background: "var(--state-degraded-bg, #FFFBEB)", color: "var(--state-degraded-fg, #92400E)" }}
                    data-testid="quiz-flagged-chip"
                  >
                    <Flag className="size-3" aria-hidden /> {tr("flagged")}
                  </span>
                )}
                {!result && (
                  <>
                    <button
                      type="button"
                      onClick={() => setView("break")}
                      className={cn("ml-auto inline-flex min-h-11 items-center rounded-pill px-4 text-[12.5px] font-extrabold", FOCUS_RING)}
                      style={{ background: "var(--learner-warm-calm-bg, #EBF7F8)", border: "1.5px solid var(--learner-warm-calm-border, #BFE3E8)", color: "var(--learner-warm-calm-fg, #0E7490)" }}
                      data-testid="quiz-break-btn"
                    >
                      {tr("breakCta")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void save({ answers, flaggedQuestionIds: flagged });
                        setView("later");
                      }}
                      className={cn("inline-flex min-h-11 items-center rounded-pill bg-white px-4 text-[12.5px] font-extrabold", FOCUS_RING)}
                      style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", color: "#5B4B8A" }}
                      data-testid="quiz-finish-later-btn"
                    >
                      {tr("finishLater")}
                    </button>
                  </>
                )}
              </div>

              <QuestionCard
                question={question}
                index={index}
                answer={answers[question.id] ?? ""}
                onAnswer={(value) => setAnswer(question.id, value)}
                locked={!!result}
                verdict={resultById.get(question.id) ?? null}
                trueLabel={tr("trueLabel")}
                falseLabel={tr("falseLabel")}
                placeholder={t("answerPlaceholder")}
              />

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {speechSupported && (
                  <button
                    type="button"
                    onClick={readAloud}
                    className={cn("inline-flex min-h-12 items-center gap-2 rounded-pill bg-white px-4 text-[13px] font-extrabold", FOCUS_RING)}
                    style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", color: "#5B4B8A" }}
                    data-testid="quiz-read-aloud"
                  >
                    <Volume2 className="size-4" aria-hidden /> {tr("readAloud")}
                  </button>
                )}
                {!result && (
                  <button
                    type="button"
                    onClick={() => toggleFlag(question, index)}
                    aria-pressed={flaggedSet.has(question.id)}
                    className={cn("inline-flex min-h-12 items-center gap-2 rounded-pill px-4 text-[13px] font-extrabold", FOCUS_RING)}
                    style={
                      flaggedSet.has(question.id)
                        ? { background: "var(--state-degraded-bg, #FFFBEB)", border: "1.5px solid var(--state-degraded-fg, #92400E)", color: "var(--state-degraded-fg, #92400E)" }
                        : { background: "var(--card)", border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", color: "#5B4B8A" }
                    }
                    data-testid="quiz-flag-btn"
                  >
                    <Flag className="size-4" aria-hidden />
                    {flaggedSet.has(question.id) ? tr("unflag") : tr("flag")}
                  </button>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIndex((i) => Math.max(0, i - 1))}
                    disabled={index === 0}
                    className={cn("inline-flex min-h-12 items-center gap-1 rounded-pill bg-white px-4 text-[13px] font-extrabold disabled:opacity-40", FOCUS_RING)}
                    style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", color: "#5B4B8A" }}
                  >
                    <ChevronLeft className="size-4" aria-hidden /> {tr("prev")}
                  </button>
                  {index < questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))}
                      className={cn("inline-flex min-h-[52px] items-center gap-1 rounded-pill px-5 font-heading text-[15px] font-semibold text-white", FOCUS_RING)}
                      style={PRIMARY_CTA_STYLE}
                      data-testid="quiz-next"
                    >
                      {tr("next")} <ChevronRight className="size-4" aria-hidden />
                    </button>
                  ) : (
                    !result && (
                      <button
                        type="button"
                        onClick={() => setView("review")}
                        className={cn("inline-flex min-h-[52px] items-center rounded-pill px-5 font-heading text-[15px] font-semibold text-white", FOCUS_RING)}
                        style={PRIMARY_CTA_STYLE}
                        data-testid="quiz-review-btn"
                      >
                        {tr("reviewCta")}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Honest save state: only a landed write says "saved". */}
              {learnerId && !result && (
                <p className="mt-3 text-[12px] font-semibold text-muted" data-testid="quiz-save-state">
                  {saveState === "saved" ? tr("savedNote") : saveState === "failed" ? tr("notSavedNote") : ""}
                </p>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

/**
 * One question. Choices are ≥64px targets (board 4d) and every option keeps a
 * real label: the value the wire uses for true/false is not learner copy, so
 * it is rendered through the catalog.
 */
function QuestionCard({
  question,
  index,
  answer,
  onAnswer,
  locked,
  verdict,
  trueLabel,
  falseLabel,
  placeholder,
}: {
  question: Question;
  index: number;
  answer: string;
  onAnswer: (value: string) => void;
  locked: boolean;
  verdict: { isCorrect: boolean } | null;
  trueLabel: string;
  falseLabel: string;
  placeholder: string;
}) {
  const options: { value: string; label: string }[] =
    question.type === "true_false"
      ? [
          { value: "true", label: trueLabel },
          { value: "false", label: falseLabel },
        ]
      : (question.options ?? []).map((opt) => ({ value: opt, label: opt }));

  return (
    <div
      className={cn(
        "mt-3 rounded-[18px] bg-white p-5",
        verdict ? (verdict.isCorrect ? "border-2 border-emerald-300" : "border-2 border-slate-300") : "border border-default",
      )}
      data-testid={`quiz-question-${index}`}
    >
      <div className="flex items-start gap-2">
        <p className="flex-1 font-heading text-[20px] font-semibold text-ink">{question.prompt}</p>
        {verdict &&
          (verdict.isCorrect ? (
            <Check className="size-5 shrink-0 text-emerald-600" aria-hidden />
          ) : (
            <X className="size-5 shrink-0 text-muted-strong" aria-hidden />
          ))}
      </div>

      {options.length > 0 ? (
        <div role="radiogroup" aria-label={question.prompt} className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {options.map((opt) => {
            const selected = answer === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={locked}
                onClick={() => onAnswer(opt.value)}
                className={cn("flex min-h-[64px] items-center rounded-[14px] px-4 text-left font-heading text-[17px] font-semibold", FOCUS_RING)}
                style={
                  selected
                    ? { border: "2px solid var(--brand-600, #7C3AED)", background: "var(--brand-wash, #F3EEFE)", color: "var(--brand-800, #5B21B6)" }
                    : { border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", background: "var(--card)", color: "var(--learner-warm-ink, #1F1B16)" }
                }
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-4">
          <label htmlFor={`quiz-answer-${index}`} className="text-[12.5px] font-extrabold text-muted-strong">
            {placeholder}
          </label>
          <input
            id={`quiz-answer-${index}`}
            value={answer}
            disabled={locked}
            onChange={(e) => onAnswer(e.target.value)}
            placeholder={placeholder}
            className="mt-1 min-h-[64px] w-full rounded-[14px] border bg-white px-4 py-3 text-[15px] font-semibold text-ink outline-none placeholder:text-muted-faint focus-visible:border-primary"
            style={{ borderColor: "var(--learner-warm-control-border, #E4DCD2)" }}
          />
        </div>
      )}
    </div>
  );
}
