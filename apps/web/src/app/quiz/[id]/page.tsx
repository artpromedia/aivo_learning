"use client";

// Learner-facing take-quiz surface. English copy is source-of-truth.
// The learner is resolved server-side: submitQuiz sends answers only, and
// family-svc derives the learner from the LEARNER session token (claims.sub)
// — nothing here names or hardcodes a learner id.
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Check, X } from "lucide-react";
import type { QuizSubmissionResult } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { masteryColor } from "@/lib/grade";
import { Input } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

export default function TakeQuizPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { toast } = useToast();
  const quiz = useResult(() => api.getQuizForTaking(id), [id]);
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [result, setResult] = React.useState<QuizSubmissionResult | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const data = quiz.data;
  const questions = data?.questions ?? [];

  const submit = async () => {
    setSubmitting(true);
    const payload = questions.map((q) => ({ questionId: q.id, response: answers[q.id] ?? null }));
    const r = await api.submitQuiz(id, { answers: payload });
    setSubmitting(false);
    if (r.status === "success" && r.data) setResult(r.data);
    else toast("Couldn’t submit — please try again", { tone: "error" });
  };

  const resultById = new Map((result?.results ?? []).map((x) => [x.questionId, x]));

  return (
    <div className="mx-auto max-w-[680px] px-5 py-8" data-testid="quiz-take-root" data-record={id}>
      {quiz.status === "loading" && <Loading label="Loading…" />}
      {quiz.status === "error" && (
        <div data-testid="quiz-take-notfound">
          <ErrorState title="Quiz unavailable" onRetry={quiz.reload} retryLabel="Try again" />
        </div>
      )}
      {quiz.status === "success" && data && (
        <>
          <h1 className="font-heading text-[28px] font-bold text-ink">{data.quiz.title}</h1>
          {data.quiz.description && <p className="mt-1 text-[15px] text-muted">{data.quiz.description}</p>}

          {result && (
            <div className="mt-4 rounded-[16px] border border-default bg-card p-5 text-center shadow-card">
              <div className="text-[13px] font-extrabold uppercase tracking-wide text-muted-faint">Your score</div>
              <div className="mt-1 font-heading text-[40px] font-bold" style={{ color: masteryColor(result.pctCorrect) }}>{result.pctCorrect}%</div>
              <div className="text-[14px] text-muted">{result.score} / {result.maxScore} points</div>
              <Link href="/learner/quizzes" className="mt-3 inline-block rounded-pill bg-gradient-primary px-5 py-2.5 text-sm font-extrabold text-white shadow-purple">
                Back to my quizzes
              </Link>
            </div>
          )}

          <div className="mt-5 flex flex-col gap-3.5">
            {questions.map((q, i) => {
              const verdict = resultById.get(q.id);
              return (
                <div key={q.id} className={cn("rounded-[16px] border bg-card p-5", verdict ? (verdict.isCorrect ? "border-emerald-300" : "border-red-300") : "border-default")}>
                  <div className="flex items-start gap-2">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-[12px] font-extrabold text-primary">{i + 1}</span>
                    <div className="flex-1 text-[15px] font-extrabold text-ink">{q.prompt}</div>
                    {verdict && (verdict.isCorrect ? <Check className="size-5 text-emerald-500" aria-hidden /> : <X className="size-5 text-error" aria-hidden />)}
                  </div>
                  <div className="mt-3 pl-8">
                    {q.type === "multiple_choice" && (
                      <div className="flex flex-col gap-2">
                        {(q.options ?? []).map((opt) => (
                          <label key={opt} className={cn("flex cursor-pointer items-center gap-2.5 rounded-[11px] border px-3.5 py-2.5 text-[14px]", answers[q.id] === opt ? "border-primary bg-primary/5 font-extrabold text-ink" : "border-subtle text-muted-strong")}>
                            <input type="radio" name={q.id} value={opt} checked={answers[q.id] === opt} disabled={!!result} onChange={() => setAnswers((a) => ({ ...a, [q.id]: opt }))} className="accent-primary" />
                            {opt}
                          </label>
                        ))}
                      </div>
                    )}
                    {q.type === "true_false" && (
                      <div className="flex gap-2">
                        {["true", "false"].map((v) => (
                          <label key={v} className={cn("flex cursor-pointer items-center gap-2 rounded-[11px] border px-4 py-2.5 text-[14px] capitalize", answers[q.id] === v ? "border-primary bg-primary/5 font-extrabold text-ink" : "border-subtle text-muted-strong")}>
                            <input type="radio" name={q.id} value={v} checked={answers[q.id] === v} disabled={!!result} onChange={() => setAnswers((a) => ({ ...a, [q.id]: v }))} className="accent-primary" /> {v}
                          </label>
                        ))}
                      </div>
                    )}
                    {q.type === "short_answer" && (
                      <Input value={answers[q.id] ?? ""} disabled={!!result} onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))} placeholder="Your answer" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {!result && questions.length > 0 && (
            <button type="button" data-testid="quiz-take-submit" onClick={submit} disabled={submitting} className="mt-5 h-[52px] w-full rounded-[14px] bg-gradient-primary font-heading text-[16px] font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              {submitting ? "Submitting…" : "Submit quiz"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
