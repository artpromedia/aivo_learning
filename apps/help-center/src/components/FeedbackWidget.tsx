"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ThumbsUp, ThumbsDown, Check } from "lucide-react";
import { track } from "@/lib/analytics";

const REASONS = [
  { id: "unclear", key: "unclear" },
  { id: "didnt_work", key: "didntWork" },
  { id: "outdated", key: "outdated" },
  { id: "not_found", key: "notFound" },
  { id: "other", key: "other" },
] as const;

/** "Was this helpful?" — Yes records immediately; No collects an optional reason. */
export function FeedbackWidget({ slug }: { slug: string }) {
  const t = useTranslations("help.feedback");
  const [stage, setStage] = React.useState<"ask" | "reason" | "done">("ask");
  const [reason, setReason] = React.useState<string>("");
  const [note, setNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  async function send(helpful: boolean, reasonId?: string) {
    setSubmitting(true);
    try {
      await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, helpful, reason: reasonId, note: note || undefined }),
      });
      track({ type: "feedback", helpful });
    } catch { /* feedback is best-effort */ }
    finally { setSubmitting(false); }
  }

  if (stage === "done") {
    return (
      <div role="status" aria-live="polite" className="flex items-center gap-2 rounded-lg border border-[var(--status-ok-fg)] bg-[var(--status-ok-bg)] px-4 py-3 text-base font-bold text-[var(--status-ok-fg)]">
        <Check className="size-5" aria-hidden /> {t("thanks")}
      </div>
    );
  }

  return (
    <div className="rounded-card border border-default bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-base font-extrabold text-ink">{t("question")}</span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => { void send(true); setStage("done"); }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-default bg-canvas px-4 py-2 text-sm font-semibold text-ink-2 transition hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ThumbsUp className="size-4" aria-hidden /> {t("yes")}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => setStage("reason")}
            aria-expanded={stage === "reason"}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-default bg-canvas px-4 py-2 text-sm font-semibold text-ink-2 transition hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ThumbsDown className="size-4" aria-hidden /> {t("no")}
          </button>
        </div>
      </div>

      {stage === "reason" ? (
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e) => { e.preventDefault(); void send(false, reason || "other"); setStage("done"); }}
        >
          <fieldset>
            <legend className="mb-2 text-sm font-bold text-muted">{t("reasonPrompt")}</legend>
            <div className="flex flex-wrap gap-2">
              {REASONS.map((r) => (
                <label key={r.id} className={`cursor-pointer rounded-pill border px-3.5 py-1.5 text-sm ${reason === r.id ? "border-primary bg-surface-hover text-primary" : "border-default text-ink-2"}`}>
                  <input type="radio" name="reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} className="sr-only" />
                  {t(`reasons.${r.key}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="text-sm">
            <span className="sr-only">{t("noteLabel")}</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder={t("notePlaceholder")}
              className="w-full rounded-input border border-default p-3 text-base outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            />
          </label>
          <button type="submit" disabled={submitting} className="min-h-[44px] self-start rounded-pill bg-action px-5 py-2 text-sm font-semibold text-action-fg transition hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            {t("submit")}
          </button>
        </form>
      ) : null}
    </div>
  );
}
