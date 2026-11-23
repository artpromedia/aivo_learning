/**
 * Typed field editors for IEP patches (GL-F12, design pack D06).
 *
 * The recommendation review offered ONE way to modify an AI proposal: a
 * monospace textarea holding `JSON.stringify(patches, null, 2)`, labelled
 * "Modified patches (JSON array of typed patches)". A case manager changing
 * a legally binding plan for a child had to hand-edit patch syntax, and the
 * only guard was `JSON.parse` — so a typo'd key, a string where a number
 * belonged, or a silently dropped `from` binding parsed fine and went
 * straight to the server. Anyone who is not fluent in the patch schema
 * simply could not use the "modified" outcome at all.
 *
 * This module is the interface D06 asks for: "The UI edits typed fields;
 * canonical IepPatch is serialized behind the interface." It describes each
 * patch kind as a list of editable fields, applies edits back onto a CLONE
 * of the original patch (so `from` bindings, ids and any field this module
 * does not know about survive verbatim), and validates the result against
 * the canonical Zod schema before it can be submitted.
 *
 * Two rules it will not bend:
 *
 *   · An UNKNOWN patch kind is never editable. D06: "Unknown patch types
 *     render a safe explanatory state — never raw editable JSON." It gets a
 *     plain-language summary and the reviewer can approve, defer or reject
 *     the proposal as it stands, but not rewrite it blind.
 *   · A field this module cannot represent as a typed control is shown
 *     READ-ONLY with the AI's proposed value, not handed to the reviewer as
 *     JSON. Editing fewer fields honestly beats editing all of them badly.
 */
import type { IepPatch } from "@aivo/iep-contracts";
import { PATCH_KIND_LABELS } from "./tokens";

export type FieldKind = "text" | "longtext" | "number" | "boolean" | "enum" | "date";

export interface FieldSpec {
  /**
   * Dot path to the value inside the patch, e.g. "to.targetStatement". Only
   * paths that already exist on the patch are editable — see `readValue`.
   */
  path: string;
  label: string;
  kind: FieldKind;
  /** Help text shown under the control (units, what the field governs). */
  hint?: string;
  /** For `enum`: the allowed values, with human labels. */
  options?: { value: string; label: string }[];
  /** For `number`: inclusive bounds and the unit shown beside the input. */
  min?: number;
  max?: number;
  unit?: string;
  /** Required fields block submission when cleared. */
  required?: boolean;
}

export interface PatchEditorSpec {
  kind: "fields";
  label: string;
  fields: FieldSpec[];
  /**
   * Paths this module deliberately does not edit, rendered read-only with
   * the AI's value. Named so the UI can say WHICH parts are not editable
   * here rather than implying the whole proposal is covered.
   */
  readOnlyNote?: string;
}

export interface UnsupportedEditorSpec {
  kind: "unsupported";
  label: string;
  /** Plain-language summary of what the proposal says, for a human to read. */
  summary: string;
}

export type EditorSpec = PatchEditorSpec | UnsupportedEditorSpec;

const FREQUENCY_PERIODS: FieldSpec["options"] = [
  { value: "daily", label: "per day" },
  { value: "weekly", label: "per week" },
  { value: "biweekly", label: "every two weeks" },
  { value: "monthly", label: "per month" },
];

const GROUP_SIZES: FieldSpec["options"] = [
  { value: "individual", label: "Individual" },
  { value: "small_group", label: "Small group" },
  { value: "class", label: "Whole class" },
];

/**
 * Editable fields per patch kind.
 *
 * Only the PROPOSED side is editable. A patch's `from` values are its
 * base-version binding — the exact values the proposal was computed
 * against — so editing them would break the staleness check that protects
 * the plan from being rewritten against a version nobody reviewed.
 */
