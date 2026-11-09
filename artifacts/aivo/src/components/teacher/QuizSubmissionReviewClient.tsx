"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTeacherQuizSubmission, reviewTeacherQuizSubmission } from "@/lib/api";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";

type ReviewError = NonNullable<Awaited<ReturnType<typeof reviewTeacherQuizSubmission>>["error"]>;
export type ReviewRecovery =
  | "validation" | "forbidden" | "not_found" | "idempotency_conflict"
  | "submission_not_pending" | "question_set_changed" | "version_conflict"
  | "version_required" | "uncertain";

export function reviewRecoveryFor(error?: ReviewError): ReviewRecovery {
  const code = error?.code;
  const details = error?.details ?? {};
  const bodyError = details.body && typeof details.body === "object" ? (details.body as Record<string, unknown>).error : undefined;
  const upstream = typeof bodyError === "string"
    ? bodyError
    : bodyError && typeof bodyError === "object" && typeof (bodyError as Record<string, unknown>).code === "string"
      ? (bodyError as Record<string, unknown>).code as string
      : typeof details.code === "string" ? details.code : "";
  if (code === "SVC_400") return "validation";
  if (code === "SVC_403") return "forbidden";
  if (code === "SVC_404") return "not_found";
  if (code === "SVC_428") return "version_required";
  if (code === "VERSION_CONFLICT" || code === "SVC_412") return "version_conflict";
  if (upstream === "idempotency_key_conflict") return "idempotency_conflict";
  if (upstream === "submission_not_pending") return "submission_not_pending";
  if (upstream === "question_set_changed") return "question_set_changed";
  return "uncertain";
}

export function reviewKeyAfterEdit(
  currentKey: string,
  attemptedPoints: Record<string, number> | null,
  responseId: string,
  value: number,
): string {
  return attemptedPoints && attemptedPoints[responseId] !== value ? crypto.randomUUID() : currentKey;
}

type Status = "loading" | "ready" | "saving" | "error" | "read_error" | "unavailable" | "access" | "retry" | "key_conflict" | "human" | "refresh_failed";

