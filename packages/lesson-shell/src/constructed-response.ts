/**
 * constructed-response/v1: the form a learner fills in to show their own
 * work on a fresh independent check, and the response it produces.
 *
 * Two halves, kept in two modules:
 *   - THIS module is client-safe. It holds the evidence form a client mounts
 *     (`EvidenceForm`, served on the step as `evidenceForm`), the response
 *     value (`EvidenceFormResponse`), and the mapping between that value and
 *     the learner-work/v1 envelope it is saved and submitted in;
 *   - `constructed-response-scoring.ts` is server-held. It holds the
 *     definition (fields, criteria, accepted alternatives, review routing)
 *     and the scorer. Nothing in a definition reaches a client except the
 *     projection defined here.
 *
 * The form is the shape the front end asked for:
 *   { formId, version, fields: [{ id, kind, label, unit?, rows?, cols? }],
 *     assistanceAllowed: false }
 * plus four optional field keys a definition needs and that shape could not
 * carry: `options` (what an `ordering` field orders, by id and label, in a
 * served order that is never an accepted order), `columns` and `rowLabels`
 * (what a `table` field's columns and fixed rows are), and `optional` (a
 * field the learner may leave empty; it is saved and never read by a
 * criterion). A table without `rows` starts with one editable row.
 *
 * `assistanceAllowed` is the literal `false`: a form is served for a fresh
 * independent check. A step without `evidenceForm` makes no such claim and a
 * client shows none.
 *
 * A response rides in the existing `work` field (learner-work/v1), so a form
 * is drafted, restored and submitted through the same transactions as every
 * other piece of work:
 *   - `number`, `text` -> a `typed_step` part whose id is the field id;
 *   - `interval`       -> two `typed_step` parts, `<id>.lower`, `<id>.upper`;
 *   - `table`          -> one `typed_step` part per row, `<id>.r<n>`, its
 *                         cells joined by a tab;
 *   - `ordering`       -> a `placement` part whose id is the field id,
 *                         holding one `order` operation.
 * Numbers are kept as the text the learner typed (`6 m/s`, `6+h`, `-0.5`):
 * the server reads them, and what it cannot read is never called wrong.
 */
import { z } from "zod";
import { LEARNER_WORK_CONTRACT_VERSION, learnerWorkSchema, type LearnerWork, type LearnerWorkPart, type LearnerWorkResponseMode } from "./learner-work.js";

export const CONSTRUCTED_RESPONSE_CONTRACT_VERSION = "constructed-response/v1" as const;

export const EVIDENCE_FORM_FIELD_KINDS = ["number", "text", "table", "ordering", "interval"] as const;
export type EvidenceFormFieldKind = (typeof EVIDENCE_FORM_FIELD_KINDS)[number];

export const EVIDENCE_FORM_MAX_FIELDS = 12;
export const EVIDENCE_FORM_MAX_ROWS = 12;
export const EVIDENCE_FORM_MAX_COLS = 6;

const formId = z.string().regex(/^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/).max(80);
const fieldId = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
const optionId = z.string().min(1).max(60).regex(/^[A-Za-z0-9_:-]+$/);
const label = z.string().trim().min(1).max(200);

