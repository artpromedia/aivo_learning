/**
 * constructed-response/v1 definitions for Nova's Grade 11 "Find a rate at
 * one input" (`aivo.math.11.derivative-as-limit`, scored lesson v2; C8).
 *
 * The learner's own work is read, not a selected result:
 *   1. a table of secant slopes the learner computed for nonzero steps that
 *      get closer to 0 (any steps, from either side, rounded or exact; a
 *      symmetric difference over [a - h, a + h] is a secant slope too);
 *   2. the difference quotient simplified for h != 0;
 *   3. the value the slopes approach, with its unit where the context has
 *      one;
 *   4. what that value means at the point.
 * A limiting value typed on its own is not enough: every criterion reads a
 * part of the work, so a bare number is an unfinished response (held for the
 * rest), never credit.
 *
 * Four items share one factory and one rubric, so the independent check, the
 * reserve recheck and the delayed form ask the same thing the same way, and
 * the transfer item asks it in a setting with units:
 *   check     f(x) = x^2 at x = 3
 *   recheck   g(x) = 2x^2 at x = 1
 *   delayed   k(x) = x^2 + x at x = 2
 *   transfer  s(t) = t^2 + 5t (meters) at t = 1 second
 *
 * Deterministic only. Wording the readers below do not recognise is
 * `outside_rubric` and goes to an adult; it is never called wrong.
 *
 * Server-held: this module holds accepted values. Never import it from
 * `client.ts`. It imports nothing at runtime from the scorer module (the
 * scorer's registry imports it), only types.
 */
import { CONSTRUCTED_RESPONSE_CONTRACT_VERSION, type EvidenceFormField } from "../constructed-response.js";
import type { ConstructedResponseCriterion, ConstructedResponseDefinition, CriterionReading, FormReading, NumberTarget } from "../constructed-response-scoring.js";
import { normalizeTokens } from "../task-support/rubric.js";

/* --------------------------------- Reading -------------------------------- */

/** One typed cell as a number: integer, decimal or simple fraction, signed. Null when it is not one. */
export function readCellNumber(cell: string): number | null {
  const cleaned = cell.normalize("NFKC").replace(/[−–]/g, "-").replace(/\s+/g, "");
  const match = /^([-+]?(?:\d+(?:\.\d+)?|\.\d+))(?:\/(\d+(?:\.\d+)?))?$/.exec(cleaned);
  if (!match) return null;
  const value = Number(match[1]) / (match[2] === undefined ? 1 : Number(match[2]));
  return Number.isFinite(value) ? value : null;
}

/** A symbolic answer as compared: lower case, no spaces, one minus, no explicit times sign, no wrapping brackets, no trailing "for h != 0". */
export function normalizeQuotient(text: string): string {
  let out = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[−–]/g, "-")
    .replace(/[×·*]/g, "")
    .replace(/\s+/g, "")
    .replace(/[.;,]+$/, "");
  out = out.replace(/[,;]?(?:for|when|where|if|with)?h(?:!=|≠|<>|=\/=)0$/, "").replace(/[.;,]+$/, "");
  while (/^\(.*\)$/.test(out) && balanced(out.slice(1, -1))) out = out.slice(1, -1);
  return out;
}