export default function QuizSubmissionReviewClient({ quizId, submissionId }: { quizId: string; submissionId: string }) {
  const router = useRouter();
  const t = useTranslations("d1Routes.submission");
  const c = useTranslations("common");
  const [read, setRead] = React.useState<Awaited<ReturnType<typeof getTeacherQuizSubmission>> | null>(null);
  const [points, setPoints] = React.useState<Record<string, number>>({});
  const [version, setVersion] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<Status>("loading");
  const [message, setMessage] = React.useState("");
  const keyRef = React.useRef(crypto.randomUUID());
  const attemptedRef = React.useRef<{ points: Record<string, number>; version: string; key: string } | null>(null);

  const load = React.useCallback(async (preserveDraft = false, preserveRecordOnFailure = false) => {
    if (!preserveRecordOnFailure) setStatus("loading");
    const result = await getTeacherQuizSubmission(quizId, submissionId).catch(() => null);
    if (!result || result.status !== "success" || !result.data) {
      if (!preserveRecordOnFailure) {
        setRead(null);
        setStatus(result?.error?.code === "SVC_403" ? "access" : result?.error?.code === "SVC_404" ? "unavailable" : "read_error");
      } else {
        setStatus("refresh_failed");
      }
      return false;
    }
    setRead(result);
    setVersion(result.data.version);
    if (!preserveDraft) {
      setPoints(Object.fromEntries(result.data.responses.map((response) => [response.id, response.pointsEarned ?? 0])));
    }
    if (preserveRecordOnFailure) setMessage("");
    setStatus("ready");
    return true;
  }, [quizId, submissionId]);

  React.useEffect(() => { void load(); }, [load]);

  if (status === "loading") return <Loading label={c("states.loading")} />;
  if (status === "read_error") {
    return (
      <ErrorState
        title={c("states.errorTitle")}
        body={c("states.errorBody")}
        onRetry={() => void load()}
      />
    );
  }
  if (status === "access") return (
    <div role="alert" className="space-y-3">
      <h1 className="font-heading text-xl font-bold text-ink">{t("accessDenied")}</h1>
      <Link href="/teacher/review-queue" className="font-bold text-primary">{t("backToQueue")}</Link>
    </div>
  );
  if (status === "unavailable" || read?.status !== "success" || !read.data) {
    return <EmptyState title={c("states.notFoundTitle")} body={c("states.notFoundBody")} />;
  }
  const detail = read.data;
  const sourceNotice = detail.canReview
    ? ""
    : detail.reviewBlockedReason === "question_set_changed"
      ? t("questionSetChanged")
      : detail.reviewBlockedReason === "submission_not_pending" || detail.submission.status !== "submitted"
        ? ""
        : c("states.errorBody");
  const alreadyDecided = detail.submission.status !== "submitted";
  const graded = alreadyDecided || !detail.canReview || status === "human" || status === "refresh_failed";
  const onPointsChange = (responseId: string, value: number, max: number) => {
    const bounded = Math.max(0, Math.min(value, max));
    const nextKey = reviewKeyAfterEdit(keyRef.current, attemptedRef.current?.points ?? null, responseId, bounded);
    if (nextKey !== keyRef.current) {
      keyRef.current = nextKey;
      setStatus("ready");
      setMessage("");
    }
    setPoints((current) => ({ ...current, [responseId]: bounded }));
  };
  const save = async () => {
    if (!version || status === "saving" || graded) return;
    const draft = { ...points };
    const operationVersion = version;
    const operationKey = keyRef.current;
    attemptedRef.current = { points: draft, version: operationVersion, key: operationKey };
    setStatus("saving");
    const result = await reviewTeacherQuizSubmission(
      quizId,
      submissionId,
      detail.responses.map((response) => ({
        responseId: response.id,
        pointsEarned: Math.max(0, Math.min(draft[response.id] ?? response.pointsEarned ?? 0, detail.questions.find((q) => q.id === response.questionId)?.points ?? 0)),
      })),
      { version: operationVersion, idempotencyKey: operationKey },
    );
    if (result.status === "success" && result.data) {
      const receipt = result.data;
      setRead((current) => current?.status === "success" && current.data
        ? {
            ...current,
            data: {
              ...current.data,
              submission: receipt.submission,
              version: receipt.version,
            },
          }
        : current);
      setVersion(receipt.version);
      setStatus("human");
      setMessage(c("states.savedToast"));
      window.dispatchEvent(new Event("aivo:role-task-feed-reload"));
      const refreshed = await load(false, true);
      if (!refreshed) setMessage(t("savedRefreshFailed"));
      router.refresh();
      return;
    }
    const recovery = reviewRecoveryFor(result.error);
    if (recovery === "validation") {
      setStatus("error");
      setMessage(c("validation.saveFailed"));
    } else if (recovery === "forbidden") {
      setRead(null);
      setStatus("access");
    } else if (recovery === "not_found") {
      setRead(null);
      setStatus("unavailable");
    } else if (recovery === "idempotency_conflict") {
      setStatus("key_conflict");
      setMessage(t("idempotencyConflict"));
    } else if (recovery === "submission_not_pending") {
      await load();
      setMessage(t("gradedElsewhere"));
    } else if (recovery === "question_set_changed") {
      setStatus("human");
      setMessage(t("questionSetChanged"));
    } else if (recovery === "version_conflict" || recovery === "version_required") {
      const refreshed = await load(true);
      if (refreshed) {
        keyRef.current = crypto.randomUUID();
        attemptedRef.current = null;
      }
      setStatus(refreshed ? "retry" : "unavailable");
      setMessage(t("refreshRequired"));
    } else {
      setStatus("error");
      setMessage(c("states.errorBody"));
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/teacher/review-queue" className="text-sm font-bold text-primary">{c("actions.back")}</Link>
      <header>
        <h1 className="font-heading text-2xl font-bold text-ink">{detail.quiz.title}</h1>
        <p className="text-sm text-muted">{detail.learner.name} · {detail.submission.submittedAt ?? c("states.savedToast")}</p>
      </header>
      <p className="rounded-lg border border-default bg-surface px-3 py-2 text-sm text-muted">
        {t("questionSource")} {sourceNotice}
      </p>
      {message && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{message}</p>}
      {status === "refresh_failed" && (
        <button
          type="button"
          onClick={() => void load(false, true)}
          className="rounded-lg border border-default px-3 py-2 font-bold"
        >
          {c("actions.tryAgain")}
        </button>
      )}
      <div className="space-y-3">
        {detail.responses.map((response, index) => {
          const max = detail.questions.find((q) => q.id === response.questionId)?.points ?? 0;
          return (
            <label key={response.id} className="block rounded-xl border border-default bg-card p-4">
              <span className="font-bold text-ink">{index + 1}. {detail.questions.find((q) => q.id === response.questionId)?.prompt ?? c("states.notFoundBody")}</span>
              <span className="mt-1 block text-sm text-muted">{t("response")}: {response.response ?? "—"}</span>
              <input type="number" min={0} max={max} value={points[response.id] ?? response.pointsEarned ?? 0} disabled={graded || status === "saving"} onChange={(event) => onPointsChange(response.id, Number(event.target.value) || 0, max)} className="mt-3 w-28 rounded border border-default px-2 py-1" aria-label={t("pointsForResponse", { number: index + 1 })} />
              <span className="ml-2 text-xs text-muted">/ {max}</span>
            </label>
          );
        })}
      </div>
      {!graded && <button type="button" onClick={() => void save()} disabled={status === "saving" || status === "key_conflict"} className="rounded-lg bg-primary px-4 py-2 font-bold text-white disabled:opacity-50">{status === "saving" ? c("states.loading") : status === "retry" ? c("actions.tryAgain") : c("actions.save")}</button>}
      {graded && <p className="text-sm font-bold text-muted">{alreadyDecided ? t("alreadyGraded") : status === "human" ? message : t("alreadyGraded")}</p>}
      {status === "key_conflict" && <p className="text-sm">{t("editToRetry")}</p>}
    </div>
  );
}
