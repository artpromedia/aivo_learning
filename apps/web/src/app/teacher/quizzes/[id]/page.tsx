"use client";

// English copy is source-of-truth here; lift to next-intl keys when teacher copy is translated.
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Plus, Trash2, Check, Copy, Link2 } from "lucide-react";
import type { QuizQuestion, QuizQuestionType } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useTranslations } from "next-intl";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { masteryColor } from "@/lib/grade";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const TYPE_LABEL: Record<QuizQuestionType, string> = {
  multiple_choice: "Multiple choice",
  true_false: "True / False",
  short_answer: "Short answer",
};

export default function QuizBuilderPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { toast } = useToast();
  const tc = useTranslations("common");
  const quiz = useResult(() => api.getQuiz(id), [id]);
  const results = useResult(() => api.getQuizResults(id), [id]);

  const data = quiz.data;
  const questions = data?.questions ?? [];
  const status = data?.quiz.status ?? "draft";

  const togglePublish = async () => {
    const next = status === "published" ? "draft" : "published";
    if (next === "published" && questions.length === 0) { toast("Add at least one question before publishing", { tone: "error" }); return; }
    const r = await api.updateQuiz(id, { status: next });
    if (r.status === "success") quiz.reload(); else toast("Couldn’t update the quiz", { tone: "error" });
  };
  const removeQuestion = async (qid: string) => {
    const r = await api.deleteQuizQuestion(id, qid);
    if (r.status === "success") quiz.reload(); else toast("Couldn’t delete", { tone: "error" });
  };

  return (
    <div>
      <Link href="/teacher/quizzes" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-extrabold text-primary hover:underline"><ArrowLeft className="size-4" aria-hidden /> All quizzes</Link>

      {quiz.status === "loading" && <Loading label={tc("states.loading")} />}
      {quiz.status === "error" && (
        <ErrorState title={tc("states.errorTitle")} onRetry={quiz.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      )}
      {quiz.status === "success" && !data && (
        <EmptyState title={tc("states.notFoundTitle")} body={tc("states.notFoundBody")} variant="compact" />
      )}
      {quiz.status === "success" && data && (
        <>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-heading text-[28px] font-bold text-ink">{data.quiz.title}</h1>
              <p className="mt-1 text-[14px] text-muted">{data.quiz.subject ? `${data.quiz.subject} · ` : ""}{questions.length} questions</p>
            </div>
            <button type="button" onClick={togglePublish} className={cn("shrink-0 rounded-xl px-4 py-2.5 text-[13.5px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary", status === "published" ? "border border-subtle bg-card text-muted-strong hover:bg-surface" : "bg-gradient-primary text-white shadow-purple")}>
              {status === "published" ? "Unpublish" : "Publish"}
            </button>
          </div>

          {status === "published" && <ShareCard quizId={id} />}

          <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            {/* questions */}
            <div className="flex flex-col gap-2.5">
              {questions.length === 0 && <p className="rounded-[14px] border border-dashed border-default bg-surface/40 px-4 py-6 text-center text-[13.5px] text-muted">No questions yet — add one on the right.</p>}
              {questions.map((q, i) => (
                <div key={q.id} className="rounded-[14px] border border-default bg-card p-4">
                  <div className="flex items-start gap-3">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-[12px] font-extrabold text-primary">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-extrabold text-ink">{q.prompt}</div>
                      <div className="mt-0.5 text-xs text-muted">{TYPE_LABEL[q.type]} · {q.points} pt{q.points === 1 ? "" : "s"}</div>
                      {q.type === "multiple_choice" && (q.options?.length ?? 0) > 0 && (
                        <div className="mt-2 flex flex-col gap-1">
                          {q.options!.map((opt) => (
                            <div key={opt} className={cn("flex items-center gap-1.5 text-[13px]", opt === q.correctAnswer ? "font-extrabold text-emerald-600" : "text-muted-strong")}>
                              {opt === q.correctAnswer && <Check className="size-3.5" aria-hidden />} {opt}
                            </div>
                          ))}
                        </div>
                      )}
                      {q.type !== "multiple_choice" && (
                        <div className="mt-1.5 text-[12.5px] font-bold text-emerald-600">Answer: {q.correctAnswer}</div>
                      )}
                    </div>
                    <button type="button" onClick={() => removeQuestion(q.id)} aria-label="Delete question" className="shrink-0 text-muted-faint hover:text-error"><Trash2 className="size-4" aria-hidden /></button>
                  </div>
                </div>
              ))}

              {/* results */}
              {(results.data?.length ?? 0) > 0 && (
                <div className="mt-4 rounded-[16px] border border-default bg-card p-[18px]">
                  <div className="mb-3 font-heading text-base font-bold text-ink">Results</div>
                  <div className="flex flex-col gap-2">
                    {results.data!.map((r) => (
                      <div key={r.id} className="flex items-center gap-3 rounded-[11px] border border-subtle px-3.5 py-2.5">
                        <span className="flex-1 truncate text-[13.5px] font-extrabold text-ink">{r.name}</span>
                        <span className="text-[12.5px] text-muted">{r.score}/{r.maxScore}</span>
                        <span className="w-12 text-right text-[13.5px] font-extrabold" style={{ color: masteryColor(r.pctCorrect) }}>{r.pctCorrect}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* add question */}
            <AddQuestion quizId={id} onAdded={() => quiz.reload()} />
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Post-publish share affordance. Copy stays honest: publishing makes the quiz
 * VISIBLE on linked learners' /learner/quizzes page — nothing is "sent".
 * i18n-pending (this page is English source-of-truth until teacher copy is
 * translated): teacher.quizzes.shareTitle / shareBody / copyLink / copied /
 * copyFailed.
 */
function ShareCard({ quizId }: { quizId: string }) {
  const { toast } = useToast();
  const path = `/quiz/${quizId}`;
  const copy = async () => {
    const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied");
    } catch {
      toast("Couldn’t copy the link — you can select and copy it manually", { tone: "error" });
    }
  };
  return (
    <div className="mt-4 rounded-[14px] border border-emerald-200 bg-emerald-50/50 p-4">
      <div className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-emerald-700">
        <Link2 className="size-4" aria-hidden /> Published — students can take this quiz
      </div>
      <p className="mt-1 text-[13px] text-muted">
        It now appears on your linked students’ Quizzes page. You can also share the take-quiz link directly:
      </p>
      <div className="mt-2 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-[10px] border border-subtle bg-card px-3 py-2 text-[12.5px] font-bold text-ink">{path}</code>
        <button
          type="button"
          onClick={copy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-subtle bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Copy className="size-3.5" aria-hidden /> Copy link
        </button>
      </div>
    </div>
  );
}

function AddQuestion({ quizId, onAdded }: { quizId: string; onAdded: () => void }) {
  const { toast } = useToast();
  const [type, setType] = React.useState<QuizQuestionType>("multiple_choice");
  const [prompt, setPrompt] = React.useState("");
  const [options, setOptions] = React.useState<string[]>(["", ""]);
  const [correctIdx, setCorrectIdx] = React.useState(0);
  const [tfAnswer, setTfAnswer] = React.useState("true");
  const [saAnswer, setSaAnswer] = React.useState("");
  const [points, setPoints] = React.useState("1");
  const [saving, setSaving] = React.useState(false);

  const reset = () => { setPrompt(""); setOptions(["", ""]); setCorrectIdx(0); setTfAnswer("true"); setSaAnswer(""); setPoints("1"); };

  const add = async () => {
    if (!prompt.trim()) { toast("Enter a question prompt", { tone: "error" }); return; }
    let correctAnswer = "";
    let opts: string[] | undefined;
    if (type === "multiple_choice") {
      opts = options.map((o) => o.trim()).filter(Boolean);
      if (opts.length < 2) { toast("Add at least two options", { tone: "error" }); return; }
      correctAnswer = options[correctIdx]?.trim() ?? "";
      if (!correctAnswer) { toast("Pick the correct option", { tone: "error" }); return; }
    } else if (type === "true_false") {
      correctAnswer = tfAnswer;
    } else {
      correctAnswer = saAnswer.trim();
      if (!correctAnswer) { toast("Enter the expected answer", { tone: "error" }); return; }
    }
    setSaving(true);
    const r = await api.addQuizQuestion(quizId, { type, prompt: prompt.trim(), options: opts, correctAnswer, points: Number(points) || 1 });
    setSaving(false);
    if (r.status === "success") { reset(); onAdded(); } else toast("Couldn’t add the question", { tone: "error" });
  };

  return (
    <div className="rounded-[18px] border border-default bg-card p-[18px] shadow-card">
      <div className="mb-3 font-heading text-base font-bold text-ink">Add a question</div>
      <div className="flex flex-col gap-3">
        <div>
          <Label htmlFor="qq-type">Type</Label>
          <select id="qq-type" value={type} onChange={(e) => setType(e.target.value as QuizQuestionType)} className="h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3.5 text-[15px] font-semibold text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/15">
            <option value="multiple_choice">Multiple choice</option>
            <option value="true_false">True / False</option>
            <option value="short_answer">Short answer</option>
          </select>
        </div>
        <div><Label htmlFor="qq-prompt">Question</Label><Input id="qq-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="What is…?" /></div>

        {type === "multiple_choice" && (
          <div>
            <Label>Options (select the correct one)</Label>
            <div className="flex flex-col gap-2">
              {options.map((opt, i) => (
                <div key={i} className="flex items-center gap-2">
                  <button type="button" onClick={() => setCorrectIdx(i)} aria-label="Mark correct" className={cn("grid size-7 shrink-0 place-items-center rounded-full border", correctIdx === i ? "border-emerald-500 bg-emerald-500 text-white" : "border-default text-transparent")}><Check className="size-4" aria-hidden /></button>
                  <Input value={opt} onChange={(e) => setOptions((o) => o.map((v, j) => (j === i ? e.target.value : v)))} placeholder={`Option ${i + 1}`} />
                  {options.length > 2 && <button type="button" onClick={() => { setOptions((o) => o.filter((_, j) => j !== i)); if (correctIdx >= i) setCorrectIdx(Math.max(0, correctIdx - 1)); }} aria-label="Remove option" className="text-muted-faint hover:text-error"><Trash2 className="size-4" aria-hidden /></button>}
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setOptions((o) => [...o, ""])} className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-primary"><Plus className="size-3.5" aria-hidden /> Add option</button>
          </div>
        )}
        {type === "true_false" && (
          <div>
            <Label htmlFor="qq-tf">Correct answer</Label>
            <select id="qq-tf" value={tfAnswer} onChange={(e) => setTfAnswer(e.target.value)} className="h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3.5 text-[15px] font-semibold text-ink outline-none focus:border-primary">
              <option value="true">True</option>
              <option value="false">False</option>
            </select>
          </div>
        )}
        {type === "short_answer" && (
          <div><Label htmlFor="qq-sa">Expected answer</Label><Input id="qq-sa" value={saAnswer} onChange={(e) => setSaAnswer(e.target.value)} placeholder="water | h2o" /><p className="mt-1 text-[11.5px] text-muted-faint">Separate acceptable answers with “|”. Matching is case-insensitive.</p></div>
        )}

        <div className="flex items-end gap-2">
          <div className="w-24"><Label htmlFor="qq-pts">Points</Label><Input id="qq-pts" type="number" value={points} onChange={(e) => setPoints(e.target.value)} /></div>
          <button type="button" onClick={add} disabled={saving} className="mb-px flex-1 rounded-xl bg-gradient-primary px-4 py-3 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{saving ? "Adding…" : "Add question"}</button>
        </div>
      </div>
    </div>
  );
}
