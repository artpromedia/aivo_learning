"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import { TherapistContextSwitcher } from "@/components/therapist/TherapistContextSwitcher";
import { useTherapistScope } from "@/components/therapist/TherapistScope";
import { Loading } from "@/components/states/Loading";

export default function TherapistNotesPage() {
  const t = useTranslations("therapist.notes");
  const tc = useTranslations("common");
  const { status, has, activeLearner, nameFor } = useTherapistScope();
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<"saved" | "failed" | null>(null);

  if (status === "loading") return <Loading label={tc("states.loading")} card />;
  const allowed = has("therapist.notes.write");

  return (
    <div>
      <TherapistContextSwitcher />
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[14px] text-muted">
        {activeLearner
          ? t("forLearner", { learner: nameFor(activeLearner.learnerId) ?? tc("nameUnavailable") })
          : t("selectLearner")}
      </p>

      {!allowed ? (
        <div className="mt-5 rounded-[18px] border border-default bg-card p-5">
          <div className="mb-2 flex items-center gap-2 text-[13px] font-extrabold text-muted">
            <Lock className="size-4" aria-hidden /> {t("lockedTitle")}
          </div>
          <p className="text-[13px] text-muted">{t("lockedBody")}</p>
        </div>
      ) : (
        <form
          className="mt-5 rounded-[18px] border border-default bg-card p-5 shadow-card"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!activeLearner) return;
            setBusy(true);
            setFeedback(null);
            try {
              // family-svc's insight endpoint requires `insightText` — the
              // previous {kind, text} payload was rejected with 400 on every
              // save. `source` keeps the note's clinical origin queryable.
              const res = await fetch(
                `/api/bff/family/api/family/collaboration/${activeLearner.learnerId}/insight`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  credentials: "include",
                  body: JSON.stringify({ insightText: note, domain: "Therapy", source: "therapy_note" }),
                },
              );
              if (!res.ok) {
                setFeedback("failed");
              } else {
                setFeedback("saved");
                setNote("");
              }
            } catch {
              // Network/transport failure — surface it instead of leaving the
              // form silently stuck (the request never reached the backend).
              setFeedback("failed");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label htmlFor="therapy-note" className="block text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">
            {t("noteLabel")}
          </label>
          <textarea
            id="therapy-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-2 h-40 w-full rounded-[10px] border border-default bg-surface p-3 text-[14px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            placeholder={t("placeholder")}
            required
          />
          <div className="mt-3 flex items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="rounded-[10px] bg-primary px-4 py-2 text-[13px] font-extrabold text-white disabled:opacity-50"
            >
              {busy ? t("saving") : t("save")}
            </button>
            {feedback && (
              <span
                className={
                  "text-[12.5px] font-extrabold " +
                  (feedback === "saved" ? "text-emerald-600" : "text-rose-700")
                }
              >
                {feedback === "saved" ? t("saved") : t("saveFailed")}
              </span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
