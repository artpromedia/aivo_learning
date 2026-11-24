/**
 * constructed-response/v1, the server-held half: the DEFINITION a subject
 * writes, and the scorer every definition is read by.
 *
 * A definition is one versioned assessment of learner-made work: the form's
 * fields, the criteria a response is read against, the alternatives each
 * criterion accepts, and where work the criteria cannot read goes. It is
 * code, reviewed with the lesson that serves it, and identified by
 * `(formId, version)`. A change to a field, a criterion or an accepted value
 * ships as a new version; the old one stays registered for as long as a
 * stored session or receipt names it.
 *
 * What a subject order writes (C8, C22, C23, C24):
 *   1. a `ConstructedResponseDefinition` (see the two fixtures in
 *      `constructed-response-fixtures.ts` for worked examples);
 *   2. a line in `CONSTRUCTED_RESPONSE_DEFINITIONS` registering it;
 *   3. `evidenceForm: projectEvidenceForm(definition)` on the step that
 *      serves it (the fresh independent check and its transfer item).
 * The answer route then scores a submitted form with `scoreConstructedResponse`
 * and classifies the result; nothing else has to be wired.
 *
 * The scorer is deterministic. A criterion is one of a closed set of checks
 * (number with tolerance and units, expression equivalents, sentence
 * patterns, accepted orders, an interval) or a `custom` function over the
 * whole reading for a rule that spans fields. No model is consulted
 * anywhere, and a criterion has exactly four outcomes:
 *   - `met`;
 *   - `not_met`: the response is readable and is not an accepted one;
 *   - `blank`: the part the criterion reads is empty or unfinished;
 *   - `outside_rubric`: the response is readable work the criterion did not
 *     anticipate (an unlisted wording, an unrecognised unit, a number
 *     written in a way the reader does not parse). It is never `not_met`:
 *     the work is kept and goes to review.
 *
 * Never import this module, or a definition, from `client.ts`: a definition
 * holds accepted values.
 */
import {
  CONSTRUCTED_RESPONSE_CONTRACT_VERSION,
  evidenceFormSchema,
  evidenceFormTag,
  type EvidenceForm,
  type EvidenceFormField,
  type EvidenceFormResponse,
} from "./constructed-response.js";
import { DEBUG_TEST_TABLE_DEFINITIONS } from "./constructed-response-debug-test-table.js";
import { REPLAN_DEFINITIONS } from "./constructed-response-replan.js";
import { RubricPatternError, compilePattern, matchesAny } from "./task-support/rubric.js";
import { NOVA_DERIVATIVE_LIMIT_DEFINITIONS } from "./scored-lessons/nova-derivative-limit-forms.js";
import { NOVA_TWO_SAMPLE_INFERENCE_DEFINITIONS } from "./scored-lessons/nova-two-sample-inference-forms.js";

export const CONSTRUCTED_RESPONSE_SCORER_VERSION = "constructed-response-scorer/1" as const;

/* -------------------------------- Reading --------------------------------- */

export interface ParsedNumber {
  value: number;
  /** The unit the learner wrote, normalised; null when they wrote none. */
  unit: string | null;
}

/** `ok`: read. `blank`: nothing typed. `unreadable`: typed, and not a number this reader parses. */
export type NumberReading = { status: "ok"; number: ParsedNumber } | { status: "blank" } | { status: "unreadable" };

/** A unit as it is compared: lower case, no spaces, `per` as `/`. */
export function normalizeUnit(unit: string): string {
  return unit
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\bper\b/g, "/")
    .replace(/\s+/g, "")
    .replace(/\.$/, "");
}

/**
 * Read one typed number: an integer, a decimal or a simple fraction, with an
 * optional sign and an optional unit after it (`6`, `-0.5`, `3/4`, `6 m/s`).
 * Deliberately narrow: digit grouping (`1,000`), words (`about six`) and
 * anything else are `unreadable`, which a criterion reports as outside the
 * rubric, never as a wrong number.
 */