function balanced(text: string): boolean {
  let depth = 0;
  for (const ch of text) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

/* ---------------------------------- Items --------------------------------- */

export interface DerivativeItem {
  formId: string;
  title: string;
  /** How the function is written to the learner, e.g. `f(x) = x^2`. */
  functionLabel: string;
  /** The function's name and input letter, e.g. `f` and `x`. */
  name: string;
  input: string;
  fn: (x: number) => number;
  point: number;
  /** The simplified quotient, as accepted (normalized by `normalizeQuotient`). */
  quotient: readonly string[];
  /** Quotients that show a known slip (an arithmetic or expansion error): readable and not met. */
  quotientSlips?: readonly string[];
  /** The value the slopes approach. */
  limit: number;
  /** The rate's unit as a learner may write it; absent for a function with no units. */
  units?: { accept: readonly string[]; known: readonly string[] };
  /** What the point is, in the learner's words (`the graph at x = 3`, `the cart at t = 1 second`). */
  where: string;
  /** Words for what the number measures (rate words) and what it is not (height or position words). */
  meaning: { rate: readonly string[]; value: readonly string[] };
}

const RATE_WORDS = ["slope", "slopes", "steep", "steepness", "steeper", "gradient", "tangent", "rate", "increasing", "rising", "changing", "change", "derivative"] as const;
const HEIGHT_WORDS = ["height", "high", "tall", "output", "y-value", "y-coordinate"] as const;
const MOTION_RATE_WORDS = ["speed", "velocity", "fast", "moving", "rate", "per", "instantaneous", "derivative", "changing", "change", "changes", "increasing"] as const;
const MOTION_VALUE_WORDS = ["position", "distance", "far", "away", "location", "travelled", "traveled", "total"] as const;

/** The secant slope over [a, a + h] (or [a + h, a] for a negative step). */
const forward = (item: DerivativeItem, h: number): number => (item.fn(item.point + h) - item.fn(item.point)) / h;
/** The secant slope over [a - h, a + h]: a symmetric difference, another accepted strategy. */
const symmetric = (item: DerivativeItem, h: number): number => (item.fn(item.point + h) - item.fn(item.point - h)) / (2 * h);
const close = (value: number, target: number): boolean => Math.abs(value - target) <= 0.011 + Math.abs(target) * 0.005;

/**
 * The learner's own secant table. At least two rows hold a step and its
 * slope (a third row may be left empty), every step is nonzero, the steps
 * differ in size and at least one is within 0.1 of 0, and each slope is the
 * secant slope for its step (forward, backward or symmetric), to rounding.
 */
function secantTable(item: DerivativeItem) {
  return (reading: FormReading): CriterionReading => {
    const rows = reading.table("steps");
    if (rows.every((row) => row.every((cell) => cell.length === 0))) return { outcome: "blank" };
    const started = rows.filter((row) => row.some((cell) => cell.length > 0));
    if (started.some((row) => row.some((cell) => cell.length === 0))) return { outcome: "blank", detail: "incomplete" };
    if (started.length < 2) return { outcome: "blank", detail: "incomplete" };
    const numbers = started.map((row) => row.map(readCellNumber));
    if (numbers.some((row) => row.some((value) => value === null))) return { outcome: "outside_rubric", detail: "unreadable" };
    const pairs = numbers as number[][];
    if (pairs.some(([h]) => h === 0)) return { outcome: "not_met", detail: "zero_step" };
    const sizes = pairs.map(([h]) => Math.abs(h!));
    if (new Set(sizes).size !== sizes.length) return { outcome: "not_met", detail: "repeated_step" };
    const fits = (h: number, slope: number) => close(slope, forward(item, h)) || close(slope, symmetric(item, h));
    if (pairs.every(([h, slope]) => fits(h!, slope!))) {
      return Math.min(...sizes) <= 0.1 + 1e-9 ? { outcome: "met" } : { outcome: "not_met", detail: "steps_not_small" };
    }
    // Known slips, named so the cue can point at them.
    if (pairs.some(([h, slope]) => !fits(h!, slope!) && close(slope!, item.fn(item.point + h!)))) return { outcome: "not_met", detail: "height_not_slope" };
    if (pairs.some(([h, slope]) => !fits(h!, slope!) && forward(item, h!) !== 0 && close(slope!, 1 / forward(item, h!)))) return { outcome: "not_met", detail: "inverted" };
    return { outcome: "not_met" };
  };
}

/** The simplified quotient for h != 0. Unlisted forms go to review. */
function simplifiedQuotient(item: DerivativeItem) {
  const accepted = new Set(item.quotient.map(normalizeQuotient));
  const slips = new Set((item.quotientSlips ?? []).map(normalizeQuotient));
  return (reading: FormReading): CriterionReading => {
    const typed = normalizeQuotient(reading.text("quotient"));
    if (typed.length === 0) return { outcome: "blank" };
    if (accepted.has(typed)) return { outcome: "met" };
    // Still a fraction over h: not simplified for h != 0.
    if (/\/\(?h\)?$/.test(typed)) return { outcome: "not_met", detail: "not_simplified" };
    // The limit in place of the quotient: h was set to 0 too early.
    if (readCellNumber(typed) !== null && Math.abs(readCellNumber(typed)! - item.limit) < 1e-9) return { outcome: "not_met", detail: "limit_not_quotient" };
    if (slips.has(typed)) return { outcome: "not_met" };
    return { outcome: "outside_rubric" };
  };
}

/** What the number means at the point. A sentence the reader cannot place goes to review. */
function pointMeaning(item: DerivativeItem) {
  const rate = new Set(item.meaning.rate);
  const value = new Set(item.meaning.value);
  return (reading: FormReading): CriterionReading => {
    const typed = reading.text("meaning");
    if (typed.length === 0) return { outcome: "blank" };
    const tokens = normalizeTokens(typed, "en");
    // A written rate unit (`m/s`) says rate too.
    const saysRate = tokens.some((token) => rate.has(token) || (item.units !== undefined && /\/./.test(token)));
    const saysValue = tokens.some((token) => value.has(token));
    // "not the height" next to a rate word is a correct contrast; anything both-and-unclear is a person's call.
    if (saysRate && !saysValue) return { outcome: "met" };
    if (saysValue && !saysRate) return { outcome: "not_met", detail: "value_not_rate" };
    return { outcome: "outside_rubric" };
  };
}

export function derivativeFromWorkDefinition(item: DerivativeItem): ConstructedResponseDefinition {
  const at = `${item.input} = ${item.point}`;
  const fields: EvidenceFormField[] = [
    {
      id: "steps",
      kind: "table",
      label: `Choose nonzero steps h that get closer to 0. For each step, work out the secant slope (${item.name}(${item.point} + h) - ${item.name}(${item.point})) / h.`,
      rows: 3,
      cols: 2,
      columns: ["Step h", "Secant slope"],
    },
    { id: "quotient", kind: "text", label: `Simplify (${item.name}(${item.point} + h) - ${item.name}(${item.point})) / h for h not equal to 0. Write the simplified expression.` },
    {
      id: "limit",
      kind: "number",
      label: item.units ? "What value do the slopes approach as h gets closer to 0? Give the number and its unit." : "What value do the slopes approach as h gets closer to 0?",
    },
    { id: "meaning", kind: "text", label: `What does that value tell you about ${item.where}?` },
  ];
  const limitTargets: NumberTarget[] = [{ value: item.limit, tolerance: 0.001, ...(item.units ? { units: item.units.accept } : {}) }];
  // The right number in a unit the rubric knows is wrong here (a distance, not a rate): `unit_mismatch`.
  const limitReject: NumberTarget[] = item.units ? [{ value: item.limit, tolerance: 0.001, units: item.units.known }] : [];
  const criteria: ConstructedResponseCriterion[] = [
    {
      id: "secant-slopes",
      statement: `Computes secant slopes of ${item.functionLabel} at ${at} for at least two nonzero steps of different sizes, at least one within 0.1 of 0 (either side; a symmetric difference is accepted), each to rounding.`,
      check: { kind: "custom", fieldIds: ["steps"], evaluate: secantTable(item) },
      cue: `Check one row again: put your step into (${item.name}(${item.point} + h) - ${item.name}(${item.point})) / h and work it out.`,
      cues: {
        incomplete: "Finish each row you started, and fill in at least two rows: a step and its slope.",
        zero_step: "A step of 0 gives 0/0. Choose steps that are close to 0 but not 0.",
        repeated_step: "Two rows use the same size of step. Make each step a different size.",
        steps_not_small: "Choose at least one step much closer to 0, so you can see where the slopes settle.",
        height_not_slope: `Your slope column shows heights of ${item.name}. Divide the change in ${item.name} by the step.`,
        inverted: `Check which change goes on top: the change in ${item.name}, divided by the step h.`,
        unreadable: "Write each step and slope as a number, like 0.1 or 1/10.",
      },
    },
    {
      id: "quotient",
      statement: `Simplifies the difference quotient of ${item.functionLabel} at ${at} for h != 0 to ${item.quotient[0]} (any order of terms).`,
      check: { kind: "custom", fieldIds: ["quotient"], evaluate: simplifiedQuotient(item) },
      cue: `Expand ${item.name}(${item.point} + h), subtract ${item.name}(${item.point}), then divide every term by h.`,
      cues: {
        not_simplified: "Your expression still divides by h. Because h is not 0, divide each term by h.",
        limit_not_quotient: "This part asks for the quotient while h is not 0, so h is still in it.",
      },
    },
    {
      id: "limit",
      statement: `States the value the slopes approach: ${item.limit}${item.units ? ` ${item.units.accept[0]}` : ""}.`,
      check: { kind: "number", fieldId: "limit", accept: limitTargets, ...(limitReject.length ? { reject: limitReject } : {}) },
      cue: "Look at your slope column and your simplified expression. What do they get closer to as h shrinks?",
      ...(item.units
        ? { cues: { unit_missing: "Your rate needs a unit: what is changing, and per what?", unit_mismatch: "Check your unit: is it a distance, or a distance for each unit of time?" } }
        : {}),
    },
    {
      id: "meaning",
      statement: `Interprets the value as the instantaneous rate (slope) at ${at}, not as the function's value there.`,
      check: { kind: "custom", fieldIds: ["meaning"], evaluate: pointMeaning(item) },
      cue: `Say what your number measures at ${at}.`,
      cues: { value_not_rate: item.units ? `Is your number where it is at ${at}, or how fast it is changing then?` : `Is your number how high the graph is at ${at}, or how steep it is there?` },
    },
  ];
  return {
    contractVersion: CONSTRUCTED_RESPONSE_CONTRACT_VERSION,
    formId: item.formId,
    version: 1,
    title: item.title,
    fields,
    criteria,
    review: {
      route: "adult_review",
      reviewerNote: `Check work the rules could not read: a table cell that is not a plain number, a quotient written another way (another letter for the step, an unexpanded but correct form), a meaning sentence that names both a rate and a value, or a unit this rubric does not list. Accepted: a secant slope of ${item.functionLabel} at ${at} for each step, the quotient ${item.quotient[0]}, the value ${item.limit}${item.units ? ` ${item.units.accept[0]}` : ""}.`,
    },
  };
}

/* ------------------------------- The four items ---------------------------- */

const ABSTRACT_MEANING = { rate: RATE_WORDS, value: HEIGHT_WORDS };

/** Independent check: f(x) = x^2 at x = 3. The quotient is 6 + h, the slopes approach 6. */
export const NOVA_DERIVATIVE_CHECK_FORM = derivativeFromWorkDefinition({
  formId: "nova.derivative-limit.check",
  title: "Grade 11 derivative as a limit: independent check, f(x) = x^2 at x = 3",
  functionLabel: "f(x) = x^2",
  name: "f",
  input: "x",
  fn: (x) => x * x,
  point: 3,
  quotient: ["6 + h", "h + 6", "6 + 1h", "1h + 6"],
  quotientSlips: ["9 + h", "h + 9", "3 + h", "h + 3", "6h + h^2", "h^2 + 6h"],
  limit: 6,
  where: "the graph of f at x = 3",
  meaning: ABSTRACT_MEANING,
});

/** Reserve recheck: g(x) = 2x^2 at x = 1. The quotient is 4 + 2h, the slopes approach 4. */
export const NOVA_DERIVATIVE_RECHECK_FORM = derivativeFromWorkDefinition({
  formId: "nova.derivative-limit.recheck",
  title: "Grade 11 derivative as a limit: reserve recheck, g(x) = 2x^2 at x = 1",
  functionLabel: "g(x) = 2x^2",
  name: "g",
  input: "x",
  fn: (x) => 2 * x * x,
  point: 1,
  quotient: ["4 + 2h", "2h + 4", "2(2 + h)", "2(h + 2)"],
  quotientSlips: ["2 + 2h", "2h + 2", "4 + h", "h + 4", "4h + 2h^2", "2h^2 + 4h"],
  limit: 4,
  where: "the graph of g at x = 1",
  meaning: ABSTRACT_MEANING,
});

/** Delayed form: k(x) = x^2 + x at x = 2. The quotient is 5 + h, the slopes approach 5. */
export const NOVA_DERIVATIVE_DELAYED_FORM = derivativeFromWorkDefinition({
  formId: "nova.derivative-limit.delayed",
  title: "Grade 11 derivative as a limit: delayed form, k(x) = x^2 + x at x = 2",
  functionLabel: "k(x) = x^2 + x",
  name: "k",
  input: "x",
  fn: (x) => x * x + x,
  point: 2,
  quotient: ["5 + h", "h + 5", "5 + 1h", "1h + 5"],
  quotientSlips: ["4 + h", "h + 4", "6 + h", "h + 6", "5h + h^2", "h^2 + 5h"],
  limit: 5,
  where: "the graph of k at x = 2",
  meaning: ABSTRACT_MEANING,
});

const METERS_PER_SECOND = ["m/s", "meters/second", "metres/second", "meter/second", "metre/second", "m/sec", "meters/sec", "metres/sec", "ms^-1", "m·s^-1"];

/**
 * Fresh transfer: a cart's position s(t) = t^2 + 5t meters at t = 1 second.
 * The quotient is 7 + h, the velocity 7 m/s. A different function, point and
 * setting from the check, with units.
 */
export const NOVA_DERIVATIVE_TRANSFER_FORM = derivativeFromWorkDefinition({
  formId: "nova.derivative-limit.transfer",
  title: "Grade 11 derivative as a limit: transfer, cart position s(t) = t^2 + 5t meters at t = 1 second",
  functionLabel: "s(t) = t^2 + 5t (meters, t in seconds)",
  name: "s",
  input: "t",
  fn: (t) => t * t + 5 * t,
  point: 1,
  quotient: ["7 + h", "h + 7", "7 + 1h", "1h + 7"],
  quotientSlips: ["6 + h", "h + 6", "5 + h", "h + 5", "7h + h^2", "h^2 + 7h"],
  limit: 7,
  units: { accept: METERS_PER_SECOND, known: ["m", "meters", "metres", "s", "seconds", "m/s^2", "m/s²"] },
  where: "the cart at t = 1 second",
  meaning: { rate: MOTION_RATE_WORDS, value: MOTION_VALUE_WORDS },
});

/** Every definition version 2 of the lesson serves, in step order (registered in `CONSTRUCTED_RESPONSE_DEFINITIONS`). */
export const NOVA_DERIVATIVE_LIMIT_DEFINITIONS: readonly ConstructedResponseDefinition[] = [
  NOVA_DERIVATIVE_CHECK_FORM,
  NOVA_DERIVATIVE_TRANSFER_FORM,
  NOVA_DERIVATIVE_RECHECK_FORM,
  NOVA_DERIVATIVE_DELAYED_FORM,
];
