"use client";

/**
 * ObservationComposer — the caregiver's advisory observation capture
 * (AivoIEPMobile.dc.html caregiver mode, ADR 0010). Observations append to the
 * family-svc ledger as caregiver-reported evidence the team can cite; the
 * entry shown as "shared" is always the SERVER-confirmed record, and a failed
 * send preserves the draft for retry — nothing is silently dropped or faked.
 */

import * as React from "react";
import { AlertTriangle, BookOpen, Check, Home, Moon, Send, Smile, Star, type LucideIcon } from "lucide-react";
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
const TAG_ICONS: Record<string, LucideIcon> = {
  home_routine: Home,
  homework: BookOpen,
  mood: Smile,
  sleep: Moon,
  wins: Star,
};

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
    <Card className="rounded-lg">
      <h3 className="font-heading text-lg font-semibold text-ink">Share an observation</h3>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        What you see at home helps the team. Observations are logged as caregiver-reported evidence — visible to the team and the parent.
      </p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Observation tags">
        {TAGS.map((t) => {
          const Icon = TAG_ICONS[t.id];
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={tag === t.id}
              onClick={() => setTag((cur) => (cur === t.id ? null : t.id))}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border px-3.5 text-sm font-extrabold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
                tag === t.id ? "border-action bg-surface text-ink" : "border-default bg-card text-ink-2 hover:bg-surface",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {t.label}
            </button>
          );
        })}
      </div>
      <textarea
        rows={3}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="E.g., Used the break card during homework today, then finished all of it…"
        aria-label="Your observation"
        className="mt-3 w-full resize-y rounded-sm border border-default bg-card px-3.5 py-2.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      />
      <div className="mt-2.5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={sending || !notes.trim()}
          onClick={() => void send()}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-sm bg-action px-4 text-sm font-bold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Send className="size-4" aria-hidden /> {error ? "Retry sharing" : "Share with team"}
        </button>
        {/* The 15-minute window is enforced server-side (family-svc
            observations route) — surface it so the limit is never a surprise. */}
        <span className="text-xs text-muted">
          Logs as caregiver-reported evidence · you can edit for 15 minutes after sharing.
        </span>
      </div>
      {error && (
        <p role="alert" className="mt-2.5 flex items-start gap-2 rounded-lg bg-rose-50 px-3.5 py-2.5 text-sm font-bold text-rose-700">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </p>
      )}
      <span aria-live="polite" role="status" className="sr-only">
        {confirmed.length > 0 ? "Observation shared with the team." : ""}
      </span>
      {shared.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2" aria-label="Shared observations">
          {shared.slice(0, 5).map((o) => (
            <li key={o.id} className="rounded-md border border-default px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-ink-2">
                {o.category && <span className="rounded-sm bg-surface px-2 py-0.5">{TAGS.find((t) => t.id === o.category)?.label ?? o.category}</span>}
                <span className="inline-flex items-center gap-1"><Check className="size-3.5" aria-hidden />Shared{o.date ? ` · ${formatDate(o.date)}` : ""}</span>
              </div>
              <p className="mt-1 text-sm leading-[1.55] text-ink-2">{o.notes}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