export function readNumberEntry(text: string): NumberReading {
  const cleaned = text.normalize("NFKC").replace(/[−–]/g, "-").trim();
  if (cleaned.length === 0) return { status: "blank" };
  const match = /^([-+]?(?:\d+(?:\.\d+)?|\.\d+))(?:\s*\/\s*(\d+(?:\.\d+)?))?\s*(.*)$/.exec(cleaned);
  if (!match) return { status: "unreadable" };
  const numerator = Number(match[1]);
  const denominator = match[2] === undefined ? 1 : Number(match[2]);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return { status: "unreadable" };
  const rest = (match[3] ?? "").trim();
  // A unit is letters and unit signs. A digit or an operator after the number means this is not one number.
  if (rest.length > 0 && !/^[\p{L}°%µ/^*·.\s\d²³-]+$/u.test(rest)) return { status: "unreadable" };
  if (rest.length > 0 && /^[\d+*=]/.test(rest)) return { status: "unreadable" };
  return { status: "ok", number: { value: numerator / denominator, unit: rest.length > 0 ? normalizeUnit(rest) : null } };
}

/** An expression as it is compared: lower case, no spaces, one spelling of minus and of times. */
export function normalizeExpression(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[−–]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/\s+/g, "")
    .replace(/[.;,]$/, "");
}

/** The response, read once, by field. Every accessor answers for a field that was left out as it does for an empty one. */
export interface FormReading {
  form: EvidenceForm;
  /** A `number` or `text` field as typed, trimmed. */
  text(fieldId: string): string;
  number(fieldId: string): NumberReading;
  /** A `table` field: the declared grid, each cell trimmed. */
  table(fieldId: string): string[][];
  /** An `ordering` field: option ids first to last. */
  order(fieldId: string): string[];
  interval(fieldId: string): { lower: NumberReading; upper: NumberReading };
  /** Nothing the learner made is in this field. */
  isBlank(fieldId: string): boolean;
}

export function readEvidenceForm(form: EvidenceForm, response: Pick<EvidenceFormResponse, "values">): FormReading {
  const field = (id: string): EvidenceFormField | undefined => form.fields.find((f) => f.id === id);
  const value = (id: string) => {
    const f = field(id);
    const v = response.values[id];
    return f && v && v.kind === f.kind ? v : undefined;
  };
  const text = (id: string): string => {
    const v = value(id);
    return v && (v.kind === "number" || v.kind === "text") ? v.value.trim() : "";
  };
  const table = (id: string): string[][] => {
    const f = field(id);
    const v = value(id);
    const cells = v?.kind === "table" ? v.cells : [];
    return Array.from({ length: f?.rows ?? 0 }, (_, row) => Array.from({ length: f?.cols ?? 0 }, (_, col) => (cells[row]?.[col] ?? "").trim()));
  };
  const order = (id: string): string[] => {
    const v = value(id);
    return v?.kind === "ordering" ? [...v.order] : [];
  };
  const interval = (id: string) => {
    const v = value(id);
    return v?.kind === "interval" ? { lower: readNumberEntry(v.lower), upper: readNumberEntry(v.upper) } : { lower: { status: "blank" } as NumberReading, upper: { status: "blank" } as NumberReading };
  };
  return {
    form,
    text,
    number: (id) => readNumberEntry(text(id)),
    table,
    order,
    interval,
    isBlank: (id) => {
      const f = field(id);
      if (!f) return true;
      switch (f.kind) {
        case "number":
        case "text":
          return text(id).length === 0;
        case "table":
          return table(id).every((row) => row.every((cell) => cell.length === 0));
        case "ordering":
          return order(id).length === 0;
        case "interval": {
          const read = interval(id);
          return read.lower.status === "blank" && read.upper.status === "blank";
        }
      }
    },
  };
}

/* -------------------------------- Criteria -------------------------------- */

export type CriterionOutcome = "met" | "not_met" | "blank" | "outside_rubric";

/** An outcome with an optional stable detail code (`unit_missing`, `incomplete`, …) a cue can be keyed by. */
export interface CriterionReading {
  outcome: CriterionOutcome;
  detail?: string;
}

/** One accepted number. Several targets on a check are alternatives (the same quantity in another unit, an equivalent form). */
export interface NumberTarget {
  value: number;
  /** Absolute tolerance. Default 0 (an exact value, compared to 1e-9). */
  tolerance?: number;
  /**
   * Units this value is right in, as a learner may write them. Absent: the
   * value is a pure number, or the field shows its unit, and whatever unit
   * the learner adds is not read.
   */
  units?: readonly string[];
}