function fieldsFor(patch: IepPatch): FieldSpec[] | null {
  switch (patch.kind) {
    case "update_goal_target":
      return [
        {
          path: "to.targetStatement",
          label: "Target statement",
          kind: "longtext",
          required: true,
          hint: "What the learner will do, how well, and how often it must be observed.",
        },
      ];
    case "update_goal_statement":
      return [{ path: "to.statement", label: "Goal statement", kind: "longtext", required: true }];
    case "add_goal":
      return [
        { path: "goal.statement", label: "Goal statement", kind: "longtext", required: true },
        { path: "goal.domain", label: "Domain", kind: "text" },
      ];
    case "retire_goal":
      return [
        {
          path: "reason",
          label: "Reason for retiring this goal",
          kind: "longtext",
          required: true,
          hint: "Becomes part of the record.",
        },
      ];
    case "update_present_level":
      return [{ path: "to.narrative", label: "Present level narrative", kind: "longtext", required: true }];
    case "add_accommodation":
      return [
        { path: "accommodation.name", label: "Accommodation", kind: "text", required: true },
        { path: "accommodation.description", label: "Description", kind: "longtext" },
      ];
    case "update_accommodation":
      return [
        { path: "to.name", label: "Accommodation", kind: "text", required: true },
        {
          path: "to.description",
          label: "Description",
          kind: "longtext",
          hint: "Exactly what is provided, where, and when.",
        },
      ];
    case "remove_accommodation":
    case "remove_modification":
    case "remove_supplementary_aid":
    case "remove_assistive_technology":
      return [
        { path: "reason", label: "Reason for removing this support", kind: "longtext", required: true },
      ];
    case "add_modification":
      return [
        { path: "modification.name", label: "Modification", kind: "text", required: true },
        { path: "modification.description", label: "Description", kind: "longtext" },
      ];
    case "add_supplementary_aid":
      return [
        { path: "supplementaryAid.name", label: "Supplementary aid", kind: "text", required: true },
        { path: "supplementaryAid.description", label: "Description", kind: "longtext" },
      ];
    case "add_assistive_technology":
      return [
        { path: "assistiveTechnology.device", label: "Device", kind: "text", required: true },
      ];
    case "update_service_prescription":
      return [
        {
          path: "to.frequency.count",
          label: "Sessions",
          kind: "number",
          min: 1,
          max: 40,
          required: true,
          hint: "How many sessions in each period.",
        },
        { path: "to.frequency.period", label: "Period", kind: "enum", options: FREQUENCY_PERIODS, required: true },
        {
          path: "to.sessionMinutes",
          label: "Session length",
          kind: "number",
          min: 5,
          max: 480,
          unit: "minutes",
          required: true,
        },
        { path: "to.location", label: "Location", kind: "text" },
        { path: "to.groupSize", label: "Group size", kind: "enum", options: GROUP_SIZES },
      ];
    case "add_service_prescription":
      return [
        { path: "prescription.serviceType", label: "Service type", kind: "text", required: true },
        { path: "prescription.frequency.count", label: "Sessions", kind: "number", min: 1, max: 40, required: true },
        { path: "prescription.frequency.period", label: "Period", kind: "enum", options: FREQUENCY_PERIODS, required: true },
        { path: "prescription.sessionMinutes", label: "Session length", kind: "number", min: 5, max: 480, unit: "minutes", required: true },
        { path: "prescription.location", label: "Location", kind: "text" },
        { path: "prescription.groupSize", label: "Group size", kind: "enum", options: GROUP_SIZES },
      ];
    case "end_service_prescription":
      return [
        { path: "to.endDate", label: "End date", kind: "date", required: true },
        { path: "reason", label: "Reason for ending this service", kind: "longtext", required: true },
      ];
    case "update_behavior_support":
      return [{ path: "to.description", label: "Behavior support description", kind: "longtext", required: true }];
    case "update_esy_decision":
      return [
        {
          path: "to.eligible",
          label: "Eligible for extended school year",
          kind: "boolean",
        },
      ];
    case "update_transportation":
      return [{ path: "to.required", label: "Specialized transportation required", kind: "boolean" }];
    case "set_effective_start":
      return [
        {
          path: "to.effectiveStart",
          label: "Takes effect on",
          kind: "date",
          required: true,
          hint: "Effective start cannot precede the base version's effective start or fall after the plan's effective end.",
        },
      ];
    case "update_measurement_plan":
    case "update_assessment_participation":
    case "update_transition_plan":
      // These carry a whole nested draft (decision rules, participation
      // matrices, postsecondary goal sets) whose structure no flat field list
      // represents faithfully. The proposal stays readable and decidable; it
      // just cannot be rewritten field-by-field here, which is the honest
      // answer rather than a JSON box.
      return null;
    default:
      return null;
  }
}

/**
 * Plain-language summary of a patch for the read-only path.
 *
 * Never `JSON.stringify` — the point of F12 is that storage syntax does not
 * belong in front of a reviewer. An unrecognized kind is described by its own
 * name and the fields that are safe to name generically.
 */
function summarize(patch: IepPatch): string {
  const label = PATCH_KIND_LABELS[patch.kind] ?? humanizeKind(patch.kind);
  const record = patch as unknown as Record<string, unknown>;
  const detail: string[] = [];
  for (const key of ["reason", "note", "summary"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) detail.push(value.trim());
  }
  return detail.length > 0 ? `${label}: ${detail.join(" ")}` : label;
}

