"use client";

import * as React from "react";
import { Lock } from "lucide-react";
import { TherapistContextSwitcher } from "@/components/therapist/TherapistContextSwitcher";
import { useTherapistScope } from "@/components/therapist/TherapistScope";
import { Loading } from "@/components/states/Loading";

export default function TherapistNotesPage() {
  const { status, has, activeLearner } = useTherapistScope();
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  if (status === "loading") return <Loading label="…" card />;
  const allowed = has("therapist.notes.write");

  return (
    <div>
      <TherapistContextSwitcher />
      <h1 className="font-heading text-[28px] font-bold text-ink">Therapy notes</h1>
      <p className="mt-1 text-[14px] text-muted">
        {activeLearner ? `For learner ${activeLearner.learnerId.slice(0, 8)}…` : "Select a learner first."}
      </p>

      {!allowed ? (
        <div className="mt-5 rounded-[18px] border border-default bg-card p-5">
          <div className="mb-2 flex items-center gap-2 text-[13px] font-extrabold text-muted">
            <Lock className="size-4" aria-hidden /> Notes are not part of your current grant
          </div>
          <p className="text-[13px] text-muted">
            Therapy note writing is a sensitive (clinical) capability. Ask the inviting parent
            or your district admin to grant it.
          </p>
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
              const res = await fetch(
                `/api/bff/family/api/family/collaboration/${activeLearner.learnerId}/insight`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  credentials: "include",
                  body: JSON.stringify({ kind: "therapy_note", text: note }),
                },
              );
              if (!res.ok) {
                setFeedback("Could not save the note.");
              } else {
                setFeedback("Saved.");
                setNote("");
              }
            } catch {
              // Network/transport failure — surface it instead of leaving the
              // form silently stuck (the request never reached the backend).
              setFeedback("Could not save the note.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="block text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">
            Note
          </label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-2 h-40 w-full rounded-[10px] border border-default bg-surface p-3 text-[14px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            placeholder="Session observations, progress notes, recommendations…"
            required
          />
          <div className="mt-3 flex items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="rounded-[10px] bg-primary px-4 py-2 text-[13px] font-extrabold text-white disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save note"}
            </button>
            {feedback && (
              <span
                className={
                  "text-[12.5px] font-extrabold " +
                  (feedback === "Saved." ? "text-emerald-600" : "text-rose-700")
                }
              >
                {feedback}
              </span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