export interface IntervalTarget {
  lower: number;
  upper: number;
  tolerance?: number;
}

export type CriterionCheck =
  | { kind: "number"; fieldId: string; accept: readonly NumberTarget[]; /** Readable values that show a known error: `not_met`. Any other readable number is `not_met` too. */ reject?: readonly NumberTarget[] }
  /** A short symbolic answer compared after `normalizeExpression`. Unlisted forms are outside the rubric. */
  | { kind: "expression"; fieldId: string; accept: readonly string[]; reject?: readonly string[] }
  /** A sentence read with the rubric pattern grammar (`task-support/rubric.ts`). Unlisted wordings are outside the rubric. */
  | { kind: "text"; fieldId: string; language?: string; accept: readonly string[]; reject?: readonly string[] }
  /** Complete orders that are accepted; `review` lists orders that are defensible and need a person. Any other complete order is `not_met`. */
  | { kind: "ordering"; fieldId: string; accept: readonly (readonly string[])[]; review?: readonly (readonly string[])[] }
  | { kind: "interval"; fieldId: string; accept: readonly IntervalTarget[] }
  /** A rule over the whole reading (cross-field consistency, a table's rows). Must be deterministic. `fieldIds` are the fields it reads. */
  | { kind: "custom"; fieldIds: readonly string[]; evaluate: (reading: FormReading) => CriterionOutcome | CriterionReading };

export interface ConstructedResponseCriterion {
  id: string;
  /** What the criterion credits, for an adult. Server-held; never sent to a learner client. */
  statement: string;
  check: CriterionCheck;
  /**
   * The one thing to revisit when the criterion is not met, in learner
   * words. It points at the field; it never states an accepted value.
   */
  cue: string;
  /** Cues for a specific detail code (`unit_missing`, `incomplete`, …), in place of `cue`. */
  cues?: Readonly<Record<string, string>>;
}

export interface ConstructedResponseDefinition {
  contractVersion: typeof CONSTRUCTED_RESPONSE_CONTRACT_VERSION;
  formId: string;
  version: number;
  /** Adult-facing name. Never shown to a learner. */
  title: string;
  fields: readonly EvidenceFormField[];
  /** Read in this order; the first one not met is the one the learner is pointed to. */
  criteria: readonly ConstructedResponseCriterion[];
  /**
   * Where work the criteria cannot read goes. `adult_review` is the only
   * route: the work is kept with the attempt and marked for review.
   * `reviewerNote` tells the reviewer what to look for.
   */
  review: { route: "adult_review"; reviewerNote: string };
}

/** The fields a check reads. */
export function criterionFieldIds(check: CriterionCheck): string[] {
  return check.kind === "custom" ? [...check.fieldIds] : [check.fieldId];
}

const near = (value: number, target: number, tolerance: number | undefined): boolean => Math.abs(value - target) <= (tolerance ?? 0) + 1e-9;

function readNumberCriterion(reading: NumberReading, fixedUnit: string | undefined, check: Extract<CriterionCheck, { kind: "number" }>): CriterionReading {
  if (reading.status === "blank") return { outcome: "blank" };
  if (reading.status === "unreadable") return { outcome: "outside_rubric", detail: "unreadable" };
  const { value, unit } = reading.number;
  const known = new Set([...check.accept, ...(check.reject ?? [])].flatMap((target) => (target.units ?? []).map(normalizeUnit)));
  const unitFits = (target: NumberTarget): boolean => {
    if (!target.units) return true;
    const given = unit ?? (fixedUnit ? normalizeUnit(fixedUnit) : null);
    return given !== null && target.units.map(normalizeUnit).includes(given);
  };
  if (check.accept.some((target) => near(value, target.value, target.tolerance) && unitFits(target))) return { outcome: "met" };
  const rightValue = check.accept.some((target) => near(value, target.value, target.tolerance));
  if (rightValue) {
    // The value is an accepted one; only the unit stands in the way.
    if (unit === null) return { outcome: "not_met", detail: "unit_missing" };
    // A unit the definition knows is the wrong one here; a unit it does not know is not judged.
    return known.has(unit) ? { outcome: "not_met", detail: "unit_mismatch" } : { outcome: "outside_rubric", detail: "unit_unrecognised" };
  }
  return { outcome: "not_met" };
}

