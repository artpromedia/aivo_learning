"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, ChevronRight, ListChecks, MoreHorizontal, CheckCircle2 } from "lucide-react";
import type { TeacherQuiz } from "@/lib/contracts/types";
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
import { QuizDeleteFlow, QUIZ_DELETED_BANNER_KEY } from "@/components/teacher/QuizDeleteFlow";
import { TeacherStateRegion } from "@/components/states/TeacherStateRegion";
import { useUnsavedGuard } from "@/components/hooks/useUnsavedGuard";
import { UnsavedGuardDialog } from "@/components/hooks/UnsavedGuardDialog";
import { TEACHER_IDS } from "@aivo/ui-state-contracts";

const STATUS_TONE: Record<string, string> = {
  published: "bg-emerald-50 text-emerald-600",
  draft: "bg-amber-50 text-amber-700",
  archived: "bg-slate-100 text-muted-strong",
};

export default function TeacherQuizzesPage() {
  const { toast } = useToast();
  const router = useRouter();
  const t = useTranslations("teacher.quizzes");
  const tc = useTranslations("common");
  const quizzes = useResult(() => api.listQuizzes(), []);
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [saveFailed, setSaveFailed] = React.useState(false);
  // Dirty = value diff against the empty opened snapshot (doc 05 dirty-form):
  // closing with typed values funnels through Keep editing / Discard.
  const formDirty = open && (title.trim() !== "" || subject.trim() !== "");
  const guard = useUnsavedGuard(formDirty);
  const closeForm = React.useCallback(() => {
    setOpen(false);
    setSaveFailed(false);
    setTitle("");
    setSubject("");
  }, []);
  const [deleteFor, setDeleteFor] = React.useState<TeacherQuiz | null>(null);
  const [deletedBanner, setDeletedBanner] = React.useState<string | null>(null);
  // Monotonic ticket: every delete success asks for ONE heading-focus pass,
  // performed by the effect below — never by a timer (see there).
  const [headingFocusTicket, setHeadingFocusTicket] = React.useState(0);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const bannerTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Success banner (5s auto-dismiss) + focus to the heading — after a delete
  // on THIS page or one carried over from the workspace page (F1).
  const showDeletedBanner = React.useCallback((quizTitle: string) => {
    setDeletedBanner(quizTitle);
    setHeadingFocusTicket((n) => n + 1);
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setDeletedBanner(null), 5000);
  }, []);
  // Heading focus is COMMIT-ORDERED, not timer-ordered. The delete dialog's
  // success handler runs in a promise continuation, so React commits the
  // dialog's unmount in a later task; a requestAnimationFrame scheduled from
  // that handler could fire BEFORE that commit, while this heading was still
  // `inert` under the overlay — the focus() was silently swallowed, the
  // focus trap then restored focus to the row's menu button, and the reload
  // removed that row, collapsing focus to <body> (E2E run 2242, AC-03/05).
  // A passive effect cannot lose that race: React runs the unmounting
  // dialog's trap cleanup (inertness released, focus restored to the opener)
  // before this effect in the same commit, so the heading focus is always
  // the last move and always lands.
  React.useEffect(() => {
    if (headingFocusTicket === 0) return;
    headingRef.current?.focus();
  }, [headingFocusTicket]);
  React.useEffect(() => {
    try {
      const carried = sessionStorage.getItem(QUIZ_DELETED_BANNER_KEY);
      if (carried) {
        sessionStorage.removeItem(QUIZ_DELETED_BANNER_KEY);
        showDeletedBanner(carried);
      }
    } catch {
      /* sessionStorage unavailable — banner is a nicety, never a blocker */
    }
    return () => { if (bannerTimer.current) clearTimeout(bannerTimer.current); };
  }, [showDeletedBanner]);

  const create = async () => {
    if (!title.trim()) { toast(t("titleRequired"), { tone: "error" }); return; }
    setSaving(true);
    setSaveFailed(false);
    const r = await api.createQuiz({ title: title.trim(), subject: subject.trim() || undefined });
    setSaving(false);
    if (r.status === "success" && r.data) { setOpen(false); setTitle(""); setSubject(""); router.push(`/teacher/quizzes/${r.data.id}`); }
    // Form-level failure renders INLINE (doc 05 save-failed): the dialog stays
    // open with the values preserved and submit doubling as Retry — a toast
    // alone can be missed behind the modal.
    else setSaveFailed(true);
  };

  const setStatus = async (q: TeacherQuiz, status: "published" | "draft" | "archived") => {
    if (status === "published" && (q.questionCount ?? 0) === 0) {
      toast(t("publishNeedsQuestion"), { tone: "error" });
      return;
    }
    const r = await api.updateQuiz(q.id, { status }, q.updatedAt ? { ifMatch: q.updatedAt } : undefined);
    if (r.status === "success") {
      quizzes.reload();
    } else if (r.error?.code === "VERSION_CONFLICT" || r.error?.code === "STATE_CHANGED") {
      toast(t("changedOnServer"), { tone: "error" });
      quizzes.reload();
    } else {
      toast(t("updateError"), { tone: "error" });
    }
  };

  const rows = quizzes.data ?? [];

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 ref={headingRef} tabIndex={-1} className="font-heading text-[30px] font-bold text-ink outline-none">{t("title")}</h1>
          <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>
        </div>
        <button type="button" data-testid={TEACHER_IDS.newQuiz} onClick={() => setOpen(true)} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-primary px-4 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Plus className="size-4" aria-hidden /> {t("newQuiz")}
        </button>
      </div>

      {deletedBanner && (
        <div role="status" aria-live="polite" data-testid={TEACHER_IDS.deletedBanner} className="mt-3 flex items-center gap-2 rounded-[12px] border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13.5px] font-extrabold text-emerald-700">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {t("deletedBanner", { title: deletedBanner })}
        </div>
      )}

      <div className="mt-4">
        <TeacherStateRegion
          area="quizzes"
          status={quizzes.status}
          errorCode={quizzes.error?.code}
          empty={rows.length === 0}
          loading={<Loading label={tc("states.loading")} />}
          unavailable={
            <ErrorState title={tc("states.errorTitle")} onRetry={quizzes.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} retryTestId={TEACHER_IDS.retry} />
          }
          emptyView={<EmptyState title={t("emptyTitle")} body={t("emptyBody")} variant="compact" />}
        >
          <div className="flex flex-col gap-2.5">
            {rows.map((q) => (
              <div key={q.id} data-testid={TEACHER_IDS.row} data-id={q.id} data-status={q.status} className="flex items-center gap-1.5">
                <Link href={`/teacher/quizzes/${q.id}`} className="flex min-w-0 flex-1 items-center gap-3.5 rounded-[14px] border border-default bg-card px-4 py-3.5 transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-primary/10"><ListChecks className="size-5 text-primary" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-extrabold text-ink">{q.title}</div>
                    <div className="text-xs text-muted">
                      {q.subject ? `${q.subject} · ` : ""}
                      {t("questionsSubmissions", { questions: q.questionCount ?? 0, submissions: q.submissionCount ?? 0 })}
                    </div>
                  </div>
                  <span className={cn("shrink-0 rounded-pill px-2.5 py-1 text-[11px] font-extrabold", STATUS_TONE[q.status])}>
                    {q.status === "published" ? t("statusPublished") : q.status === "archived" ? t("statusArchived") : t("statusDraft")}
                  </span>
                  <ChevronRight className="size-4 text-muted-faint" aria-hidden />
                </Link>
                <RowMenu
                  label={t("rowMenuA11y", { title: q.title })}
                  items={[
                    q.status === "published"
                      ? { label: t("unpublish"), onSelect: () => void setStatus(q, "draft") }
                      : { label: t("publish"), onSelect: () => void setStatus(q, "published") },
                    q.status === "archived"
                      ? { label: t("unarchive"), onSelect: () => void setStatus(q, "draft") }
                      : { label: t("archive"), onSelect: () => void setStatus(q, "archived") },
                    { label: t("delete"), danger: true, onSelect: () => setDeleteFor(q) },
                  ]}
                />
              </div>
            ))}
          </div>
        </TeacherStateRegion>
      </div>

      {deleteFor && (
        <QuizDeleteFlow
          quiz={{ id: deleteFor.id, title: deleteFor.title }}
          open
          onClose={() => setDeleteFor(null)}
          onDeleted={() => {
            const deletedTitle = deleteFor.title;
            setDeleteFor(null);
            quizzes.reload();
            showDeletedBanner(deletedTitle);
          }}
          onStateRefreshed={() => quizzes.reload()}
        />
      )}

      <Modal
        open={open}
        onClose={() => guard.request(closeForm)}
        title={t("newQuiz")}
        size="md"
        dataTestId={TEACHER_IDS.formDialog}
        dataState={saving ? "saving" : saveFailed ? "save-failed" : "form"}
        footer={
        <>
          <button type="button" data-testid={TEACHER_IDS.formSubmit} onClick={create} disabled={saving} className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{saving ? t("creating") : t("create")}</button>
          <button type="button" data-testid={TEACHER_IDS.formCancel} onClick={() => guard.request(closeForm)} disabled={saving} className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60">{tc("actions.cancel")}</button>
        </>
      }>
        <div className="flex flex-col gap-3.5">
          <div><Label htmlFor="q-title">{t("titleLabel")}</Label><Input id="q-title" data-testid={TEACHER_IDS.formTitle} value={title} readOnly={saving} onChange={(e) => setTitle(e.target.value)} placeholder={t("titlePlaceholder")} /></div>
          <div><Label htmlFor="q-subject">{t("subjectLabel")}</Label><Input id="q-subject" data-testid={TEACHER_IDS.formSubject} value={subject} readOnly={saving} onChange={(e) => setSubject(e.target.value)} placeholder={t("subjectPlaceholder")} /></div>
          {saveFailed && (
            <p role="alert" aria-live="polite" className="text-[12.5px] font-bold text-error">
              {t("createError")}
            </p>
          )}
        </div>
      </Modal>
      <UnsavedGuardDialog guard={guard} />
    </div>
  );
}

/** Per-row ⋯ overflow menu: keyboard reachable, Esc closes, closes on outside click. */
function RowMenu({ label, items }: { label: string; items: { label: string; onSelect: () => void; danger?: boolean }[] }) {
  const [openMenu, setOpenMenu] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpenMenu(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenMenu(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);
  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="teacher-quiz-row-menu"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={openMenu}
        onClick={() => setOpenMenu((o) => !o)}
        className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <MoreHorizontal className="size-[18px]" aria-hidden />
      </button>
      {openMenu && (
        <div role="menu" aria-label={label} className="absolute right-0 top-10 z-20 min-w-44 rounded-[12px] border border-default bg-card p-1 shadow-modal">
          {items.map((item) => (
            <button
              key={item.label}
              role="menuitem"
              type="button"
              onClick={() => { setOpenMenu(false); item.onSelect(); }}
              className={cn(
                "block w-full rounded-[9px] px-3 py-2 text-left text-[13px] font-extrabold hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                item.danger ? "text-error" : "text-ink",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
