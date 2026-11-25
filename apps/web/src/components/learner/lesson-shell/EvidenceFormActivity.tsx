"use client";

import * as React from "react";
import {
  EVIDENCE_FORM_MAX_ROWS,
  evidenceFormToLearnerWork,
  learnerWorkToEvidenceFormResponse,
  type AnswerResponse,
  type EvidenceForm,
  type EvidenceFormField,
  type EvidenceFormResponse,
  type EvidenceFormValue,
  type LearnerWork,
  type ResponseMethod,
} from "@aivo/lesson-shell/client";
import { responseInputMode } from "@/lib/lesson-shell/responseMethod";
import type { LessonSessionActions } from "@/lib/lesson-shell/useLessonSession";
import type { AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";

type Props = {
  form: EvidenceForm;
  stepId: string;
  planVersion: number;
  work?: LearnerWork | null;
  revision?: number;
  readOnly?: boolean;
  awaitingNext: boolean;
  responseMethod?: ResponseMethod | null;
  verdict?: AnswerResponse | null;
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: Parameters<import("./StepActivity").StepActivityProps["onAnswer"]>[1],
    opts?: { work?: NonNullable<import("@aivo/lesson-shell/client").AnswerRequest["work"]> },
  ) => Promise<AnswerResponse | AnswerNotSent | null>;
  onSaveDraft: LessonSessionActions["saveTaskDraft"];
  onNext: () => void;
};

const emptyResponse = (form: EvidenceForm): EvidenceFormResponse => ({
  formId: form.formId,
  version: form.version,
  values: Object.fromEntries(form.fields.map((field) => [field.id, field.kind === "table"
    ? { kind: "table", cells: Array.from({ length: field.rows ?? 1 }, () => Array.from({ length: field.cols ?? 1 }, () => "")) }
    : field.kind === "ordering" ? { kind: "ordering", order: (field.options ?? []).map((option) => option.id) }
    : field.kind === "interval" ? { kind: "interval", lower: "", upper: "" }
    : { kind: field.kind, value: "" }])) as EvidenceFormResponse["values"],
});

function fieldValue(field: EvidenceFormField, current: EvidenceFormValue | undefined): EvidenceFormValue {
  if (current?.kind === field.kind) return current;
  return emptyResponse({ formId: "evidence", version: 1, fields: [field], assistanceAllowed: false }).values[field.id];
}

function firstIncompleteField(form: EvidenceForm, values: EvidenceFormResponse["values"]): string | null {
  for (const field of form.fields) {
    if (field.optional) continue;
    const value = fieldValue(field, values[field.id]);
    if (value.kind === "number" || value.kind === "text") {
      if (!value.value.trim()) return field.id;
    } else if (value.kind === "interval") {
      if (!value.lower.trim()) return `${field.id}.lower`;
      if (!value.upper.trim()) return `${field.id}.upper`;
    } else if (value.kind === "table" && value.cells.every((row) => row.every((cell) => !cell.trim()))) {
      return field.id;
    } else if (value.kind === "ordering" && value.order.length === 0) {
      return field.id;
    }
  }
  return form.fields.find((field) => !field.optional)?.id ?? null;
}

