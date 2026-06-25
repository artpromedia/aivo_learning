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
      <div className="flex items-center gap-2 rounded-[14px] border border-[#D6F0E2] bg-[#F1FBF6] px-4 py-3 text-[15px] font-bold text-[#15803D]">
        <Check className="size-5" aria-hidden /> {t("thanks")}
      </div>
    );
  }

  return (
    <div className="rounded-[16px] border border-[#EFEAF8] bg-[#FBFAFE] p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[15px] font-extrabold text-ink">{t("question")}</span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => { void send(true); setStage("done"); }}
            className="hit-target inline-flex items-center gap-1.5 rounded-pill border border-[#E6E0F4] bg-white px-4 py-2 text-sm font-bold text-[#3A3553] hover:border-primary hover:text-primary"
          >
            <ThumbsUp className="size-4" aria-hidden /> {t("yes")}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => setStage("reason")}
            aria-expanded={stage === "reason"}
            className="hit-target inline-flex items-center gap-1.5 rounded-pill border border-[#E6E0F4] bg-white px-4 py-2 text-sm font-bold text-[#3A3553] hover:border-primary hover:text-primary"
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
            <legend className="mb-2 text-sm font-bold text-[#5B5470]">{t("reasonPrompt")}</legend>
            <div className="flex flex-wrap gap-2">
              {REASONS.map((r) => (
                <label key={r.id} className={`cursor-pointer rounded-pill border px-3.5 py-1.5 text-sm ${reason === r.id ? "border-primary bg-[#F3EEFE] text-primary" : "border-[#E6E0F4] text-[#3A3553]"}`}>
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
              className="w-full rounded-[12px] border border-[#E6E0F4] p-3 text-[15px] outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            />
          </label>
          <button type="submit" disabled={submitting} className="self-start rounded-pill bg-gradient-primary px-5 py-2 text-sm font-semibold text-white shadow-purple">
            {t("submit")}
          </button>
        </form>
      ) : null}
    </div>
  );
}
