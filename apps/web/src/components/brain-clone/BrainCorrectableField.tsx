"use client";

/**
 * BrainCorrectableField — one profile field row on the parent lens, with the
 * "Suggest a correction" affordance (design handoff §7: "corrections keep their
 * source and AIVO inferences are labeled").
 *
 * Three truths this row is responsible for:
 *
 *   1. AIVO-inferred values are LABELED as inferences — it reuses the existing
 *      `BrainInsightChip` "AIVO inference" chip (SOURCE_LABELS verbatim, slate
 *      styling) rather than inventing a second inference badge.
 *   2. A submitted correction is shown ON its field, sourced and pending
 *      ("Your correction — under review"). It NEVER replaces the value: the
 *      governed profile changes only through authorized review, so the row
 *      keeps showing what lessons actually use.
 *   3. The form only appears when a real write path is wired (`onSubmit`);
 *      without one the row is a plain, honest read.
 */

import * as React from "react";
import { Pencil } from "lucide-react";
import type { BrainProfileCorrection } from "@/lib/api/brain-corrections";
import { BrainInsightChip } from "./BrainInsightChip";

export interface BrainCorrectableFieldCopy {
  suggest: string;
  cancel: string;
  submit: string;
  submitting: string;
  valueLabel: string;
  valuePlaceholder: string;
  noteLabel: string;
  notePlaceholder: string;
  /** Source label on a correction this parent submitted. */
  yoursUnderReview: string;
  /** Source label on a correction someone else on the team submitted. */
  teamUnderReview: string;
  /** The invariant, stated to the parent. */
  reviewExplainer: string;
  required: string;
  error: string;
}

export const DEFAULT_CORRECTION_COPY: BrainCorrectableFieldCopy = {
  suggest: "Suggest a correction",
  cancel: "Cancel",
  submit: "Send for review",
  submitting: "Sending…",
  valueLabel: "What it should say",
  valuePlaceholder: "The value you'd expect here",
  noteLabel: "Add a note (optional)",
  notePlaceholder: "Anything that helps the review — what you've seen at home…",
  yoursUnderReview: "Your correction — under review",
  teamUnderReview: "A correction from your team — under review",
  reviewExplainer:
    "Corrections are reviewed before anything changes — lessons keep using the approved profile until then.",
  required: "Add the corrected value first.",
  error: "We couldn't send that correction. Please try again.",
};

export interface CorrectionSubmission {
  fieldPath: string;
  correctedValue: string;
  originalValue: string;
  note?: string;
}

export interface BrainCorrectableFieldProps {
  /** Dotted profile path, e.g. "attention.breakStyle" — the correction's key. */
  fieldPath: string;
  label: string;
  value: string;
  /** True when the rendered value is an AIVO inference (labeled, never as a human source). */
  isInference?: boolean;
  /** Corrections recorded against this field that are still under review. */
  corrections?: BrainProfileCorrection[];
  /** Omit to render a read-only row (no write path served). */
  onSubmit?: (input: CorrectionSubmission) => Promise<boolean>;
  copy?: Partial<BrainCorrectableFieldCopy>;
  /** Renders the value with the caller's own emphasis (defaults to bold ink). */
  valueClassName?: string;
  /**
   * Richer presentation of the SAME value (e.g. a chip cloud). When present it
   * replaces the plain value text; `value` still travels with the correction as
   * the before-value, so the two can never drift apart.
   */
  valueContent?: React.ReactNode;
}