function readCheck(check: CriterionCheck, reading: FormReading): CriterionReading {
  switch (check.kind) {
    case "number": {
      const field = reading.form.fields.find((f) => f.id === check.fieldId);
      return readNumberCriterion(reading.number(check.fieldId), field?.unit, check);
    }
    case "expression": {
      const typed = normalizeExpression(reading.text(check.fieldId));
      if (typed.length === 0) return { outcome: "blank" };
      if (check.accept.map(normalizeExpression).includes(typed)) return { outcome: "met" };
      if ((check.reject ?? []).map(normalizeExpression).includes(typed)) return { outcome: "not_met" };
      return { outcome: "outside_rubric" };
    }
    case "text": {
      const typed = reading.text(check.fieldId);
      if (typed.length === 0) return { outcome: "blank" };
      const language = check.language ?? "en";
      if (matchesAny(typed, check.accept, language)) return { outcome: "met" };
      if (check.reject && matchesAny(typed, check.reject, language)) return { outcome: "not_met" };
      return { outcome: "outside_rubric" };
    }
    case "ordering": {
      const order = reading.order(check.fieldId);
      if (order.length === 0) return { outcome: "blank" };
      const options = reading.form.fields.find((f) => f.id === check.fieldId)?.options?.map((option) => option.id) ?? [];
      const complete = order.length === options.length && new Set(order).size === order.length && order.every((id) => options.includes(id));
      if (!complete) return { outcome: "blank", detail: "incomplete" };
      const same = (accepted: readonly string[]): boolean => accepted.length === order.length && accepted.every((id, index) => id === order[index]);
      if (check.accept.some(same)) return { outcome: "met" };
      if ((check.review ?? []).some(same)) return { outcome: "outside_rubric" };
      return { outcome: "not_met" };
    }
    case "interval": {
      const { lower, upper } = reading.interval(check.fieldId);
      if (lower.status === "blank" && upper.status === "blank") return { outcome: "blank" };
      if (lower.status === "blank" || upper.status === "blank") return { outcome: "blank", detail: "incomplete" };
      if (lower.status !== "ok" || upper.status !== "ok") return { outcome: "outside_rubric", detail: "unreadable" };
      const lo = lower.number.value;
      const hi = upper.number.value;
      if (check.accept.some((target) => near(lo, target.lower, target.tolerance) && near(hi, target.upper, target.tolerance))) return { outcome: "met" };
      return lo > hi ? { outcome: "not_met", detail: "reversed" } : { outcome: "not_met" };
    }
    case "custom": {
      const result = check.evaluate(reading);
      return typeof result === "string" ? { outcome: result } : result;
    }
  }
}

/* --------------------------------- Scoring -------------------------------- */

/**
 * What the response is, read against the whole definition:
 *   - `met`: every criterion is met;
 *   - `not_yet`: at least one criterion is readable and not met. The learner
 *     is pointed to the first one and may revise;
 *   - `blank`: every field a criterion reads is empty;
 *   - `incomplete`: nothing is wrong, and a part a criterion reads is still
 *     empty or unfinished. One accepted value typed into one field never
 *     satisfies a definition whose criteria read more than that field;
 *   - `outside_rubric`: nothing is wrong, nothing is missing, and at least
 *     one criterion could not read the work. Kept for review.
 */
export type ConstructedResponseOutcome = "met" | "not_yet" | "blank" | "incomplete" | "outside_rubric";

export interface ConstructedResponseScore {
  contractVersion: typeof CONSTRUCTED_RESPONSE_CONTRACT_VERSION;
  scorerVersion: typeof CONSTRUCTED_RESPONSE_SCORER_VERSION;
  formId: string;
  version: number;
  /** `<formId>@<version>`: the rubric the response was read against. */
  rubricId: string;
  outcome: ConstructedResponseOutcome;
  /** Every criterion, in definition order. Ids, outcomes and field ids only. */
  criteria: Array<{ id: string; outcome: CriterionOutcome; detail?: string; fieldIds: string[] }>;
  /** The criterion to revisit and its cue; null when the outcome is `met` or `outside_rubric`. */
  feedback: { criterionId: string; fieldIds: string[]; cue: string | null; detail?: string } | null;
}

