"use client";

import * as React from "react";
import { ListChecks, Users, Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import type { QuizImpact } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { DestructiveDialog, type ImpactRow } from "@/components/primitives/DestructiveDialog";
import { TEACHER_IDS, type TeacherDialogState } from "@aivo/ui-state-contracts";

/**
 * Quiz delete flow (design F1, AC-01..AC-05), shared by the quiz list's
 * overflow menu and the workspace action row:
 *
 *   open → GET impact (skeleton rows while in flight; the dialog renders
 *   ONLY this server payload — no client-derived counts)
 *     • published        → amber blocked card ("unpublish or archive first")
 *     • draft, 0 subs    → two-stage arm (5s disarm)
 *     • archived or subs → type the exact title to confirm
 *     → DELETE with If-Match: impact.version
 *         200      → onDeleted() — the CALLER navigates/banners (success
 *                    exists only inside the server envelope)
 *         409/412  → impact re-read + notice; the gate re-runs on fresh truth
 *         403      → owner-only message, dialog stays
 *         other    → server envelope message; confirm doubles as Retry and
 *                    the typed title is preserved
 */
/** sessionStorage key carrying the "Quiz deleted" banner across the workspace → list navigation (F1). */
export const QUIZ_DELETED_BANNER_KEY = "aivo-teacher-quiz-deleted";

export interface QuizDeleteFlowProps {
  quiz: { id: string; title: string };
  open: boolean;
  onClose: () => void;
  /** Fired ONLY on the DELETE 200. */
  onDeleted: () => void;
  /** Fired when a 409/412 refreshed server state — callers re-read the quiz row. */
  onStateRefreshed?: () => void;
}

export function QuizDeleteFlow({ quiz, open, onClose, onDeleted, onStateRefreshed }: QuizDeleteFlowProps) {
  const t = useTranslations("teacher.quizzes");
  const errorText = useErrorText();
  const [impact, setImpact] = React.useState<QuizImpact | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [regated, setRegated] = React.useState(false);
  const [forbidden, setForbidden] = React.useState(false);

  const readImpact = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const r = await api.getQuizImpact(quiz.id);
    setLoading(false);
    if (r.status === "success" && r.data) {
      setImpact(r.data);
    } else {
      setImpact(null);
      setError(errorText(r.error, t("deleteError")));
    }
  }, [quiz.id, t, errorText]);

  React.useEffect(() => {
    if (open) {
      setImpact(null);
      setRegated(false);
      setForbidden(false);
      setError(null);
      void readImpact();
    }
  }, [open, readImpact]);

  const doDelete = async () => {
    if (!impact) {
      // The impact read failed — confirm doubles as retry of the read.
      void readImpact();
      return;
    }
    setPending(true);
    setError(null);
    const r = await api.deleteQuiz(quiz.id, { ifMatch: impact.version });
    setPending(false);
    if (r.status === "success") {
      onDeleted();
      return;
    }
    const code = r.error?.code;
    if (code === "VERSION_CONFLICT" || code === "STATE_CHANGED") {
      // Server state moved — refresh the gate and say so; never delete
      // through a stale read.
      setRegated(true);
      onStateRefreshed?.();
      void readImpact();
      return;
    }
    if (code === "SVC_403") {
      // A 403 is not a 412: owner-only, context preserved, distinct state.
      setForbidden(true);
      setError(t("deleteForbidden"));
      return;
    }
    setError(r.error?.message && r.error.message !== "state_changed" ? r.error.message : t("deleteError"));
  };

  const rows: ImpactRow[] = [];
  if (impact) {
    rows.push({
      icon: <ListChecks className="size-4" aria-hidden />,
      lead: t("impactQuestions", { count: impact.questionCount }),
      consequence: t("impactQuestionsNote", { count: impact.questionCount }),
    });
    if (impact.submissionCount > 0) {
      rows.push({
        icon: <Users className="size-4" aria-hidden />,
        lead: t("impactSubmissions", { count: impact.submissionCount, learners: impact.learnerCount }),
        consequence: t("impactSubmissionsNote", { count: impact.submissionCount }),
      });
    }
    if (impact.shareLinkActive) {
      rows.push({
        icon: <Link2 className="size-4" aria-hidden />,
        lead: t("impactShareLink"),
        consequence: t("impactShareLinkNote"),
      });
    }
  }

  const blocked = impact != null && !impact.canDelete;
  const typeToConfirm = impact != null && (impact.status === "archived" || impact.submissionCount > 0);
  // Machine-readable dialog state (doc 05/09; `deleting`/`armed` merge inside
  // the dialog): the suites assert THIS, never the translated copy.
  const dialogState: TeacherDialogState = loading
    ? "impact-loading"
    : blocked
      ? "blocked"
      : forbidden
        ? "forbidden"
        : regated
          ? "regated"
          : "confirmable";

  return (
    <DestructiveDialog
      open={open}
      onClose={onClose}
      onConfirm={() => void doDelete()}
      title={t("deleteDialogTitle", { title: quiz.title })}
      description={loading ? t("deleteChecking") : undefined}
      loading={loading}
      impact={rows}
      blockedReason={blocked ? t("blockedPublished", { count: impact!.submissionCount }) : undefined}
      confirmMode={typeToConfirm ? "type-to-confirm" : "two-stage"}
      confirmText={quiz.title}
      typeLabel={t("typeToConfirmLabel")}
      confirmLabel={t("confirmDelete")}
      armedLabel={t("confirmArmed")}
      pendingLabel={t("deleting")}
      pending={pending}
      error={error}
      dataTestId={TEACHER_IDS.deleteDialog}
      dataState={dialogState}
      confirmTestId={TEACHER_IDS.deleteConfirm}
      typeTestId={TEACHER_IDS.deleteType}
      blockedTestId={TEACHER_IDS.deleteBlocked}
    >
      {regated && (
        <p role="status" aria-live="polite" data-testid={TEACHER_IDS.deleteRegated} className="text-[12.5px] font-bold text-amber-700">
          {t("deleteStateChanged")}
        </p>
      )}
    </DestructiveDialog>
  );
}
