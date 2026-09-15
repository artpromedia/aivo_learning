"use client";

/**
 * ProfileVersionTimeline — BD-05 (design_handoff_main_brain doc 05 §G).
 *
 * The learner's canonical adaptive-profile history as a quiet, read-only
 * timeline: one row per revision, newest first, each naming its TRIGGER in
 * the design's vocabulary (baseline · new evidence · applied recommendation)
 * and its review state. Rows are summaries served by assessment-svc — no
 * profile contents, nothing derived client-side.
 *
 * Quiet-surface contract (same as AdaptationExplainabilityCard): while
 * loading, on error, or with no history the component renders NOTHING —
 * parents never see an error card here, and an empty timeline is never
 * fabricated.
 */
import * as React from "react";
import { History } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import {
  listProfileRevisions,
  type ProfileRevisionSummary,
} from "@/lib/api/profile-revisions";

/** Trigger vocabulary (doc 05 §G). Unknown reasons render the raw reason. */
const TRIGGER_LABEL: Record<string, string> = {
  baseline: "From the baseline",
  evidence_synthesis: "From new assessment evidence",
  recommendation_effect: "From an approved recommendation",
};

const STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  approved: { label: "Active", tone: "bg-emerald-50 text-emerald-700" },
  pending_review: { label: "Awaiting review", tone: "bg-sky-50 text-sky-700" },
  superseded: { label: "Superseded", tone: "bg-slate-100 text-slate-600" },
  rejected: { label: "Not adopted", tone: "bg-amber-50 text-amber-700" },
};

function when(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function Row({ revision }: { revision: ProfileRevisionSummary }) {
  const trigger = TRIGGER_LABEL[revision.revisionReason] ?? revision.revisionReason;
  const status = STATUS_LABEL[revision.reviewStatus] ?? {
    label: revision.reviewStatus,
    tone: "bg-slate-100 text-slate-600",
  };
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-[11px] border border-subtle bg-surface px-3.5 py-2.5">
      <span className="text-[13px] font-extrabold text-ink">v{revision.profileVersion}</span>
      <span className="text-[12.5px] text-muted-strong">{trigger}</span>
      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${status.tone}`}>
        {status.label}
      </span>
      <span className="ml-auto text-[11.5px] text-muted-faint">
        {when(revision.reviewedAt ?? revision.createdAt)}
      </span>
    </li>
  );
}

export function ProfileVersionTimeline({ learnerId }: { learnerId: string }) {
  // Stay pending until the learner id resolves — never emit /learners//… .
  const revisions = useResult(
    () => listProfileRevisions(learnerId),
    [learnerId],
    { enabled: Boolean(learnerId), identity: learnerId },
  );

  if (revisions.status !== "success") return null;
  const rows = revisions.data ?? [];
  if (rows.length === 0) return null;

  return (
    <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-1 flex items-center gap-2.5 font-heading text-[15px] font-bold text-ink">
        <History className="size-[17px] text-primary" aria-hidden />
        Learning profile history
      </div>
      <p className="mb-3 text-[12.5px] text-muted-faint">
        Every version is kept — what triggered it and whether it is the one lessons use.
      </p>
      <ul className="flex flex-col gap-2">
        {rows.slice(0, 8).map((r) => (
          <Row key={r.id} revision={r} />
        ))}
      </ul>
    </section>
  );
}