/**
 * Score one response against one definition. Pure and deterministic. It
 * throws only when a definition is broken (an unparseable pattern, a custom
 * check that throws); a caller treats a throw as "the scorer was not
 * available", keeps the work, and never reports a miss.
 */
export function scoreConstructedResponse(definition: ConstructedResponseDefinition, response: Pick<EvidenceFormResponse, "values">): ConstructedResponseScore {
  const form = projectEvidenceForm(definition);
  const reading = readEvidenceForm(form, response);
  const criteria = definition.criteria.map((criterion) => {
    const read = readCheck(criterion.check, reading);
    return { id: criterion.id, outcome: read.outcome, ...(read.detail ? { detail: read.detail } : {}), fieldIds: criterionFieldIds(criterion.check) };
  });
  const first = (outcome: CriterionOutcome) => criteria.find((c) => c.outcome === outcome);
  const notMet = first("not_met");
  const blank = first("blank");
  const outcome: ConstructedResponseOutcome = notMet
    ? "not_yet"
    : criteria.every((c) => c.outcome === "blank" && c.detail === undefined)
      ? "blank"
      : blank
        ? "incomplete"
        : first("outside_rubric")
          ? "outside_rubric"
          : "met";
  const pointed = outcome === "not_yet" ? notMet : outcome === "incomplete" || outcome === "blank" ? blank : undefined;
  const source = pointed ? definition.criteria.find((criterion) => criterion.id === pointed.id) : undefined;
  return {
    contractVersion: CONSTRUCTED_RESPONSE_CONTRACT_VERSION,
    scorerVersion: CONSTRUCTED_RESPONSE_SCORER_VERSION,
    formId: definition.formId,
    version: definition.version,
    rubricId: evidenceFormTag(definition),
    outcome,
    criteria,
    feedback:
      pointed && source
        ? {
            criterionId: pointed.id,
            fieldIds: pointed.fieldIds,
            // A part that is simply empty has no criterion cue: the caller says "this part is still empty".
            cue: pointed.outcome === "not_met" ? (pointed.detail && source.cues?.[pointed.detail]) || source.cue : (pointed.detail && source.cues?.[pointed.detail]) || null,
            ...(pointed.detail ? { detail: pointed.detail } : {}),
          }
        : null,
  };
}

/* ------------------------------- Projection ------------------------------- */

/** The client projection: the fields and nothing a criterion holds. */
export function projectEvidenceForm(definition: Pick<ConstructedResponseDefinition, "formId" | "version" | "fields">): EvidenceForm {
  return evidenceFormSchema.parse({
    formId: definition.formId,
    version: definition.version,
    fields: definition.fields.map((field) => ({ ...field })),
    assistanceAllowed: false,
  });
}

/* ------------------------------- Validation ------------------------------- */


/** Does `text` state `value` as a standalone number? */
function statesNumber(text: string, value: number): boolean {
  const tokens = text.match(/-?\d+(?:\.\d+)?/g) ?? [];
  return tokens.some((token) => Math.abs(Number(token)) === Math.abs(value));
}

const CHECK_KINDS_BY_FIELD: Readonly<Record<EvidenceFormField["kind"], readonly CriterionCheck["kind"][]>> = {
  number: ["number", "expression"],
  text: ["text", "expression"],
  table: [],
  ordering: ["ordering"],
  interval: ["interval"],
};

/**
 * Why a definition may not be registered. Empty: it may. Run by the registry
 * and by every definition's own test.
 *   - the projection is a valid form;
 *   - every criterion reads fields that exist, with a check that fits the
 *     field's kind (a `custom` check may read any field);
 *   - no criterion reads an `optional` field: optional expression is
 *     voluntary and ungraded;
 *   - every sentence pattern compiles, and every accepted order is a
 *     complete order of the field's options;
 *   - an ordering field is not served in an accepted order;
 *   - no cue states an accepted number or expression of its own criterion.
 */