/** "service_minutes_split" → "Service minutes split". */
export function humanizeKind(kind: string): string {
  const words = kind.replace(/[_-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The editor for one patch, or the read-only state when there is none. */
export function editorSpecFor(patch: IepPatch): EditorSpec {
  const label = PATCH_KIND_LABELS[patch.kind] ?? humanizeKind(patch.kind);
  const fields = fieldsFor(patch);
  if (!fields) {
    return { kind: "unsupported", label, summary: summarize(patch) };
  }
  // A field whose path is absent on this patch is not offered: the shapes
  // carry optional members, and inventing a key the patch never had would
  // change the proposal rather than edit it.
  const present = fields.filter((f) => readValue(patch, f.path) !== undefined);
  if (present.length === 0) {
    return { kind: "unsupported", label, summary: summarize(patch) };
  }
  const omitted = fields.length - present.length;
  return {
    kind: "fields",
    label,
    fields: present,
    readOnlyNote:
      omitted > 0
        ? `${omitted} field${omitted === 1 ? "" : "s"} on this proposal cannot be edited here and are kept exactly as proposed.`
        : undefined,
  };
}

/** Read a dot path out of a patch. `undefined` means "not present". */
export function readValue(patch: IepPatch, path: string): unknown {
  let cursor: unknown = patch;
  for (const segment of path.split(".")) {
    if (cursor === null || typeof cursor !== "object") return undefined;
    cursor = (cursor as Record<string, unknown>)[segment];
  }
  return cursor;
}

/**
 * Write a dot path into a DEEP CLONE of the patch.
 *
 * Cloning is what keeps the rest of the proposal verbatim — ids, the `from`
 * base-version binding, and any field this module does not model. The
 * original object is never mutated, so the AI's proposal stays available for
 * the record (D06: "aiOriginal: IepPatch — preserved verbatim").
 */
export function writeValue(patch: IepPatch, path: string, value: unknown): IepPatch {
  const clone = structuredCloneish(patch) as unknown as Record<string, unknown>;
  const segments = path.split(".");
  let cursor: Record<string, unknown> = clone;
  for (const segment of segments.slice(0, -1)) {
    const next = cursor[segment];
    if (next === null || typeof next !== "object") return patch; // path vanished; refuse
    cursor = next as Record<string, unknown>;
  }
  cursor[segments[segments.length - 1]!] = value;
  return clone as unknown as IepPatch;
}

/** structuredClone where available, JSON round-trip otherwise (jsdom, older runtimes). */
function structuredCloneish<T>(value: T): T {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Apply every edit for one patch, in order. */
export function applyEdits(patch: IepPatch, edits: Record<string, unknown>): IepPatch {
  let next = patch;
  for (const [path, value] of Object.entries(edits)) {
    next = writeValue(next, path, value);
  }
  return next;
}

export interface FieldProblem {
  path: string;
  label: string;
  message: string;
}

/**
 * Per-field validation, so a problem points at the control that caused it.
 *
 * This runs BEFORE the canonical schema check: the schema knows whether the
 * patch is valid, but its error paths are not what a case manager needs to
 * see next to a form field.
 */
export function validateFields(spec: PatchEditorSpec, patch: IepPatch): FieldProblem[] {
  const problems: FieldProblem[] = [];
  for (const field of spec.fields) {
    const value = readValue(patch, field.path);
    const empty =
      value === undefined ||
      value === null ||
      (typeof value === "string" && value.trim() === "");
    if (field.required && empty) {
      problems.push({ path: field.path, label: field.label, message: `${field.label} is required.` });
      continue;
    }
    if (empty) continue;
    if (field.kind === "number") {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        problems.push({ path: field.path, label: field.label, message: `${field.label} must be a number.` });
        continue;
      }
      if (field.min !== undefined && value < field.min) {
        problems.push({
          path: field.path,
          label: field.label,
          message: `${field.label} must be at least ${field.min}${field.unit ? ` ${field.unit}` : ""}.`,
        });
      }
      if (field.max !== undefined && value > field.max) {
        problems.push({
          path: field.path,
          label: field.label,
          message: `${field.label} must be at most ${field.max}${field.unit ? ` ${field.unit}` : ""}.`,
        });
      }
    }
    if (field.kind === "enum" && field.options) {
      if (!field.options.some((o) => o.value === value)) {
        problems.push({ path: field.path, label: field.label, message: `Choose a ${field.label.toLowerCase()}.` });
      }
    }
    if (field.kind === "date" && typeof value === "string") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(new Date(value).getTime())) {
        problems.push({ path: field.path, label: field.label, message: `${field.label} must be a real date.` });
      } else if (
        patch.kind === "set_effective_start" &&
        field.path === "to.effectiveStart" &&
        patch.from.effectiveStart &&
        value < patch.from.effectiveStart
      ) {
        problems.push({
          path: field.path,
          label: field.label,
          message: `${field.label} cannot precede the base effective start (${patch.from.effectiveStart}).`,
        });
      }
    }
  }
  return problems;
}

/** True when the edited patch differs from the AI's original. */
export function isEdited(original: IepPatch, edited: IepPatch): boolean {
  return JSON.stringify(original) !== JSON.stringify(edited);
}
