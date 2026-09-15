"use client";

/**
 * The typed field editor that replaces the raw-JSON textarea (GL-F12,
 * design pack D06 §01 "no JSON anywhere in the flow").
 *
 * One card per proposed change. Each editable field gets a control matched
 * to its type — text, long text, number with its unit and bounds, a select
 * for a closed vocabulary, a checkbox for a boolean, a date input — and the
 * reviewer's edits are written back onto a clone of the canonical patch by
 * ./patch-editors.ts. A patch kind this build cannot represent as fields
 * renders a read-only plain-language summary; D06 is explicit that an
 * unknown change type must never become an editable JSON box.
 *
 * What the reviewer sees for every change, editable or not: the AI's
 * proposal, whether they have changed it, and a one-click revert to the
 * original. The AI's version is never overwritten in place — it is the
 * record of what was proposed.
 */
import * as React from "react";
import { RotateCcw } from "lucide-react";
import type { IepPatch } from "@aivo/iep-contracts";
import {
  editorSpecFor,
  readValue,
  validateFields,
  writeValue,
  type FieldProblem,
  type FieldSpec,
} from "./patch-editors";

export interface PatchFieldEditorProps {
  /** The AI's proposal, preserved verbatim for the record. */
  original: IepPatch;
  /** The current (possibly edited) patch. */
  value: IepPatch;
  onChange: (next: IepPatch) => void;
  index: number;
  disabled?: boolean;
}

const labelCls = "text-[12px] font-extrabold text-ink-2";
const inputCls =
  "w-full rounded-md border border-default bg-surface p-2.5 text-[13px] text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60";