export function constructedResponseProblems(definition: ConstructedResponseDefinition): string[] {
  const problems: string[] = [];
  const at = (where: string, message: string) => problems.push(`${where}: ${message}`);
  if (definition.contractVersion !== CONSTRUCTED_RESPONSE_CONTRACT_VERSION) at("definition", `contractVersion is not ${CONSTRUCTED_RESPONSE_CONTRACT_VERSION}`);
  const projected = evidenceFormSchema.safeParse({ formId: definition.formId, version: definition.version, fields: definition.fields.map((field) => ({ ...field })), assistanceAllowed: false });
  if (!projected.success) {
    for (const issue of projected.error.issues) at(`form.${issue.path.join(".")}`, issue.message);
    return problems;
  }
  if (!definition.title.trim()) at("definition", "no title");
  if (!definition.review.reviewerNote.trim()) at("review", "no reviewerNote (a reviewer has to know what to look for)");
  if (definition.criteria.length === 0) at("criteria", "a definition needs at least one criterion");
  if (new Set(definition.criteria.map((c) => c.id)).size !== definition.criteria.length) at("criteria", "criterion ids must be unique");
  const fields = new Map(definition.fields.map((field) => [field.id, field]));
  for (const criterion of definition.criteria) {
    const where = `criterion ${criterion.id}`;
    if (!/^[a-z][a-z0-9-]{0,39}$/.test(criterion.id)) at(where, "id must be a short lower-case slug");
    if (!criterion.statement.trim()) at(where, "no statement");
    const cues = [criterion.cue, ...Object.values(criterion.cues ?? {})];
    if (cues.some((cue) => !cue.trim() || cue.length > 220)) at(where, "a cue is empty or longer than 220 characters");
    const check = criterion.check;
    for (const id of criterionFieldIds(check)) {
      const field = fields.get(id);
      if (!field) {
        at(where, `reads a field that does not exist (${id})`);
        continue;
      }
      if (field.optional) at(where, `reads the optional field ${id} (optional expression is never graded)`);
      if (check.kind !== "custom" && !CHECK_KINDS_BY_FIELD[field.kind].includes(check.kind)) at(where, `a ${check.kind} check cannot read the ${field.kind} field ${id}`);
    }
    if (check.kind === "custom" && check.fieldIds.length === 0) at(where, "a custom check names the fields it reads");
    if (check.kind === "text") {
      for (const pattern of [...check.accept, ...(check.reject ?? [])]) {
        try {
          compilePattern(pattern, check.language ?? "en");
        } catch (error) {
          at(where, error instanceof RubricPatternError ? error.message : "a pattern does not compile");
        }
      }
      if (check.accept.length === 0) at(where, "no accepted pattern");
    }
    if (check.kind === "number") {
      if (check.accept.length === 0) at(where, "no accepted number");
      for (const target of check.accept) if (cues.some((cue) => statesNumber(cue, target.value))) at(where, "a cue states an accepted number");
    }
    if (check.kind === "interval") {
      if (check.accept.length === 0) at(where, "no accepted interval");
      for (const target of check.accept) if (cues.some((cue) => statesNumber(cue, target.lower) && statesNumber(cue, target.upper))) at(where, "a cue states an accepted interval");
    }
    if (check.kind === "expression") {
      if (check.accept.length === 0) at(where, "no accepted expression");
      for (const accepted of check.accept) if (cues.some((cue) => normalizeExpression(cue).includes(normalizeExpression(accepted)))) at(where, "a cue states an accepted expression");
    }
    if (check.kind === "ordering") {
      const options = fields.get(check.fieldId)?.options?.map((option) => option.id) ?? [];
      const complete = (order: readonly string[]): boolean => order.length === options.length && new Set(order).size === order.length && order.every((id) => options.includes(id));
      if (check.accept.length === 0) at(where, "no accepted order");
      if ([...check.accept, ...(check.review ?? [])].some((order) => !complete(order))) at(where, "an accepted or review order is not a complete order of the field's options");
      if (check.accept.some((order) => order.every((id, index) => id === options[index]))) at(where, "the options are served in an accepted order (the seed would be an answer)");
    }
  }
  return problems;
}

/* -------------------------------- Registry -------------------------------- */

