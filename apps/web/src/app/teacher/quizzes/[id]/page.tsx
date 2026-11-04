"use client";

import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { TEACHER_TEXT_LINK, teacherMasteryTone } from "@/components/teacher/ui/TeacherPage";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Plus, Trash2, Check, Copy, Link2, Pencil, Archive, ArchiveRestore } from "lucide-react";
import type { QuizQuestion, QuizQuestionType, TeacherQuiz } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useTranslations } from "next-intl";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { ConflictResolver, type ConflictField } from "@/components/shared/ConflictResolver";
import { useUnsavedGuard } from "@/components/hooks/useUnsavedGuard";
import { UnsavedGuardDialog } from "@/components/hooks/UnsavedGuardDialog";
import { QuizDeleteFlow, QUIZ_DELETED_BANNER_KEY } from "@/components/teacher/QuizDeleteFlow";

export default function QuizBuilderPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { toast } = useToast();
  const t = useTranslations("teacher.quizzes");
  const tc = useTranslations("common");
  const quiz = useResult(() => api.getQuiz(id), [id]);
  const results = useResult(() => api.getQuizResults(id), [id]);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [editingDetails, setEditingDetails] = React.useState(false);

  const data = quiz.data;
  const questions = data?.questions ?? [];
  const status = data?.quiz.status ?? "draft";

  const setStatus = async (next: "published" | "draft" | "archived") => {
    if (next === "published" && questions.length === 0) { toast(t("publishNeedsQuestion"), { tone: "error" }); return; }
    const r = await api.updateQuiz(id, { status: next }, data?.quiz.updatedAt ? { ifMatch: data.quiz.updatedAt } : undefined);
    if (r.status === "success") {
      quiz.reload();
    } else if (r.error?.code === "VERSION_CONFLICT" || r.error?.code === "STATE_CHANGED") {
      toast(t("changedOnServer"), { tone: "error" });
      quiz.reload();
    } else {
      toast(t("updateError"), { tone: "error" });
    }
  };
  const removeQuestion = async (qid: string) => {
    const r = await api.deleteQuizQuestion(id, qid);
    if (r.status === "success") quiz.reload(); else toast(t("questionDeleteError"), { tone: "error" });
  };
  const typeLabelFor = (type: QuizQuestionType): string =>
    type === "multiple_choice" ? t("typeMultipleChoice") : type === "true_false" ? t("typeTrueFalse") : t("typeShortAnswer");

  return (
    <TeacherSurface className="space-y-5">
      <Link href="/teacher/quizzes" className={`inline-flex min-h-[44px] items-center gap-1.5 text-sm ${TEACHER_TEXT_LINK}`}><ArrowLeft className="size-4" aria-hidden /> {t("backToList")}</Link>

      {quiz.status === "loading" && <Loading label={tc("states.loading")} />}
      {quiz.status === "error" && (
        <ErrorState title={tc("states.errorTitle")} onRetry={quiz.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      )}
      {quiz.status === "success" && !data && (
        <EmptyState title={tc("states.notFoundTitle")} body={tc("states.notFoundBody")} variant="compact" />
      )}
      {quiz.status === "success" && data && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-heading text-2xl font-bold text-ink">{data.quiz.title}</h1>
              <p className="mt-1 text-sm text-muted">
                {data.quiz.subject ? `${data.quiz.subject} · ` : ""}
                {t("questionCount", { count: questions.length })}
                {status === "archived" ? ` · ${t("statusArchived")}` : ""}
              </p>
            </div>
            {/* Action row (AC-01): every action visible to the owner; blocked
                actions explain themselves on activation, never silently disable. */}
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingDetails((e) => !e)}
                className="inline-flex items-center gap-1.5 rounded-sm border border-subtle bg-card px-3.5 py-2.5 text-sm font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
              >
                <Pencil className="size-4" aria-hidden /> {t("editDetails")}
              </button>
              <button
                type="button"
                onClick={() => void setStatus(status === "archived" ? "draft" : "archived")}
                className="inline-flex items-center gap-1.5 rounded-sm border border-subtle bg-card px-3.5 py-2.5 text-sm font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
              >
                {status === "archived" ? <ArchiveRestore className="size-4" aria-hidden /> : <Archive className="size-4" aria-hidden />}
                {status === "archived" ? t("unarchive") : t("archive")}
              </button>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-sm border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-extrabold text-journey-status-failure-fg hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
              >
                <Trash2 className="size-4" aria-hidden /> {t("delete")}
              </button>
              <button
                type="button"
                onClick={() => void setStatus(status === "published" ? "draft" : "published")}
                className={cn("rounded-sm px-4 py-2.5 text-sm font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action", status === "published" ? "border border-subtle bg-card text-muted-strong hover:bg-surface" : "bg-action text-action-fg")}
              >
                {status === "published" ? t("unpublish") : t("publish")}
              </button>
            </div>
          </div>

          {editingDetails && (
            <DetailsEditor
              quiz={data.quiz}
              onClose={() => setEditingDetails(false)}
              onSaved={() => { setEditingDetails(false); quiz.reload(); }}
            />
          )}

          {status === "published" && <ShareCard quizId={id} />}

          <div className="mt-5 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            {/* questions */}
            <div className="flex flex-col gap-2.5">
              {questions.length === 0 && <p className="rounded-lg border border-dashed border-default bg-surface/40 px-4 py-6 text-center text-sm text-muted">{t("noQuestions")}</p>}
              {questions.map((q, i) => (
                <div key={q.id} className="rounded-lg border border-default bg-card p-4">
                  <div className="flex items-start gap-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-sm border border-default bg-surface text-xs font-bold text-ink">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-ink">{q.prompt}</div>
                      <div className="mt-0.5 text-xs text-muted">{typeLabelFor(q.type)} · {t("pointsCount", { count: q.points })}</div>
                      {q.type === "multiple_choice" && (q.options?.length ?? 0) > 0 && (
                        <div className="mt-2 flex flex-col gap-1">
                          {q.options!.map((opt) => (
                            <div key={opt} className={cn("flex items-center gap-1.5 text-sm", opt === q.correctAnswer ? "font-extrabold text-journey-status-complete-fg" : "text-muted-strong")}>
                              {opt === q.correctAnswer && <Check className="size-3.5" aria-hidden />} {opt}
                            </div>
                          ))}
                        </div>
                      )}
                      {q.type !== "multiple_choice" && (
                        <div className="mt-1.5 text-xs font-bold text-journey-status-complete-fg">{t("answerLine", { answer: q.correctAnswer ?? "" })}</div>
                      )}
                    </div>
                    <button type="button" onClick={() => removeQuestion(q.id)} aria-label={t("deleteQuestionA11y")} className="shrink-0 text-muted-faint hover:text-error"><Trash2 className="size-4" aria-hidden /></button>
                  </div>
                </div>
              ))}

              {/* results */}
              {(results.data?.length ?? 0) > 0 && (
                <div className="mt-4 rounded-lg border border-default bg-card p-[18px]">
                  <div className="mb-3 font-heading text-base font-bold text-ink">{t("resultsTitle")}</div>
                  <div className="flex flex-col gap-2">
                    {results.data!.map((r) => (
                      <div key={r.id} className="flex items-center gap-3 rounded-md border border-subtle px-3.5 py-2.5">
                        <span className="flex-1 truncate text-sm font-extrabold text-ink">{r.name}</span>
                        <span className="text-xs text-muted">{r.score}/{r.maxScore}</span>
                        <span className={cn("w-12 text-right text-sm font-extrabold", teacherMasteryTone(r.pctCorrect))}>{r.pctCorrect}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* add question */}
            <AddQuestion quizId={id} onAdded={() => quiz.reload()} />
          </div>

          <QuizDeleteFlow
            quiz={{ id, title: data.quiz.title }}
            open={deleteOpen}
            onClose={() => setDeleteOpen(false)}
            onDeleted={() => {
              // Success exists ONLY here, inside the DELETE 200 (AC-05):
              // carry the banner to the list, then navigate.
              try { sessionStorage.setItem(QUIZ_DELETED_BANNER_KEY, data.quiz.title); } catch { /* nicety only */ }
              router.push("/teacher/quizzes");
            }}
            onStateRefreshed={() => quiz.reload()}
          />
        </>
      )}
    </TeacherSurface>
  );
}

/**
 * Inline title/subject editor (F1 "Edit details", mobile DetailsEditor
 * parity): If-Match on save, 412 → yours/theirs resolver, dirty guard on
 * cancel/route-away. The draft survives failures byte-identical.
 */
function DetailsEditor({ quiz, onClose, onSaved }: { quiz: TeacherQuiz; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("teacher.quizzes");
  const tc = useTranslations("common");
  const [title, setTitle] = React.useState(quiz.title);
  const [subject, setSubject] = React.useState(quiz.subject ?? "");
  const [version, setVersion] = React.useState(quiz.updatedAt);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [conflict, setConflict] = React.useState<{ theirs: TeacherQuiz; serverUpdatedAt?: string } | null>(null);
  const [applied, setApplied] = React.useState(false);
  const dirty = title.trim() !== quiz.title || subject.trim() !== (quiz.subject ?? "");
  const guard = useUnsavedGuard(dirty);

  const save = async (ifMatchOverride?: string) => {
    if (!title.trim()) { setError(t("titleRequired")); return; }
    setSaving(true);
    setError(null);
    const r = await api.updateQuiz(quiz.id, { title: title.trim(), subject: subject.trim() }, { ifMatch: ifMatchOverride ?? version });
    setSaving(false);
    if (r.status === "success") { onSaved(); return; }
    if (r.error?.code === "VERSION_CONFLICT") {
      const details = (r.error.details ?? {}) as { serverRecord?: { quiz?: TeacherQuiz }; serverUpdatedAt?: string };
      if (details.serverRecord?.quiz) {
        setConflict({ theirs: details.serverRecord.quiz, serverUpdatedAt: details.serverUpdatedAt });
        setApplied(false);
        return;
      }
    }
    setError(r.error?.message && r.error.message !== "version_conflict" ? r.error.message : t("updateError"));
  };

  const fields: ConflictField[] = [
    { key: "title", label: t("titleLabel") },
    { key: "subject", label: t("subjectLabel") },
  ];

  return (
    <div className="mt-4 rounded-lg border border-primary/40 bg-primary/5 p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <Label htmlFor="qd-title">{t("titleLabel")}</Label>
          <Input id="qd-title" value={title} disabled={saving} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="min-w-0 flex-1">
          <Label htmlFor="qd-subject">{t("subjectLabel")}</Label>
          <Input id="qd-subject" value={subject} disabled={saving} onChange={(e) => setSubject(e.target.value)} />
        </div>
        <button type="button" onClick={() => guard.request(onClose)} disabled={saving} className="mb-px rounded-sm border border-subtle bg-card px-4 py-2.5 text-sm font-extrabold text-muted-strong hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action">
          {tc("actions.cancel")}
        </button>
        <button type="button" onClick={() => void save()} disabled={saving} className="mb-px rounded-sm bg-gradient-primary px-4 py-2.5 text-sm font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action">
          {saving ? t("saving") : t("save")}
        </button>
      </div>
      {error && <p role="alert" aria-live="assertive" className="mt-2 text-xs font-bold text-red-600">{error}</p>}
      {conflict && (
        <ConflictResolver
          className="mt-3"
          fields={fields}
          yours={{ title: title.trim(), subject: subject.trim() }}
          theirs={{ title: conflict.theirs.title, subject: conflict.theirs.subject ?? "" }}
          serverUpdatedAt={conflict.serverUpdatedAt}
          pending={saving}
          onTakeTheirs={() => {
            setTitle(conflict.theirs.title);
            setSubject(conflict.theirs.subject ?? "");
            setVersion(conflict.serverUpdatedAt ?? conflict.theirs.updatedAt);
            setConflict(null);
          }}
          onApplyAnyway={() => {
            if (applied) return; // one explicit overwrite, never auto-retry
            setApplied(true);
            void save(conflict.serverUpdatedAt ?? conflict.theirs.updatedAt);
          }}
        />
      )}
      <UnsavedGuardDialog guard={guard} body={t("unsavedDetails")} />
    </div>
  );
}

/**
 * Post-publish share affordance. Copy stays honest: publishing makes the quiz
 * VISIBLE on linked learners' /learner/quizzes page — nothing is "sent".
 */
function ShareCard({ quizId }: { quizId: string }) {
  const t = useTranslations("teacher.quizzes");
  const { toast } = useToast();
  const path = `/quiz/${quizId}`;
  const copy = async () => {
    const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(url);
      toast(t("copied"));
    } catch {
      toast(t("copyFailed"), { tone: "error" });
    }
  };
  return (
    <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
      <div className="flex items-center gap-1.5 text-sm font-extrabold text-emerald-700">
        <Link2 className="size-4" aria-hidden /> {t("shareTitle")}
      </div>
      <p className="mt-1 text-sm text-muted">{t("shareBody")}</p>
      <div className="mt-2 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md border border-subtle bg-card px-3 py-2 text-xs font-bold text-ink">{path}</code>
        <button
          type="button"
          onClick={copy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-subtle bg-card px-3.5 py-2 text-xs font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          <Copy className="size-3.5" aria-hidden /> {t("copyLink")}
        </button>
      </div>
    </div>
  );
}

function AddQuestion({ quizId, onAdded }: { quizId: string; onAdded: () => void }) {
  const t = useTranslations("teacher.quizzes");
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
    if (!prompt.trim()) { toast(t("promptRequired"), { tone: "error" }); return; }
    let correctAnswer = "";
    let opts: string[] | undefined;
    if (type === "multiple_choice") {
      opts = options.map((o) => o.trim()).filter(Boolean);
      if (opts.length < 2) { toast(t("optionsMin"), { tone: "error" }); return; }
      correctAnswer = options[correctIdx]?.trim() ?? "";
      if (!correctAnswer) { toast(t("correctRequired"), { tone: "error" }); return; }
    } else if (type === "true_false") {
      correctAnswer = tfAnswer;
    } else {
      correctAnswer = saAnswer.trim();
      if (!correctAnswer) { toast(t("saRequired"), { tone: "error" }); return; }
    }
    setSaving(true);
    const r = await api.addQuizQuestion(quizId, { type, prompt: prompt.trim(), options: opts, correctAnswer, points: Number(points) || 1 });
    setSaving(false);
    if (r.status === "success") { reset(); onAdded(); } else toast(t("addQuestionError"), { tone: "error" });
  };

  return (
    <div className="rounded-lg border border-default bg-card p-[18px] shadow-card">
      <div className="mb-3 font-heading text-base font-bold text-ink">{t("addQuestionTitle")}</div>
      <div className="flex flex-col gap-3">
        <div>
          <Label htmlFor="qq-type">{t("typeLabel")}</Label>
          <select id="qq-type" value={type} onChange={(e) => setType(e.target.value as QuizQuestionType)} className="h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3.5 text-base font-semibold text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/15">
            <option value="multiple_choice">{t("typeMultipleChoice")}</option>
            <option value="true_false">{t("typeTrueFalse")}</option>
            <option value="short_answer">{t("typeShortAnswer")}</option>
          </select>
        </div>
        <div><Label htmlFor="qq-prompt">{t("promptLabel")}</Label><Input id="qq-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={t("promptPlaceholder")} /></div>

        {type === "multiple_choice" && (
          <div>
            <div className="mb-2 text-sm font-bold text-ink">{t("optionsLabel")}</div>
            <div className="flex flex-col gap-2">
              {options.map((opt, i) => (
                <div key={i} className="flex items-center gap-2">
                  <button type="button" onClick={() => setCorrectIdx(i)} aria-label={t("markCorrectA11y")} className={cn("grid size-7 shrink-0 place-items-center rounded-sm border", correctIdx === i ? "border-action bg-action text-action-fg" : "border-default text-transparent")}><Check className="size-4" aria-hidden /></button>
                  <label className="min-w-0 flex-1"><span className="mb-1 block text-xs font-bold text-ink-2">{t("optionPlaceholder", { number: i + 1 })}</span><Input value={opt} onChange={(e) => setOptions((o) => o.map((v, j) => (j === i ? e.target.value : v)))} placeholder={t("optionPlaceholder", { number: i + 1 })} /></label>
                  {options.length > 2 && <button type="button" onClick={() => { setOptions((o) => o.filter((_, j) => j !== i)); if (correctIdx >= i) setCorrectIdx(Math.max(0, correctIdx - 1)); }} aria-label={t("removeOptionA11y")} className="text-muted-faint hover:text-error"><Trash2 className="size-4" aria-hidden /></button>}
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setOptions((o) => [...o, ""])} className="mt-2 inline-flex items-center gap-1.5 text-xs font-extrabold text-primary"><Plus className="size-3.5" aria-hidden /> {t("addOption")}</button>
          </div>
        )}
        {type === "true_false" && (
          <div>
            <Label htmlFor="qq-tf">{t("tfLabel")}</Label>
            <select id="qq-tf" value={tfAnswer} onChange={(e) => setTfAnswer(e.target.value)} className="h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3.5 text-base font-semibold text-ink outline-none focus:border-primary">
              <option value="true">{t("tfTrue")}</option>
              <option value="false">{t("tfFalse")}</option>
            </select>
          </div>
        )}
        {type === "short_answer" && (
          <div><Label htmlFor="qq-sa">{t("saLabel")}</Label><Input id="qq-sa" value={saAnswer} onChange={(e) => setSaAnswer(e.target.value)} placeholder={t("saPlaceholder")} /><p className="mt-1 text-xs text-muted-faint">{t("saHint")}</p></div>
        )}

        <div className="flex items-end gap-2">
          <div className="w-24"><Label htmlFor="qq-pts">{t("pointsLabel")}</Label><Input id="qq-pts" type="number" value={points} onChange={(e) => setPoints(e.target.value)} /></div>
          <button type="button" onClick={add} disabled={saving} className="mb-px flex-1 rounded-sm bg-action px-4 py-3 text-sm font-bold text-action-fg disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action">{saving ? t("adding") : t("addQuestion")}</button>
        </div>
      </div>
    </div>
  );
}