export const evidenceFormFieldSchema = z
  .object({
    id: fieldId,
    kind: z.enum(EVIDENCE_FORM_FIELD_KINDS),
    label,
    /** `number`, `interval`: the unit shown beside the input. The learner then types the number alone. */
    unit: z.string().trim().min(1).max(20).optional(),
    /** `table`: a fixed row count; absent lets the learner add and remove rows. */
    rows: z.number().int().min(1).max(EVIDENCE_FORM_MAX_ROWS).optional(),
    /** `table`: the grid width, required on a table and absent elsewhere. */
    cols: z.number().int().min(1).max(EVIDENCE_FORM_MAX_COLS).optional(),
    /** `table`: the column headings, one per column. */
    columns: z.array(label).max(EVIDENCE_FORM_MAX_COLS).optional(),
    /** `table`: fixed row headings, one per row, when the rows are named. */
    rowLabels: z.array(label).max(EVIDENCE_FORM_MAX_ROWS).optional(),
    /** `ordering`: what is ordered. Served in an order that is never an accepted one. */
    options: z.array(z.object({ id: optionId, label }).strict()).min(2).max(12).optional(),
    /** The learner may leave this field empty. It is saved and never read by a criterion. */
    optional: z.literal(true).optional(),
  })
  .strict()
  .superRefine((field, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    const table = field.kind === "table";
    if (table !== (field.cols !== undefined)) issue("cols", "cols are required on a table field, and only there");
    if (!table && (field.rows !== undefined || field.cols !== undefined || field.columns !== undefined || field.rowLabels !== undefined)) issue("kind", "rows, cols, columns and rowLabels belong to a table field");
    if (table && field.columns && field.columns.length !== field.cols) issue("columns", "one column heading per column");
    if (table && field.rowLabels && field.rowLabels.length !== field.rows) issue("rowLabels", "one row heading per row");
    if ((field.kind === "ordering") !== (field.options !== undefined)) issue("options", "options are given on an ordering field, and only there");
    if (field.options && new Set(field.options.map((option) => option.id)).size !== field.options.length) issue("options", "option ids must be unique");
    if (field.unit !== undefined && field.kind !== "number" && field.kind !== "interval") issue("unit", "a unit belongs to a number or an interval field");
  });
export type EvidenceFormField = z.infer<typeof evidenceFormFieldSchema>;

/** The client projection of a constructed-response definition. Stored on the step and sent as it is: it holds no key. */
export const evidenceFormSchema = z
  .object({
    formId,
    version: z.number().int().min(1).max(999),
    fields: z.array(evidenceFormFieldSchema).min(1).max(EVIDENCE_FORM_MAX_FIELDS),
    /** A form is a fresh independent check: no hint, no model, no worked example is offered on it. */
    assistanceAllowed: z.literal(false),
  })
  .strict()
  .superRefine((form, ctx) => {
    if (new Set(form.fields.map((field) => field.id)).size !== form.fields.length) ctx.addIssue({ code: "custom", path: ["fields"], message: "field ids must be unique" });
  });
export type EvidenceForm = z.infer<typeof evidenceFormSchema>;

/** `<formId>@<version>`: the id of the form, and of the rubric a definition reads it against. */
export function evidenceFormTag(form: Pick<EvidenceForm, "formId" | "version">): string {
  return `${form.formId}@${form.version}`;
}

/* -------------------------------- Response -------------------------------- */

const entry = z.string().max(2000);

export const evidenceFormValueSchema = z.discriminatedUnion("kind", [
  /** The number as typed. It may carry a unit (`6 m/s`) when the field shows none. */
  z.object({ kind: z.literal("number"), value: entry }).strict(),
  z.object({ kind: z.literal("text"), value: entry }).strict(),
  /** Row by row. A cell the learner left empty is an empty string. */
  z.object({ kind: z.literal("table"), cells: z.array(z.array(z.string().max(200)).max(EVIDENCE_FORM_MAX_COLS)).max(EVIDENCE_FORM_MAX_ROWS) }).strict(),
  /** Option ids, first to last. */
  z.object({ kind: z.literal("ordering"), order: z.array(optionId).max(12) }).strict(),
  z.object({ kind: z.literal("interval"), lower: entry, upper: entry }).strict(),
]);
export type EvidenceFormValue = z.infer<typeof evidenceFormValueSchema>;

export const evidenceFormResponseSchema = z
  .object({
    formId,
    version: z.number().int().min(1).max(999),
    values: z.record(fieldId, evidenceFormValueSchema),
  })
  .strict();
export type EvidenceFormResponse = z.infer<typeof evidenceFormResponseSchema>;

/** The learner-work surface an `ordering` field's part is saved on. */
export function evidenceFormSurfaceId(stepId: string): string {
  return `${stepId}:form`;
}

const CELL_SEPARATOR = "\t";
const cellText = (value: string): string => value.replace(/[\t\r\n]+/g, " ");

/**
 * The learner-work/v1 envelope of a form response. Pure. Only fields the
 * form declares are written, in the form's own order; a value of another
 * kind than its field is left out (the field then reads as empty).
 */
