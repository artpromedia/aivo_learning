"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import * as api from "@/lib/api";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";

const keyFor = (submissionId: string) => `quiz-review:${submissionId}`;

export default function QuizSubmissionReviewClient() {
  const { quizId, submissionId } = useParams<{ quizId: string; submissionId: string }>();
  const router = useRouter();
  const [read, setRead] = React.useState<Awaited<ReturnType<typeof api.getTeacherQuizSubmission>> | null>(null);
  const [points, setPoints] = React.useState<Record<string, number>>({});
  const [version, setVersion] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "saving" | "error" | "unavailable" | "retry">("loading");
  const [message, setMessage] = React.useState("");
  const keyRef = React.useRef(crypto.randomUUID());

  const load = React.useCallback(async () => {
    setStatus("loading");
    const result = await api.getTeacherQuizSubmission(quizId, submissionId);
    setRead(result);
    if (result.status !== "success" || !result.data) {
      setStatus(result.error?.code === "SVC_403" || result.error?.code === "SVC_404" ? "unavailable" : "error");
      return;
    }
    setVersion(result.data.version);
    setPoints(Object.fromEntries(result.data.responses.map((response) => [response.id, response.pointsEarned])));
    setStatus("ready");
  }, [quizId, submissionId]);

  React.useEffect(() => { void load(); }, [load]);

  if (status === "loading") return <Loading label="Loading submission" />;
  if (status === "unavailable" || read?.status !== "success" || !read.data) {
    return <EmptyState title="This exact submission is unavailable" body="No other submission was opened." />;
  }
  const detail = read.data;
  const graded = detail.submission.status !== "pending" || !detail.canReview;
  const save = async () => {
    if (!version || status === "saving" || graded) return;
    setStatus("saving");
    const result = await api.reviewTeacherQuizSubmission(
      quizId,
      submissionId,
      detail.responses.map((response) => ({
        responseId: response.id,
        pointsEarned: Math.max(0, Math.min(points[response.id] ?? 0, detail.questions.find((q) => q.id === response.questionId)?.points ?? 0)),
      })),
      { version, idempotencyKey: keyRef.current },
    );
    if (result.status === "success") {
      setMessage(result.data?.deduped ? "Review already recorded." : "Review recorded.");
      setStatus("ready");
      router.refresh();
      return;
    }
    const code = result.error?.code;
    if (code === "submission_not_pending" || code === "SVC_409") {
      await load();
      setMessage("This submission was graded elsewhere. Showing the server state.");
    } else if (code === "SVC_412" || code === "STALE_VERSION") {
      setStatus("retry");
      setMessage("The submission changed. Your points are preserved; reload the server version, then retry explicitly.");
    } else if (code === "SVC_400") {
      setStatus("error");
      setMessage("The server rejected these points. Your draft is preserved.");
    } else {
      setStatus("error");
      setMessage("The review could not be confirmed. Your draft and retry key are preserved.");
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/teacher/review-queue" className="text-sm font-bold text-primary">← Back to review queue</Link>
      <header>
        <h1 className="font-heading text-2xl font-bold text-ink">{detail.quiz.title}</h1>
        <p className="text-sm text-muted">{detail.learner.name} · {detail.submission.submittedAt ?? "Submitted"}</p>
      </header>
      <p className="rounded-lg border border-default bg-surface px-3 py-2 text-sm text-muted">
        Questions shown are from <strong>current authored questions</strong>. {detail.canReview ? "" : (detail.reviewBlockedReason ?? "Review is unavailable.")}
      </p>
      {message && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{message}</p>}
      <div className="space-y-3">
        {detail.responses.map((response, index) => {
          const max = detail.questions.find((q) => q.id === response.questionId)?.points ?? 0;
          return (
            <label key={response.id} className="block rounded-xl border border-default bg-card p-4">
              <span className="font-bold text-ink">{index + 1}. {detail.questions.find((q) => q.id === response.questionId)?.prompt ?? "Question unavailable"}</span>
              <span className="mt-1 block text-sm text-muted">Response: {response.response ?? "—"}</span>
              <input type="number" min={0} max={max} value={points[response.id] ?? 0} disabled={graded || status === "saving"} onChange={(event) => setPoints((current) => ({ ...current, [response.id]: Math.max(0, Math.min(Number(event.target.value) || 0, max)) }))} className="mt-3 w-28 rounded border border-default px-2 py-1" aria-label={`Points for response ${index + 1}`} />
              <span className="ml-2 text-xs text-muted">/ {max}</span>
            </label>
          );
        })}
      </div>
      {!graded && <button type="button" onClick={() => void save()} disabled={status === "saving"} className="rounded-lg bg-primary px-4 py-2 font-bold text-white disabled:opacity-50">{status === "saving" ? "Saving…" : "Save review"}</button>}
      {graded && <p className="text-sm font-bold text-muted">This submission is already graded and cannot be reviewed.</p>}
      {status === "retry" && <button type="button" onClick={() => void load()} className="rounded-lg border border-default px-4 py-2 font-bold">Reload server version</button>}
      <span className="sr-only">{keyFor(submissionId)}</span>
    </div>
  );
}
