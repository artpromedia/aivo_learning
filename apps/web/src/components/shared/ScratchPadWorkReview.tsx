"use client";

/**
 * ScratchPadWorkReview — shared review surface for authorized adults
 * (parent tab, teacher student view). Shows recent scratch pad sessions:
 * subject/tutor/mode, prompt, the artifact preview (authenticated SVG
 * stream — no public URLs), tutor/teacher feedback, recognition confidence,
 * and support level. Adults can leave feedback; every view is ledgered
 * server-side. Insights use educational language only — never clinical
 * claims.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { NotebookPen } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { ScratchPadHistory, ScratchPadHistoryEntry } from "@/lib/contracts/types";
import { Card } from "@/components/primitives/Card";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { cn } from "@/lib/cn";

/** Authenticated preview URL (same-origin, cookie-authed; no public URLs). */
const previewUrl = (sessionId: string) =>
  `/api/learn/scratch-pad/sessions/${encodeURIComponent(sessionId)}/preview`;

export interface ScratchPadHistoryResult {
  status: "loading" | "success" | "error";
  data?: ScratchPadHistory | null;
  reload: () => void;
}

export function ScratchPadWorkReview({
  learnerId,
  canGiveFeedback = true,
  result,
}: {
  learnerId: string;
  canGiveFeedback?: boolean;
  /** Preloaded history (pages own the read); self-fetches when omitted. */
  result?: ScratchPadHistoryResult;
}) {
  const t = useTranslations("scratchPadReview");
  const tc = useTranslations("common");
  const selfFetched = useResult<ScratchPadHistory>(
    () => api.getScratchPadHistory(learnerId),
    [learnerId],
  );
  const history = result ?? selfFetched;

  if (history.status === "loading" && !history.data) return <Loading label={tc("states.loading")} />;
  if (history.status === "error" || !history.data) {
    return <ErrorState onRetry={history.reload} retryLabel={tc("actions.tryAgain")} />;
  }
  const entries = history.data.history;
  if (entries.length === 0) {
    return <EmptyState title={t("empty")} illustration="coach" variant="compact" />;
  }

  return (
    <div className="space-y-4">
      {entries.map((entry) => (
        <WorkCard
          key={entry.session.id}
          entry={entry}
          canGiveFeedback={canGiveFeedback}
          onFeedbackSent={history.reload}
        />
      ))}
    </div>
  );
}

function WorkCard({
  entry,
  canGiveFeedback,
  onFeedbackSent,
}: {
  entry: ScratchPadHistoryEntry;
  canGiveFeedback: boolean;
  onFeedbackSent: () => void;
}) {
  const t = useTranslations("scratchPadReview");
  const { session } = entry;
  const [feedbackOpen, setFeedbackOpen] = React.useState(false);
  const [feedbackText, setFeedbackText] = React.useState("");
  const [sending, setSending] = React.useState(false);

  async function sendFeedback() {
    if (!feedbackText.trim()) return;
    setSending(true);
    const result = await api.sendScratchPadFeedback(session.id, feedbackText.trim());
    setSending(false);
    if (result.status === "success") {
      setFeedbackOpen(false);
      setFeedbackText("");
      onFeedbackSent();
    }
  }

  const statusColor: Record<string, string> = {
    submitted: "bg-blue-50 text-blue-700",
    reviewed: "bg-emerald-50 text-emerald-700",
    active: "bg-amber-50 text-amber-700",
    draft: "bg-gray-100 text-gray-600",
    abandoned: "bg-gray-100 text-gray-500",
  };

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <NotebookPen className="size-4 text-primary" aria-hidden />
            <span className="font-heading text-[15px] font-bold text-ink">
              {t(`modes.${session.mode}` as never)}
            </span>
            <span className={cn("rounded-pill px-2.5 py-0.5 text-[11px] font-extrabold uppercase", statusColor[session.status] ?? "bg-gray-100 text-gray-600")}>
              {t(`status.${session.status}` as never)}
            </span>
            {session.tutorKey && (
              <span className="rounded-pill bg-primary/5 px-2.5 py-0.5 text-[11px] font-bold text-primary-dark">
                {session.tutorKey}
              </span>
            )}
            {session.subjectId && (
              <span className="rounded-pill bg-primary/5 px-2.5 py-0.5 text-[11px] font-bold text-primary-dark">
                {session.subjectId}
              </span>
            )}
          </div>
          {session.prompt && (
            <p className="mt-1.5 text-[13px] font-semibold leading-relaxed text-muted">{session.prompt}</p>
          )}
          <p className="mt-1 text-[11.5px] text-muted-faint">
            {new Date(session.createdAt).toLocaleDateString()} · {t("supportLevel")}: {t(`support.${session.supportLevel}` as never)}
          </p>
        </div>
      </div>

      {(session.status === "submitted" || session.status === "reviewed") && (
        <div className="mt-3 overflow-hidden rounded-[14px] border border-subtle">
          {/* Authenticated preview stream — cookie-authed, ledgered, no public URL. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl(session.id)}
            alt={t("previewAlt", { mode: t(`modes.${session.mode}` as never) })}
            className="h-auto w-full max-w-[520px]"
            loading="lazy"
          />
        </div>
      )}

      {entry.recognitionSummary && (
        <p className="mt-2 text-[12px] font-semibold text-muted">
          {t("recognition")}: {t(`confidence.${entry.recognitionSummary.confidenceBand}` as never)}
          {entry.recognitionSummary.requiresHumanReview && ` · ${t("needsReview")}`}
        </p>
      )}

      {entry.latestFeedback && (
        <div className="mt-3 rounded-[12px] bg-primary/5 px-3.5 py-2.5">
          <span className="text-[11px] font-extrabold uppercase tracking-wide text-primary-dark">
            {t(`actors.${entry.latestFeedback.actorType}` as never)}
          </span>
          <p className="mt-0.5 text-[13px] leading-relaxed text-ink">{entry.latestFeedback.feedbackText}</p>
        </div>
      )}

      {canGiveFeedback && (
        <div className="mt-3">
          {feedbackOpen ? (
            <div className="space-y-2">
              <label htmlFor={`fb-${session.id}`} className="text-[12px] font-bold text-muted">
                {t("feedbackLabel")}
              </label>
              <textarea
                id={`fb-${session.id}`}
                value={feedbackText}
                onChange={(event) => setFeedbackText(event.target.value)}
                rows={2}
                className="w-full resize-y rounded-[12px] border border-primary/20 bg-surface px-3 py-2 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void sendFeedback()}
                  disabled={sending || !feedbackText.trim()}
                  className="rounded-[10px] bg-primary px-3.5 py-2 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
                >
                  {t("sendFeedback")}
                </button>
                <button
                  type="button"
                  onClick={() => setFeedbackOpen(false)}
                  className="rounded-[10px] bg-card px-3.5 py-2 text-[13px] font-bold text-muted shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {t("cancel")}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              className="rounded-[10px] bg-primary/5 px-3.5 py-2 text-[13px] font-bold text-primary-dark hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("giveFeedback")}
            </button>
          )}
        </div>
      )}
    </Card>
  );
}
