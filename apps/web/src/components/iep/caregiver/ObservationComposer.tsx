"use client";

/**
 * ObservationComposer — the caregiver's advisory observation capture
 * (AivoIEPMobile.dc.html caregiver mode, ADR 0010). Observations append to the
 * family-svc ledger as caregiver-reported evidence the team can cite; the
 * entry shown as "shared" is always the SERVER-confirmed record, and a failed
 * send preserves the draft for retry — nothing is silently dropped or faked.
 */

import * as React from "react";
import { AlertTriangle, Send } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { formatDate } from "@/lib/time";
import { cn } from "@/lib/cn";
import { Card } from "@/components/primitives/Card";
import { useToast } from "@/components/primitives/Toast";

const TAGS: Array<{ id: string; glyph: string; label: string }> = [
  { id: "home_routine", glyph: "🏠", label: "Home routine" },
  { id: "homework", glyph: "📚", label: "Homework" },
  { id: "mood", glyph: "🙂", label: "Mood" },
  { id: "sleep", glyph: "😴", label: "Sleep" },
  { id: "wins", glyph: "🌟", label: "A win" },
];

export function ObservationComposer({ learnerId }: { learnerId: string }) {
  const { toast } = useToast();
  const recent = useResult(() => api.listObservations(learnerId), [learnerId]);
  const [tag, setTag] = React.useState<string | null>(null);
  const [notes, setNotes] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState("");
  // Server-confirmed appends from THIS session, newest first.
  const [confirmed, setConfirmed] = React.useState<api.LearnerObservation[]>([]);

  const send = async () => {
    const body = notes.trim();
    if (!body || sending) return;
    setSending(true);
    setError("");
    const res = await api.createObservation({ learnerId, notes: body, category: tag ?? undefined });
    setSending(false);
    if (res.status === "success" && res.data) {
      // Only the server's stored record is appended — never an optimistic copy.
      setConfirmed((prev) => [res.data!, ...prev]);
      setNotes("");
      setTag(null);
      toast("Shared with the team.", { tone: "success" });
    } else {
      // The draft stays in the textarea; Retry re-sends the same text.
      setError(res.error?.message || "Couldn't share that observation. Your note is kept — try again.");
    }
  };

  const shared = [...confirmed, ...(recent.data ?? []).filter((o) => !confirmed.some((c) => c.id === o.id))];

  return (
    <Card className="rounded-[22px]">
      <h3 className="font-heading text-[17px] font-semibold text-ink">Share an observation</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-muted">
        What you see at home helps the team. Observations are logged as caregiver-reported evidence — visible to the team and the parent.
      </p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Observation tags">
        {TAGS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tag === t.id}
            onClick={() => setTag((cur) => (cur === t.id ? null : t.id))}
            className={cn(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border-[1.5px] px-3.5 text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
              tag === t.id ? "border-primary bg-primary/10 text-primary-dark" : "border-default bg-card text-muted-strong hover:bg-surface",
            )}
          >
            <span aria-hidden>{t.glyph}</span> {t.label}
          </button>
        ))}
      </div>
      <textarea
        rows={3}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="E.g., Used the break card during homework today, then finished all of it…"
        aria-label="Your observation"
        className="mt-3 w-full resize-y rounded-[12px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />
      <div className="mt-2.5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={sending || !notes.trim()}
          onClick={() => void send()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill bg-gradient-primary px-5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Send className="size-4" aria-hidden /> {error ? "Retry sharing" : "Share with team"}
        </button>
        {/* The 15-minute window is enforced server-side (family-svc
            observations route) — surface it so the limit is never a surprise. */}
        <span className="text-[12px] text-muted">
          Logs as 🏠 caregiver-reported evidence · you can edit for 15 minutes after sharing.
        </span>
      </div>
      {error && (
        <p role="alert" className="mt-2.5 flex items-start gap-2 rounded-[12px] bg-rose-50 px-3.5 py-2.5 text-[13px] font-bold text-rose-700">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </p>
      )}
      <span aria-live="polite" role="status" className="sr-only">
        {confirmed.length > 0 ? "Observation shared with the team." : ""}
      </span>
      {shared.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2" aria-label="Shared observations">
          {shared.slice(0, 5).map((o) => (
            <li key={o.id} className="rounded-[13px] border border-subtle px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-extrabold text-muted">
                {o.category && <span className="rounded-pill bg-surface px-2 py-0.5">{TAGS.find((t) => t.id === o.category)?.label ?? o.category}</span>}
                <span>✓ Shared{o.date ? ` · ${formatDate(o.date)}` : ""}</span>
              </div>
              <p className="mt-1 text-[13px] leading-[1.55] text-ink-2">{o.notes}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