export function evidenceFormToLearnerWork(form: EvidenceForm, response: Pick<EvidenceFormResponse, "values">, ctx: { stepId: string; responseMode?: LearnerWorkResponseMode }): LearnerWork {
  const parts: LearnerWorkPart[] = [];
  for (const field of form.fields) {
    const value = response.values[field.id];
    if (!value || value.kind !== field.kind) continue;
    switch (value.kind) {
      case "number":
      case "text":
        parts.push({ kind: "typed_step", id: field.id, text: value.value });
        break;
      case "interval":
        parts.push({ kind: "typed_step", id: `${field.id}.lower`, text: value.lower }, { kind: "typed_step", id: `${field.id}.upper`, text: value.upper });
        break;
      case "table":
        value.cells.slice(0, field.rows ?? EVIDENCE_FORM_MAX_ROWS).forEach((row, index) => {
          const cells = Array.from({ length: field.cols ?? 0 }, (_, col) => cellText(row[col] ?? ""));
          parts.push({ kind: "typed_step", id: `${field.id}.r${index + 1}`, text: cells.join(CELL_SEPARATOR) });
        });
        break;
      case "ordering":
        parts.push({ kind: "placement", id: field.id, surfaceId: evidenceFormSurfaceId(ctx.stepId), operations: [{ kind: "order", objectIds: [...value.order] }] });
        break;
    }
  }
  return learnerWorkSchema.parse({
    contractVersion: LEARNER_WORK_CONTRACT_VERSION,
    disposition: "response",
    ...(ctx.responseMode ? { responseMode: ctx.responseMode } : {}),
    parts,
    stimulus: null,
  });
}

/**
 * The form response a saved or submitted envelope holds. Every declared
 * field is present in the result: a field with no part reads as empty. Parts
 * the form does not declare are ignored (they are still saved work).
 */
export function learnerWorkToEvidenceFormResponse(form: EvidenceForm, work: Pick<LearnerWork, "parts">): EvidenceFormResponse {
  const typed = new Map<string, string>();
  const orders = new Map<string, string[]>();
  for (const part of work.parts) {
    if (part.kind === "typed_step") typed.set(part.id, part.text);
    else if (part.kind === "placement") {
      const operation = part.operations.find((op) => op.kind === "order");
      if (operation?.kind === "order") orders.set(part.id, [...operation.objectIds]);
    }
  }
  const values: Record<string, EvidenceFormValue> = {};
  for (const field of form.fields) {
    switch (field.kind) {
      case "number":
      case "text":
        values[field.id] = { kind: field.kind, value: typed.get(field.id) ?? "" };
        break;
      case "interval":
        values[field.id] = { kind: "interval", lower: typed.get(`${field.id}.lower`) ?? "", upper: typed.get(`${field.id}.upper`) ?? "" };
        break;
      case "table": {
        const rowCount = field.rows ?? Math.max(1, ...[...typed.keys()].flatMap((id) => {
          const match = new RegExp(`^${field.id}\\.r(\\d+)$`).exec(id);
          return match ? [Number(match[1])] : [];
        }));
        values[field.id] = {
          kind: "table",
          cells: Array.from({ length: rowCount }, (_, row) => {
            const cells = (typed.get(`${field.id}.r${row + 1}`) ?? "").split(CELL_SEPARATOR);
            return Array.from({ length: field.cols ?? 0 }, (_, col) => cells[col] ?? "");
          }),
        };
        break;
      }
      case "ordering":
        values[field.id] = { kind: "ordering", order: orders.get(field.id) ?? [] };
        break;
    }
  }
  return { formId: form.formId, version: form.version, values };
}

/** Does the envelope hold a part for any field of the form? False: the attempt carried no form response at all. */
export function learnerWorkHasEvidenceFormParts(form: EvidenceForm, work: Pick<LearnerWork, "parts"> | null | undefined): boolean {
  if (!work) return false;
  const ids = new Set(work.parts.map((part) => part.id));
  return form.fields.some((field) => {
    if (field.kind === "interval") return ids.has(`${field.id}.lower`) || ids.has(`${field.id}.upper`);
    if (field.kind === "table") return field.rows === undefined
      ? [...ids].some((id) => new RegExp(`^${field.id}\\.r\\d+$`).test(id))
      : Array.from({ length: field.rows }, (_, row) => `${field.id}.r${row + 1}`).some((id) => ids.has(id));
    return ids.has(field.id);
  });
}