export function PatchFieldEditor({
  original,
  value,
  onChange,
  index,
  disabled,
}: PatchFieldEditorProps) {
  const spec = editorSpecFor(value);
  const edited = React.useMemo(
    () => JSON.stringify(original) !== JSON.stringify(value),
    [original, value],
  );
  const problems: FieldProblem[] =
    spec.kind === "fields" ? validateFields(spec, value) : [];
  const problemFor = (path: string) => problems.find((p) => p.path === path);

  if (spec.kind === "unsupported") {
    return (
      <div
        className="rounded-input border border-dashed border-amber-300 bg-amber-50/60 p-3.5"
        data-testid={`patch-unsupported-${index}`}
      >
        <h4 className="text-[13px] font-extrabold text-amber-900">
          {index + 1}. {spec.label}
        </h4>
        <p className="mt-1 text-[12.5px] font-bold text-amber-900">
          A change we can&apos;t edit as fields yet
        </p>
        <p className="mt-1 text-[12.5px] text-ink-2">{spec.summary}</p>
        <p className="mt-2 text-[12px] text-muted">
          You can read this proposal and approve, defer or reject it as written, but it
          cannot be edited here. Editing it blind is not offered on purpose.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-input border border-default bg-card p-3.5" data-testid={`patch-editor-${index}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[13px] font-extrabold text-ink">
          {index + 1}. {spec.label}
        </h4>
        {edited ? (
          <div className="flex items-center gap-2">
            <span className="rounded-pill bg-primary/10 px-2.5 py-0.5 text-[11px] font-extrabold text-primary-dark">
              Edited by you
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(original)}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-input px-2 text-[12px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              Revert to the AI&apos;s version
            </button>
          </div>
        ) : null}
      </div>

      <div className="mt-2.5 flex flex-col gap-3">
        {spec.fields.map((field) => (
          <Field
            key={field.path}
            field={field}
            patch={value}
            original={original}
            onChange={onChange}
            disabled={disabled}
            problem={problemFor(field.path)}
            index={index}
          />
        ))}
      </div>

      {spec.readOnlyNote ? (
        <p className="mt-2.5 text-[12px] text-muted">{spec.readOnlyNote}</p>
      ) : null}
    </div>
  );
}

function Field({
  field,
  patch,
  original,
  onChange,
  disabled,
  problem,
  index,
}: {
  field: FieldSpec;
  patch: IepPatch;
  original: IepPatch;
  onChange: (next: IepPatch) => void;
  disabled?: boolean;
  problem?: FieldProblem;
  index: number;
}) {
  const id = `patch-${index}-${field.path.replace(/\./g, "-")}`;
  const raw = readValue(patch, field.path);
  const proposed = readValue(original, field.path);
  const set = (next: unknown) => onChange(writeValue(patch, field.path, next));
  const describedBy = [problem ? `${id}-error` : null, field.hint ? `${id}-hint` : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      <label htmlFor={id} className={labelCls}>
        {field.label}
        {field.required ? <span aria-hidden className="ml-0.5 text-red-600">*</span> : null}
      </label>

      {field.kind === "longtext" ? (
        <textarea
          id={id}
          className={`${inputCls} mt-1 min-h-[80px]`}
          value={typeof raw === "string" ? raw : ""}
          disabled={disabled}
          required={field.required}
          aria-invalid={problem ? true : undefined}
          aria-describedby={describedBy || undefined}
          onChange={(e) => set(e.target.value)}
        />
      ) : field.kind === "number" ? (
        <div className="mt-1 flex items-center gap-2">
          <input
            id={id}
            type="number"
            inputMode="numeric"
            className={`${inputCls} max-w-[9rem]`}
            value={typeof raw === "number" ? String(raw) : ""}
            min={field.min}
            max={field.max}
            disabled={disabled}
            required={field.required}
            aria-invalid={problem ? true : undefined}
            aria-describedby={describedBy || undefined}
            onChange={(e) => {
              // An empty box is UNSET, not 0 — a service of "0 minutes" is a
              // different clinical claim from "not filled in yet", and
              // validateFields reports the required-field problem.
              const text = e.target.value;
              set(text.trim() === "" ? undefined : Number(text));
            }}
          />
          {field.unit ? <span className="text-[12.5px] font-bold text-muted">{field.unit}</span> : null}
        </div>
      ) : field.kind === "boolean" ? (
        <div className="mt-1 flex items-center gap-2">
          <input
            id={id}
            type="checkbox"
            className="size-5 rounded border-default focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2"
            checked={raw === true}
            disabled={disabled}
            aria-describedby={describedBy || undefined}
            onChange={(e) => set(e.target.checked)}
          />
          <span className="text-[13px] text-ink-2">{raw === true ? "Yes" : "No"}</span>
        </div>
      ) : field.kind === "enum" ? (
        <select
          id={id}
          className={`${inputCls} mt-1`}
          value={typeof raw === "string" ? raw : ""}
          disabled={disabled}
          required={field.required}
          aria-invalid={problem ? true : undefined}
          aria-describedby={describedBy || undefined}
          onChange={(e) => set(e.target.value)}
        >
          {/* No silent default: an unset value stays visibly unset. */}
          <option value="">Choose…</option>
          {(field.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          type={field.kind === "date" ? "date" : "text"}
          className={`${inputCls} mt-1`}
          value={typeof raw === "string" ? raw : ""}
          disabled={disabled}
          required={field.required}
          aria-invalid={problem ? true : undefined}
          aria-describedby={describedBy || undefined}
          onChange={(e) => set(e.target.value)}
        />
      )}

      {field.hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[12px] text-muted">
          {field.hint}
        </p>
      ) : null}
      {problem ? (
        <p id={`${id}-error`} role="alert" className="mt-1 text-[12px] font-extrabold text-red-700">
          {problem.message}
        </p>
      ) : null}
      {/* The AI's own value stays visible once the reviewer changes it, so
          the proposal being modified is never hidden behind the edit. */}
      {JSON.stringify(raw) !== JSON.stringify(proposed) ? (
        <p className="mt-1 text-[12px] text-muted">
          AI proposed: <span className="font-bold text-ink-2">{displayValue(proposed, field)}</span>
        </p>
      ) : null}
    </div>
  );
}

function displayValue(value: unknown, field: FieldSpec): string {
  if (value === undefined || value === null || value === "") return "(not set)";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (field.kind === "enum" && typeof value === "string") {
    return field.options?.find((o) => o.value === value)?.label ?? value;
  }
  if (typeof value === "number") return field.unit ? `${value} ${field.unit}` : String(value);
  return String(value);
}