export function EvidenceFormActivity({
  form, stepId, planVersion, work, revision = 0, readOnly = false, awaitingNext,
  responseMethod, verdict, onAnswer, onSaveDraft, onNext,
}: Props) {
  const [values, setValues] = React.useState<EvidenceFormResponse["values"]>(() =>
    work ? learnerWorkToEvidenceFormResponse(form, work).values : emptyResponse(form).values,
  );
  const revisionRef = React.useRef(revision);
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const refs = React.useRef<Record<string, HTMLInputElement | null>>({});
  const feedback = verdict?.workEvidence?.feedback;
  const reason = verdict?.workReceipt?.reasonCode ?? null;
  const targetId = feedback?.target.kind === "field" ? feedback.target.id : null;
  const focusTargetId = targetId ?? (
    reason === "blank_response" || reason === "incomplete_response"
      ? firstIncompleteField(form, values)
      : null
  );
  const lastFocusedVerdict = React.useRef<string | null>(null);
  const correctCopy = verdict?.workReceipt?.status === "independent"
    ? "Independent work recorded."
    : verdict?.feedback.toLowerCase().includes("independent") ? "Your work is recorded." : verdict?.feedback;
  const preferredMode = responseInputMode(responseMethod);
  const inputMode = preferredMode === "aac" || preferredMode === "switch" || preferredMode === "partner" || preferredMode === "look"
    ? preferredMode
    : "type";
  const setValue = React.useCallback((id: string, value: EvidenceFormValue) => {
    setValues((current) => ({ ...current, [id]: value }));
    setDirty(true);
  }, []);

  React.useEffect(() => {
    if (!verdict || !focusTargetId) return;
    const verdictKey = verdict.receipt?.receiptId ?? `${reason}:${verdict.advance}`;
    if (lastFocusedVerdict.current === verdictKey) return;
    lastFocusedVerdict.current = verdictKey;
    const input = refs.current[focusTargetId]
      ?? refs.current[focusTargetId.replace(/\.(lower|upper)$/, "")]
      ?? refs.current[`${focusTargetId}.lower`]
      ?? refs.current[`${focusTargetId}.upper`];
    input?.focus();
  }, [verdict, reason, focusTargetId]);

  React.useEffect(() => {
    if (readOnly || awaitingNext || verdict?.advance === true || submitting || saving || !dirty) return;
    const timer = window.setTimeout(() => {
      const workValue = evidenceFormToLearnerWork(form, { values }, { stepId, responseMode: inputMode });
      setDirty(false);
      setSaving(true);
      void onSaveDraft({
        stepId,
        binding: { planVersion },
        baseRevision: revisionRef.current,
        draft: {},
        work: workValue,
      }).then((result) => {
        if (result.kind === "saved" && typeof result.revision === "number") revisionRef.current = result.revision;
      }).finally(() => setSaving(false));
    }, 500);
    return () => window.clearTimeout(timer);
  }, [values, form, stepId, planVersion, onSaveDraft, readOnly, awaitingNext, dirty, inputMode, verdict?.advance, submitting, saving]);

  const submit = async () => {
    const value = evidenceFormToLearnerWork(form, { values }, { stepId, responseMode: inputMode });
    setDirty(false);
    setSubmitting(true);
    try {
      const result = await onAnswer({}, inputMode, {
        work: { binding: { planVersion }, baseRevision: revisionRef.current, value },
      });
      if (result && "result" in result && typeof result.workReceipt?.revision === "number") {
        revisionRef.current = result.workReceipt.revision;
      }
      if (!result || !("result" in result)) setDirty(true);
    } finally {
      setSubmitting(false);
    }
  };

  const revise = reason === "criterion_not_met" && verdict?.advance === false;
  const focusId = focusTargetId?.split(".")[0] ?? null;
  return (
    <section aria-label="Show your work" data-testid="evidence-form">
      <div className="space-y-4">
        {form.fields.map((field) => {
          const value = fieldValue(field, values[field.id]);
          const highlighted = focusId === field.id;
          const fieldClass = `w-full rounded-lg border px-3 py-2 text-base ${highlighted ? "border-amber-600 ring-2 ring-amber-300" : "border-slate-300"}`;
          const optional = field.optional ? <span className="ml-2 text-sm font-normal text-slate-600">(optional)</span> : null;
          const control = (id: string, label: string, text: string, change: (next: string) => void) => (
            <label className="block">
              <span className="mb-1 block font-semibold">{label}</span>
              <span className="flex items-center gap-2">
                <input ref={(node) => { refs.current[id] = node; }} aria-label={label} type="text" value={text}
                  disabled={readOnly || awaitingNext || verdict?.advance === true} onChange={(event) => change(event.target.value)} className={fieldClass} />
                {field.unit && <span aria-label={`Unit: ${field.unit}`}>{field.unit}</span>}
              </span>
            </label>
          );
          return <fieldset key={field.id} className="space-y-2 rounded-xl border border-slate-200 p-3" data-field-id={field.id}>
            <legend className="px-1 font-bold">{field.label}{optional}</legend>
            {field.kind === "number" && value.kind === "number" ? control(field.id, field.label, value.value, (text) => setValue(field.id, { kind: "number", value: text })) : null}
            {field.kind === "text" && value.kind === "text" ? control(field.id, field.label, value.value, (text) => setValue(field.id, { kind: "text", value: text })) : null}
            {field.kind === "interval" && value.kind === "interval" ? <>
              {control(`${field.id}.lower`, `Lower ${field.label}`, value.lower, (lower) => setValue(field.id, { ...value, lower }))}
              {control(`${field.id}.upper`, `Upper ${field.label}`, value.upper, (upper) => setValue(field.id, { ...value, upper }))}
            </> : null}
            {field.kind === "table" && value.kind === "table" ? <div className="overflow-x-auto">
              <table className="w-full border-collapse"><thead><tr><th scope="col" className="p-2" />
                {Array.from({ length: field.cols ?? 1 }, (_, col) => <th key={col} scope="col" className="p-2 text-left">{field.columns?.[col] ?? `Column ${col + 1}`}</th>)}
              </tr></thead><tbody>{value.cells.map((row, rowIndex) => <tr key={rowIndex}>
                <th scope="row" className="p-2 text-left">{field.rowLabels?.[rowIndex] ?? `Row ${rowIndex + 1}`}</th>
                {Array.from({ length: field.cols ?? 1 }, (_, col) => <td key={col} className="p-1">
                  <input ref={(node) => { refs.current[field.id] = node; }} aria-label={`${field.rowLabels?.[rowIndex] ?? `Row ${rowIndex + 1}`}, ${field.columns?.[col] ?? `Column ${col + 1}`}`}
                    value={row[col] ?? ""} disabled={readOnly || awaitingNext || verdict?.advance === true} onChange={(event) => {
                      const cells = value.cells.map((existing) => [...existing]);
                      cells[rowIndex][col] = event.target.value;
                      setValue(field.id, { kind: "table", cells });
                    }} className={fieldClass} />
                </td>)}
              </tr>)}</tbody></table>
              {field.rows === undefined && <div className="mt-2 flex gap-2">
                <button type="button" disabled={readOnly || awaitingNext || verdict?.advance === true || value.cells.length >= EVIDENCE_FORM_MAX_ROWS} onClick={() => setValue(field.id, { kind: "table", cells: [...value.cells, Array.from({ length: field.cols ?? 1 }, () => "")] })}>Add row</button>
                <button type="button" disabled={readOnly || awaitingNext || verdict?.advance === true || value.cells.length <= 1} onClick={() => setValue(field.id, { kind: "table", cells: value.cells.slice(0, -1) })}>Remove row</button>
              </div>}
            </div> : null}
            {field.kind === "ordering" && value.kind === "ordering" ? <ol className="space-y-2">
              {value.order.map((id, index) => {
                const option = field.options?.find((candidate) => candidate.id === id);
                return <li key={id} className="flex items-center gap-2 rounded-lg border p-2">
                  <span className="flex-1">{option?.label ?? id}</span>
                  <button type="button" aria-label={`Move ${option?.label ?? id} up`} disabled={readOnly || awaitingNext || verdict?.advance === true || index === 0} onClick={() => {
                    const order = [...value.order]; [order[index - 1], order[index]] = [order[index], order[index - 1]];
                    setValue(field.id, { kind: "ordering", order });
                  }}>Move up</button>
                  <button type="button" aria-label={`Move ${option?.label ?? id} down`} disabled={readOnly || awaitingNext || verdict?.advance === true || index === value.order.length - 1} onClick={() => {
                    const order = [...value.order]; [order[index + 1], order[index]] = [order[index], order[index + 1]];
                    setValue(field.id, { kind: "ordering", order });
                  }}>Move down</button>
                </li>;
              })}
            </ol> : null}
          </fieldset>;
        })}
      </div>
      {saving && <p role="status">Saving your work…</p>}
      {submitting && <p role="status">Submitting your work…</p>}
      {verdict && <>
        {reason === "criterion_not_met" && verdict.advance === false && <div role="status"><p>{feedback?.cue}</p><button type="button" onClick={() => { if (targetId) refs.current[targetId]?.focus(); }}>Revise</button></div>}
        {reason === "criterion_not_met" && verdict.advance === true && <p role="status">Saved. Let&apos;s keep going.</p>}
        {(reason === "blank_response" || reason === "incomplete_response") && verdict.advance === false && <div role="status"><p>{`Add a bit more to ${form.fields.find((field) => field.id === focusId)?.label ?? "your work"}`}</p><p>Nothing was scored.</p></div>}
        {(reason === "blank_response" || reason === "incomplete_response") && verdict.advance === true && <p role="status">Saved. We&apos;ll come back to this.</p>}
        {reason === "form_response_required" && <p role="status">Use the form to show your work.</p>}
        {(reason === "outside_rubric_review" || reason === "scorer_unavailable") && <p role="status">Your work is saved. It won&apos;t be marked wrong.</p>}
        {verdict.workReceipt?.status === "supported" && verdict.feedback && <p role="status">{verdict.feedback}</p>}
        {verdict.result === "correct" && correctCopy && <p role="status">{correctCopy}</p>}
      </>}
      <div className="mt-4 flex gap-3">
        {!readOnly && !awaitingNext && verdict?.advance !== true && <button type="button" disabled={submitting || saving} onClick={() => void submit()} className="rounded-lg bg-teal-700 px-5 py-3 font-bold text-white">Submit work</button>}
        {(readOnly || awaitingNext || (verdict?.advance && !revise)) && <button type="button" onClick={onNext} className="rounded-lg bg-teal-700 px-5 py-3 font-bold text-white">Next</button>}
      </div>
    </section>
  );
}