export interface ConstructedResponseRegistry {
  get(formId: string, version: number): ConstructedResponseDefinition | null;
  list(): readonly ConstructedResponseDefinition[];
}

/** A registry over a fixed list. Throws on a definition with problems or a repeated `(formId, version)`. */
export function createConstructedResponseRegistry(definitions: readonly ConstructedResponseDefinition[]): ConstructedResponseRegistry {
  const byTag = new Map<string, ConstructedResponseDefinition>();
  for (const definition of definitions) {
    const tag = evidenceFormTag(definition);
    const problems = constructedResponseProblems(definition);
    if (problems.length > 0) throw new Error(`constructed-response: ${tag} cannot be registered (${problems.join("; ")})`);
    if (byTag.has(tag)) throw new Error(`constructed-response: ${tag} is registered twice`);
    byTag.set(tag, definition);
  }
  return {
    get: (formId, version) => byTag.get(evidenceFormTag({ formId, version })) ?? null,
    list: () => [...byTag.values()],
  };
}

/**
 * THE EXTENSION POINT. Every definition a lesson may serve is listed here,
 * every version of it, for as long as a stored session names it. A form
 * whose `(formId, version)` is not listed is never scored: its work is kept
 * for review and is never a miss.
 *
 * The subject orders add theirs (C8 calculus, C22 debugging, C23
 * planning, C24 statistics). The two fixtures are worked examples and are
 * deliberately not listed: no lesson serves them.
 */
export const CONSTRUCTED_RESPONSE_DEFINITIONS: readonly ConstructedResponseDefinition[] = [
  // C22: Grade 8 debugging test table (`csta.2-AP-17`).
  ...DEBUG_TEST_TABLE_DEFINITIONS,
  // C23: Grade 10 revised project plan (`aivo.executive-function.10.replan-on-constraint`).
  ...REPLAN_DEFINITIONS,
  // C8: Grade 11 derivative as a limit from the learner's own work (`aivo.math.11.derivative-as-limit`).
  ...NOVA_DERIVATIVE_LIMIT_DEFINITIONS,
  // C24: Grade 12 two-sample inference from the learner's own comparison (`aivo.math.12.two-sample-inference`).
  ...NOVA_TWO_SAMPLE_INFERENCE_DEFINITIONS,
];

/**
 * Which registered definitions assess which objective: a graph skill id (or
 * an objective id) to the `<formId>@<version>` of every definition a lesson
 * for it may serve, every version included. Plain data, read by reviewers,
 * the review packet and tests; selection does not read it, and nothing
 * here wires the generated-lesson path. Every tag listed is registered
 * above (a test holds the two together).
 */
export const CONSTRUCTED_RESPONSE_DEFINITIONS_BY_OBJECTIVE: Readonly<Record<string, readonly string[]>> = {
  // C22
  "csta.2-AP-17": DEBUG_TEST_TABLE_DEFINITIONS.map(evidenceFormTag),
  // C23
  "aivo.executive-function.10.replan-on-constraint": REPLAN_DEFINITIONS.map(evidenceFormTag),
  // C8
  "aivo.math.11.derivative-as-limit": NOVA_DERIVATIVE_LIMIT_DEFINITIONS.map(evidenceFormTag),
  // C24
  "aivo.math.12.two-sample-inference": NOVA_TWO_SAMPLE_INFERENCE_DEFINITIONS.map(evidenceFormTag),
};

/** The definition tags registered for an objective (empty when none is). */
export function constructedResponseDefinitionsForObjective(objectiveId: string): readonly string[] {
  return Object.prototype.hasOwnProperty.call(CONSTRUCTED_RESPONSE_DEFINITIONS_BY_OBJECTIVE, objectiveId) ? CONSTRUCTED_RESPONSE_DEFINITIONS_BY_OBJECTIVE[objectiveId]! : [];
}

let defaultRegistry: ConstructedResponseRegistry | null = null;

/** The production registry (`CONSTRUCTED_RESPONSE_DEFINITIONS`), built once. */
export function constructedResponseRegistry(): ConstructedResponseRegistry {
  defaultRegistry ??= createConstructedResponseRegistry(CONSTRUCTED_RESPONSE_DEFINITIONS);
  return defaultRegistry;
}
