"use client";

/**
 * BrainChangeSummary — S3 "AIVO found new insights" (doc 06 §11, doc 03 §8.5).
 *
 * Rules:
 *   • structural rows show the plain-language before→after panel ONLY when the BC-05
 *     `fieldDeltas` wire serves it — until then: summary + field names, nothing invented;
 *   • structural rows carry "Acknowledge change" — non-blocking (teaching continues), states the
 *     14-day window; mastery rows are quiet ("observed-only"); recommendation rows read
 *     "needs review — not active";
 *   • the source chip comes from the change-contract enum;
 *   • empty feed = "No changes since you approved" — rendered only from a CONFIRMED-empty feed.
 */

import * as React from "react";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import {
  ACK_EXPLAINER,
  ackDaysLeft,
  changeRowLabel,
  CHANGE_SOURCE_LABELS,
  type BrainProfileChangeRecord,
} from "@/lib/brain-clone";

export interface BrainChangeSummaryProps {
  learnerFirstName: string;
  changes: BrainProfileChangeRecord[];
  /** Approved revision shown in the empty state ("No changes since you approved vN"). */
  approvedRevision?: number;
  onAck: (changeId: string) => void | Promise<void>;
  ackPendingId?: string | null;
  onOpenIep?: () => void;
  /** Highlight a change arrived at via a `?change=:id` deep link. */
  highlightChangeId?: string;
}

function ChangeRow({
  change,
  highlight,
  onAck,
  ackPending,
}: {
  change: BrainProfileChangeRecord;
  highlight: boolean;
  onAck: (id: string) => void | Promise<void>;
  ackPending: boolean;
}) {
  const label = changeRowLabel(change.kind);
  const needsAck = change.requiresAck && !change.ackedAt;
  const daysLeft = needsAck ? ackDaysLeft(change, new Date()) : 0;

  return (
    <li
      id={`bc-change-${change.id}`}
      className={`rounded-[12px] border px-3.5 py-3 ${
        highlight
          ? "border-primary/50 bg-primary/5"
          : needsAck
            ? "border-amber-200 bg-amber-50/60"
            : "border-subtle bg-card"
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary-dark">
          {CHANGE_SOURCE_LABELS[change.source]}
        </span>
        {label && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">{label}</span>
        )}
        <span className="ml-auto text-[11px] text-muted-faint">
          {new Date(change.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })} · v
          {change.revision}
        </span>
      </div>

      <p className="mt-1.5 text-[13px] leading-relaxed text-ink">{change.summary}</p>

      {/* BC-05 before→after panel — renders ONLY when the wire serves plain-language deltas */}
      {change.fieldDeltas && change.fieldDeltas.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1 rounded-[10px] bg-surface px-3 py-2 text-[12.5px]">
          {change.fieldDeltas.map((fd) => (
            <li key={fd.path} className="flex flex-wrap items-center gap-1.5 text-muted-strong">
              <span className="font-semibold">{fd.path}:</span>
              <span>{fd.beforeLabel}</span>
              <ArrowRight className="size-3.5 text-muted-faint" aria-hidden />
              <span className="font-semibold text-ink">{fd.afterLabel}</span>
            </li>
          ))}
        </ul>
      ) : (
        change.fields.length > 0 && (
          <p className="mt-1.5 text-[12px] text-muted">Areas touched: {change.fields.join(", ")}</p>
        )
      )}

      {needsAck && (
        <div className="mt-2.5">
          <Button
            size="sm"
            shape="rounded"
            disabled={ackPending}
            onClick={() => void onAck(change.id)}
            aria-label={`Acknowledge change: ${change.summary}`}
          >
            Acknowledge change
          </Button>
          <p className="mt-1.5 text-[12px] text-muted">
            {ACK_EXPLAINER}
            {daysLeft > 0 ? ` We'll keep this here for ${daysLeft} more ${daysLeft === 1 ? "day" : "days"}.` : ""}
          </p>
        </div>
      )}
      {change.requiresAck && change.ackedAt && (
        <p className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-emerald-700">
          <Check className="size-3.5" aria-hidden /> Acknowledged{" "}
          {new Date(change.ackedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
        </p>
      )}
    </li>
  );
}

export function BrainChangeSummary({
  learnerFirstName,
  changes,
  approvedRevision,
  onAck,
  ackPendingId,
  onOpenIep,
  highlightChangeId,
}: BrainChangeSummaryProps) {
  const name = learnerFirstName.trim() || "your learner";
  const needingAck = changes.filter((c) => c.requiresAck && !c.ackedAt).length;

  return (
    <section aria-labelledby="bc-changes-heading" className="rounded-[14px] border border-subtle bg-card px-4 py-3.5">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4.5 text-primary" aria-hidden />
        <h2 id="bc-changes-heading" className="font-heading text-[14px] font-bold text-ink">
          AIVO found new insights about {name}
        </h2>
      </div>
      {needingAck > 0 && (
        <p className="mt-0.5 text-[12.5px] font-semibold text-amber-800">
          {needingAck} {needingAck === 1 ? "change needs" : "changes need"} your acknowledgement
        </p>
      )}

      {changes.length === 0 ? (
        <p className="mt-2 text-[13px] text-muted">
          No changes since you approved{approvedRevision != null ? ` v${approvedRevision}` : ""}.
        </p>
      ) : (
        <ul className="mt-2.5 flex flex-col gap-2.5">
          {changes.map((c) => (
            <ChangeRow
              key={c.id}
              change={c}
              highlight={c.id === highlightChangeId}
              onAck={onAck}
              ackPending={ackPendingId === c.id}
            />
          ))}
        </ul>
      )}

      {onOpenIep && (
        <p className="mt-2.5 text-[12px] text-muted-strong">
          IEP-governed items change only through the Living IEP review.{" "}
          <button type="button" className="font-bold text-primary underline underline-offset-2" onClick={onOpenIep}>
            Open the Living IEP
          </button>
        </p>
      )}
    </section>
  );
}

export default BrainChangeSummary;
