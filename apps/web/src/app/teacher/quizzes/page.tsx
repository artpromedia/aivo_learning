"use client";

// English copy is source-of-truth here; lift to next-intl keys when teacher copy is translated.
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, ChevronRight, ListChecks } from "lucide-react";
import * as api from "@/lib/api";
import { useTranslations } from "next-intl";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";

const STATUS_TONE: Record<string, string> = {
  published: "bg-emerald-50 text-emerald-600",
  draft: "bg-amber-50 text-amber-700",
  archived: "bg-slate-100 text-muted-strong",
};

export default function TeacherQuizzesPage() {
  const { toast } = useToast();
  const router = useRouter();
  const tc = useTranslations("common");
  const quizzes = useResult(() => api.listQuizzes(), []);
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const create = async () => {
    if (!title.trim()) { toast("A title is required", { tone: "error" }); return; }
    setSaving(true);
    const r = await api.createQuiz({ title: title.trim(), subject: subject.trim() || undefined });
    setSaving(false);
    if (r.status === "success" && r.data) { setOpen(false); setTitle(""); setSubject(""); router.push(`/teacher/quizzes/${r.data.id}`); }
    else toast("Couldn’t create the quiz", { tone: "error" });
  };

  const rows = quizzes.data ?? [];

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-[30px] font-bold text-ink">Quizzes</h1>
          <p className="mt-1 text-[15px] text-muted">Build quizzes with auto-graded questions and review results.</p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-primary px-4 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Plus className="size-4" aria-hidden /> New quiz
        </button>
      </div>

      <div className="mt-4">
        {quizzes.status === "loading" && <Loading label={tc("states.loading")} />}
        {quizzes.status === "error" && (
          <ErrorState title={tc("states.errorTitle")} onRetry={quizzes.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {quizzes.status === "success" && rows.length === 0 && <EmptyState title="No quizzes yet" body="Create your first quiz to get started." variant="compact" />}
        {rows.length > 0 && (
          <div className="flex flex-col gap-2.5">
            {rows.map((q) => (
              <Link key={q.id} href={`/teacher/quizzes/${q.id}`} className="flex items-center gap-3.5 rounded-[14px] border border-default bg-card px-4 py-3.5 transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-primary/10"><ListChecks className="size-5 text-primary" aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-extrabold text-ink">{q.title}</div>
                  <div className="text-xs text-muted">{q.subject ? `${q.subject} · ` : ""}{q.questionCount ?? 0} questions · {q.submissionCount ?? 0} submissions</div>
                </div>
                <span className={cn("shrink-0 rounded-pill px-2.5 py-1 text-[11px] font-extrabold capitalize", STATUS_TONE[q.status])}>{q.status}</span>
                <ChevronRight className="size-4 text-muted-faint" aria-hidden />
              </Link>
            ))}
          </div>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="New quiz" size="md" footer={
        <>
          <button type="button" onClick={create} disabled={saving} className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{saving ? "Creating…" : "Create"}</button>
          <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Cancel</button>
        </>
      }>
        <div className="flex flex-col gap-3.5">
          <div><Label htmlFor="q-title">Title</Label><Input id="q-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Unit 3 review" /></div>
          <div><Label htmlFor="q-subject">Subject (optional)</Label><Input id="q-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Math" /></div>
        </div>
      </Modal>
    </div>
  );
}