export function BrainCorrectableField({
  fieldPath,
  label,
  value,
  isInference = false,
  corrections = [],
  onSubmit,
  copy,
  valueClassName,
  valueContent,
}: BrainCorrectableFieldProps) {
  const c = { ...DEFAULT_CORRECTION_COPY, ...copy };
  const [open, setOpen] = React.useState(false);
  const [corrected, setCorrected] = React.useState("");
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);

  const domId = `bc-field-${fieldPath.replace(/[^a-zA-Z0-9]+/g, "-")}`;

  const openForm = () => {
    setCorrected("");
    setNote("");
    setProblem(null);
    setOpen(true);
  };

  const send = async () => {
    const next = corrected.trim();
    if (!next) {
      setProblem(c.required);
      return;
    }
    setSaving(true);
    setProblem(null);
    const okResult = await onSubmit?.({
      fieldPath,
      correctedValue: next,
      originalValue: value,
      ...(note.trim() ? { note: note.trim() } : {}),
    });
    setSaving(false);
    if (okResult) {
      setOpen(false);
      setCorrected("");
      setNote("");
    } else {
      setProblem(c.error);
    }
  };

  return (
    <div className="flex flex-col gap-1" data-testid={`correctable-${fieldPath}`}>
      {valueContent ? (
        <>
          <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
            <span className="text-muted">{label}</span>
            {isInference && <BrainInsightChip kind="source" sourceType="system_inference" />}
          </div>
          <div>{valueContent}</div>
        </>
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[13px]">
          <span className="text-muted">{label}</span>
          <span className="flex flex-wrap items-center justify-end gap-1.5">
            <span className={valueClassName ?? "font-bold text-ink"}>{value}</span>
            {isInference && <BrainInsightChip kind="source" sourceType="system_inference" />}
          </span>
        </div>
      )}

      {corrections.map((corr) => (
        <div
          key={corr.id}
          className="rounded-[10px] border border-amber-200 bg-amber-50/70 px-2.5 py-1.5"
          data-testid={`correction-${corr.id}`}
        >
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
            {corr.submittedByYou ? c.yoursUnderReview : c.teamUnderReview}
          </span>
          {corr.correctedValue && (
            <span className="ml-2 text-[12.5px] font-semibold text-amber-900">
              {corr.correctedValue}
            </span>
          )}
          {corr.note && <p className="mt-1 text-[12px] text-amber-900/90">{corr.note}</p>}
        </div>
      ))}

      {onSubmit && !open && (
        <div>
          <button
            type="button"
            onClick={openForm}
            aria-expanded={false}
            aria-controls={`${domId}-form`}
            className="inline-flex items-center gap-1 rounded-full px-1 py-0.5 text-[11.5px] font-extrabold text-primary-dark hover:underline"
          >
            <Pencil className="size-3" aria-hidden />
            {c.suggest}
          </button>
        </div>
      )}

      {onSubmit && open && (
        <div
          id={`${domId}-form`}
          className="flex flex-col gap-2 rounded-[10px] border border-subtle bg-surface px-2.5 py-2"
        >
          <div>
            <label htmlFor={`${domId}-value`} className="mb-1 block text-[12px] font-extrabold text-muted-strong">
              {c.valueLabel}
            </label>
            <input
              id={`${domId}-value`}
              value={corrected}
              onChange={(e) => setCorrected(e.target.value)}
              placeholder={c.valuePlaceholder}
              maxLength={500}
              className="w-full rounded-input border-[1.5px] border-default bg-card px-2.5 py-1.5 text-[13px] text-ink outline-none placeholder:text-muted-faint focus:border-primary"
            />
          </div>
          <div>
            <label htmlFor={`${domId}-note`} className="mb-1 block text-[12px] font-extrabold text-muted-strong">
              {c.noteLabel}
            </label>
            <textarea
              id={`${domId}-note`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={2000}
              placeholder={c.notePlaceholder}
              className="w-full rounded-input border-[1.5px] border-default bg-card px-2.5 py-1.5 text-[13px] text-ink outline-none placeholder:text-muted-faint focus:border-primary"
            />
          </div>
          <p className="text-[11.5px] text-muted-strong">{c.reviewExplainer}</p>
          {problem && (
            <p role="alert" className="text-[12px] font-bold text-rose-600">
              {problem}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void send()}
              disabled={saving}
              className="rounded-full bg-gradient-primary px-3 py-1.5 text-[12px] font-extrabold text-white disabled:opacity-60"
            >
              {saving ? c.submitting : c.submit}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full border border-subtle bg-card px-3 py-1.5 text-[12px] font-extrabold text-muted-strong"
            >
              {c.cancel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default BrainCorrectableField;
