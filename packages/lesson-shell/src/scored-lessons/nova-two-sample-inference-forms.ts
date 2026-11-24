/**
 * constructed-response/v1 definitions for Nova's Grade 12 "Estimate or test
 * a gap between independent groups" (`aivo.math.12.two-sample-inference`,
 * scored lesson v2; C24).
 *
 * The learner reports their own comparison and conclusion from two
 * independent samples, and each part is read on its own:
 *   1. the group order: which group is subtracted from which;
 *   2. the method, with a reason it fits the study;
 *   3. the conditions the method needs, checked;
 *   4. the point estimate, signed for the learner's own order;
 *   5. the 95% interval, signed for the learner's own order;
 *   6. a conclusion the sampling design supports.
 * Either group order is accepted, with the sign that goes with it: an
 * estimate and interval for (B - A) are the negatives of those for (A - B).
 * A conclusion is read for scope first: a causal claim from an observational
 * survey, a claim about every individual, or a claim about people the study
 * did not sample is not met, even when every number is right.
 *
 * Four items share one factory and one rubric. The check, the reserve
 * recheck and the delayed form are two-proportion intervals from random
 * surveys (association only, about the two sampled populations). The
 * transfer is a two-mean interval from a randomized experiment on
 * volunteers (a causal claim about the treatments is supported, for people
 * like the volunteers; a claim about all students is not).
 *
 * Deterministic only. A sentence the readers below cannot place is
 * `outside_rubric` and goes to an adult; it is never called wrong. Whether a
 * justification written in other words is sound is a person's decision.
 *
 * Server-held: this module holds accepted values. Never import it from
 * `client.ts`. It imports nothing at runtime from the scorer module.
 */
import { CONSTRUCTED_RESPONSE_CONTRACT_VERSION, type EvidenceFormField } from "../constructed-response.js";
import type { ConstructedResponseCriterion, ConstructedResponseDefinition, CriterionReading, FormReading } from "../constructed-response-scoring.js";
import { normalizeTokens } from "../task-support/rubric.js";

/* --------------------------------- Reading -------------------------------- */

interface Group {
  /** The name the learner reads. */
  label: string;
  /** Lower-case single words that name the group in a learner's sentence. */
  aliases: readonly string[];
}

export interface TwoSampleItem {
  formId: string;
  title: string;
  parameter: "proportions" | "means";
  design: "random_samples" | "randomized_experiment";
  groups: readonly [Group, Group];
  /** First group minus second group. */
  estimate: number;
  /** The 95% interval for first minus second. */
  interval: readonly [number, number];
  /** Absolute tolerance on each end and on the estimate (rounding, z or t critical values). */
  tolerance: number;
  /** Who the individuals are, for an every-individual claim (`household`, `student`). */
  individuals: readonly string[];
}

const tokensOf = (text: string): string[] => normalizeTokens(text, "en");

/** A typed number, signed, decimal or fraction, with an optional trailing unit. Percent and percentage points come back as a proportion. */
export function readSignedNumber(text: string): { value: number; percent: boolean } | null {
  const cleaned = text.normalize("NFKC").replace(/[−–]/g, "-").trim().toLowerCase();
  const match = /^([-+]?(?:\d+(?:\.\d+)?|\.\d+))(?:\s*\/\s*(\d+(?:\.\d+)?))?\s*(%|percent|percentage\s*points?|points?|pts?|cm|centimeters|centimetres|hours?|h)?\.?$/.exec(cleaned);
  if (!match) return null;
  const value = Number(match[1]) / (match[2] === undefined ? 1 : Number(match[2]));
  if (!Number.isFinite(value)) return null;
  const unit = match[3] ?? "";
  return { value, percent: /^(%|percent|percentage|points?|pts?)/.test(unit) };
}

/** A proportion difference may be written as a proportion (0.14) or in percentage points (14, 14%). */
function asScale(item: TwoSampleItem, read: { value: number; percent: boolean }, peers: number[]): number {
  if (item.parameter !== "proportions") return read.value;
  const inPoints = read.percent || peers.some((value) => Math.abs(value) > 1);
  return inPoints ? read.value / 100 : read.value;
}

/** Which group the learner put first: 0, 1, or null when the sentence does not say. */
function groupOrder(item: TwoSampleItem, text: string): 0 | 1 | null {
  const tokens = tokensOf(text.replace(/[_-]/g, " "));
  const first = (group: Group) => tokens.findIndex((token) => group.aliases.includes(token));
  const a = first(item.groups[0]);
  const b = first(item.groups[1]);
  if (a < 0 || b < 0 || a === b) return null;
  // "minus", "-", "−", "subtract" or "difference" says it is a difference; "versus" alone does not say which comes first.
  if (!/(?:\bminus\b|-|−|–|\bsubtract|\bdifference\b|\bless\b)/i.test(text)) return null;
  // "B subtracted from A" puts A first.
  if (/\bsubtracted\s+from\b/i.test(text)) return a < b ? 1 : 0;
  return a < b ? 0 : 1;
}

const sign = (order: 0 | 1) => (order === 0 ? 1 : -1);
const near = (value: number, target: number, tolerance: number) => Math.abs(value - target) <= tolerance + 1e-9;

function orderCriterion(item: TwoSampleItem) {
  return (reading: FormReading): CriterionReading => {
    const typed = reading.text("difference");
    if (typed.length === 0) return { outcome: "blank" };
    return groupOrder(item, typed) === null ? { outcome: "outside_rubric" } : { outcome: "met" };
  };
}

const PAIRED = ["paired", "matched", "pairs"];
const PROPORTION_WORDS = ["proportion", "proportions", "prop", "props"];
const MEAN_WORDS = ["mean", "means", "average", "averages"];
const T_WORDS = ["t", "t-interval", "t-test"];
const Z_WORDS = ["z", "z-interval", "z-test"];
const REASON_WORDS = ["independent", "independently", "separate", "random", "randomly", "randomized", "categorical", "yes", "quantitative", "numerical", "measurements", "measured", "assigned", "groups", "samples"];

function methodCriterion(item: TwoSampleItem) {
  return (reading: FormReading): CriterionReading => {
    const typed = reading.text("method");
    if (typed.length === 0) return { outcome: "blank" };
    const tokens = tokensOf(typed.replace(/[_-]/g, " "));
    const has = (words: readonly string[]) => tokens.some((token) => words.includes(token));
    const twoSample = /\b(two|2)[\s-]*(sample|proportion|prop|mean|group)/i.test(typed) || /\bdifference\s+(of|in|between)\b/i.test(typed);
    if (has(PAIRED) && !/\bnot\s+(a\s+)?paired\b/i.test(typed)) return { outcome: "not_met", detail: "paired" };
    const named = item.parameter === "proportions" ? has(PROPORTION_WORDS) || (twoSample && has(Z_WORDS)) : has(MEAN_WORDS) || (twoSample && has(T_WORDS));
    const other = item.parameter === "proportions" ? has(MEAN_WORDS) || has(T_WORDS) : has(PROPORTION_WORDS);
    if (other && !named) return { outcome: "not_met", detail: "wrong_parameter" };
    if (!named || !twoSample) return { outcome: "outside_rubric" };
    // The reason: how the groups were formed, or what kind of data each gives.
    const reasons = tokens.filter((token) => REASON_WORDS.includes(token));
    const because = /\b(because|since|as|so|fits|works|appropriate|suitable|valid)\b/i.test(typed) || reasons.length >= 2;
    return reasons.length > 0 && because ? { outcome: "met" } : { outcome: "not_met", detail: "reason_missing" };
  };
}

const RANDOM_WORDS = ["random", "randomly", "randomized", "independent", "independently", "separate", "assigned", "srs"];
const COUNT_PATTERNS = [
  /\b(at\s+least|more\s+than|over|above|greater\s+than|>=|≥|>)\s*(5|10|15)\b/i,
  /\blarge[\s-]*counts?\b/i,
  /\bsuccess(es)?\b.*\bfailures?\b/i,
  /\bfailures?\b.*\bsuccess(es)?\b/i,
  /\bn\s*p\b|\bnp\s*(and|,)/i,
  /\byes\b.*\bno\b.*\b(10|15)\b/i,
  /\bexpected\s+counts?\b/i,
];
const SIZE_PATTERNS = [
  /\b(n|sample\s+sizes?|each\s+(group|sample))\s*(is|are|of|=|>=|≥|>)?\s*(at\s+least\s+)?(30|32|35|40)\b/i,
  /\b(at\s+least|more\s+than|over|above|>=|≥|>)\s*30\b/i,
  /\bcentral\s+limit\b|\bclt\b/i,
  /\b(no|not|without)\s+(strong\s+|extreme\s+|severe\s+)?(skew|skewness|outliers?)\b/i,
  /\b(nearly|approximately|roughly)\s+normal\b/i,
  /\blarge\s+(enough\s+)?samples?\b/i,
];

function conditionsCriterion(item: TwoSampleItem) {
  return (reading: FormReading): CriterionReading => {
    const typed = reading.text("conditions");
    if (typed.length === 0) return { outcome: "blank" };
    // A claim that a condition fails here may be a careful point a person should weigh: review, never a miss.
    if (/\b(not\s+met|not\s+satisfied|violated|fails?|cannot\s+use|can\s+not\s+use)\b/i.test(typed)) return { outcome: "outside_rubric" };
    const tokens = tokensOf(typed);
    const random = tokens.some((token) => RANDOM_WORDS.includes(token));
    const shape = (item.parameter === "proportions" ? COUNT_PATTERNS : SIZE_PATTERNS).some((pattern) => pattern.test(typed));
    if (random && shape) return { outcome: "met" };
    if (random || shape) return { outcome: "not_met", detail: "one_condition" };
    return { outcome: "outside_rubric" };
  };
}

function estimateCriterion(item: TwoSampleItem) {
  return (reading: FormReading): CriterionReading => {
    const typed = reading.text("estimate");
    if (typed.length === 0) return { outcome: "blank" };
    const difference = reading.text("difference");
    if (difference.length === 0) return { outcome: "blank", detail: "order_missing" };
    const order = groupOrder(item, difference);
    const read = readSignedNumber(typed);
    if (order === null || read === null) return { outcome: "outside_rubric", detail: read === null ? "unreadable" : undefined };
    const value = asScale(item, read, [read.value]);
    const expected = sign(order) * item.estimate;
    if (near(value, expected, item.tolerance)) return { outcome: "met" };
    if (near(value, -expected, item.tolerance)) return { outcome: "not_met", detail: "sign_mismatch" };
    return { outcome: "not_met" };
  };
}

function intervalCriterion(item: TwoSampleItem) {
  return (reading: FormReading): CriterionReading => {
    const raw = reading.interval("interval");
    if (raw.lower.status === "blank" && raw.upper.status === "blank") return { outcome: "blank" };
    if (raw.lower.status === "blank" || raw.upper.status === "blank") return { outcome: "blank", detail: "incomplete" };
    const difference = reading.text("difference");
    if (difference.length === 0) return { outcome: "blank", detail: "order_missing" };
    const order = groupOrder(item, difference);
    // The interval field's values, read with this item's units (percent, percentage points, centimeters).
    const lowerText = raw.lower.status === "ok" ? String(raw.lower.number.value) + (raw.lower.number.unit ? ` ${raw.lower.number.unit}` : "") : "";
    const upperText = raw.upper.status === "ok" ? String(raw.upper.number.value) + (raw.upper.number.unit ? ` ${raw.upper.number.unit}` : "") : "";
    const lo = raw.lower.status === "ok" ? readSignedNumber(lowerText) ?? { value: raw.lower.number.value, percent: false } : null;
    const hi = raw.upper.status === "ok" ? readSignedNumber(upperText) ?? { value: raw.upper.number.value, percent: false } : null;
    if (order === null || !lo || !hi) return { outcome: "outside_rubric", detail: !lo || !hi ? "unreadable" : undefined };
    const peers = [lo.value, hi.value];
    const low = asScale(item, lo, peers);
    const high = asScale(item, hi, peers);
    if (low > high) return { outcome: "not_met", detail: "reversed_bounds" };
    const [a, b] = order === 0 ? item.interval : ([-item.interval[1], -item.interval[0]] as const);
    if (near(low, a, item.tolerance) && near(high, b, item.tolerance)) return { outcome: "met" };
    if (near(low, -b, item.tolerance) && near(high, -a, item.tolerance)) return { outcome: "not_met", detail: "sign_mismatch" };
    return { outcome: "not_met" };
  };
}

const UP = ["higher", "more", "greater", "larger", "bigger", "above", "exceeds", "exceed", "exceeded", "outperforms", "outperformed", "better", "ahead", "taller", "longer"];
const DOWN = ["lower", "less", "fewer", "smaller", "below", "worse", "behind", "shorter"];
const NEGATIONS = ["not", "no", "never", "without", "nor"];
const CAUSE_WORDS = ["cause", "causes", "caused", "causing", "improves", "improved", "increases", "increased", "boosts", "boosted", "raises", "raised"];
const CAUSE_PAIRS: ReadonlyArray<readonly [string, string]> = [["leads", "to"], ["lead", "to"], ["led", "to"], ["effect", "of"], ["effects", "of"], ["due", "to"], ["because", "of"], ["results", "in"], ["result", "in"], ["resulted", "in"]];
const BEYOND_POPULATION = ["country", "nation", "nationwide", "world", "worldwide", "everywhere", "everyone", "everybody"];
const BEYOND_SAMPLE_PAIRS: ReadonlyArray<readonly [string, string]> = [["all", "students"], ["any", "student"], ["students", "everywhere"], ["all", "teenagers"], ["all", "teens"], ["all", "learners"], ["whole", "school"], ["all", "schools"]];

/** Token index of a causal claim that no nearby negation qualifies ("cannot show that it causes" is a caveat, not a claim). */
function causalClaim(tokens: string[]): boolean {
  const negated = (at: number) => tokens.slice(Math.max(0, at - 6), at).some((token) => NEGATIONS.includes(token));
  for (let i = 0; i < tokens.length; i++) {
    if (CAUSE_WORDS.includes(tokens[i]!) && !negated(i)) return true;
    if (CAUSE_PAIRS.some(([a, b]) => tokens[i] === a && tokens[i + 1] === b) && !negated(i)) return true;
  }
  return false;
}

/** Which group the sentence says is higher: 0, 1, or null when it does not say, or says it only under a negation. */
function higherGroup(item: TwoSampleItem, tokens: string[]): 0 | 1 | null {
  const groupAt = (i: number): 0 | 1 | null => (item.groups[0].aliases.includes(tokens[i]!) ? 0 : item.groups[1].aliases.includes(tokens[i]!) ? 1 : null);
  const at = tokens.findIndex((token) => UP.includes(token) || DOWN.includes(token));
  if (at < 0) return null;
  if (tokens.slice(Math.max(0, at - 2), at).some((token) => NEGATIONS.includes(token))) return null;
  let subject: 0 | 1 | null = null;
  for (let i = at - 1; i >= 0 && subject === null; i--) subject = groupAt(i);
  for (let i = at + 1; i < tokens.length && subject === null; i++) subject = groupAt(i);
  if (subject === null) return null;
  const up = UP.includes(tokens[at]!);
  return up ? subject : subject === 0 ? 1 : 0;
}

function conclusionCriterion(item: TwoSampleItem) {
  const higher: 0 | 1 = item.estimate > 0 ? 0 : 1;
  return (reading: FormReading): CriterionReading => {
    const typed = reading.text("conclusion");
    if (typed.length === 0) return { outcome: "blank" };
    const tokens = tokensOf(typed);
    const pair = (pairs: ReadonlyArray<readonly [string, string]>) => tokens.some((token, i) => pairs.some(([a, b]) => token === a && tokens[i + 1] === b));
    // Scope first: correct arithmetic does not rescue a claim the design does not support.
    if (item.design === "random_samples" && causalClaim(tokens)) return { outcome: "not_met", detail: "causal_claim" };
    // "every resident", "each Riverside household": a claim about every individual.
    if (tokens.some((token, i) => (token === "every" || token === "each") && tokens.slice(i + 1, i + 3).some((next) => item.individuals.includes(next)))) return { outcome: "not_met", detail: "individual_claim" };
    if (item.design === "random_samples" && tokens.some((token) => BEYOND_POPULATION.includes(token))) return { outcome: "not_met", detail: "beyond_population" };
    if (item.design === "randomized_experiment" && (pair(BEYOND_SAMPLE_PAIRS) || tokens.some((token) => token === "everyone" || token === "everybody"))) return { outcome: "not_met", detail: "beyond_sample" };
    // The interval sits on one side of 0: "no difference" is not what it shows.
    if (/\bno\s+(convincing\s+|significant\s+|real\s+|clear\s+)?(evidence|difference|gap)\b/i.test(typed) || /\bnot\s+(statistically\s+)?significant\b/i.test(typed)) {
      return { outcome: "not_met", detail: "no_difference" };
    }
    const said = higherGroup(item, tokens);
    if (said === null) return { outcome: "outside_rubric" };
    return said === higher ? { outcome: "met" } : { outcome: "not_met", detail: "direction_reversed" };
  };
}

/* --------------------------------- Factory -------------------------------- */

export function twoSampleInferenceDefinition(item: TwoSampleItem): ConstructedResponseDefinition {
  const [a, b] = item.groups;
  const what = item.parameter === "proportions" ? "proportions" : "means";
  const fields: EvidenceFormField[] = [
    { id: "difference", kind: "text", label: `Which difference are you estimating? Write it as one group minus the other, for example ${a.label} minus ${b.label}.` },
    { id: "method", kind: "text", label: "Which procedure did you use, and why does it fit how these data were collected?" },
    { id: "conditions", kind: "text", label: "Which conditions does that procedure need? Say whether each one is met here." },
    { id: "estimate", kind: "number", label: "Your point estimate of that difference." },
    { id: "interval", kind: "interval", label: "Your 95% confidence interval for that difference." },
    { id: "conclusion", kind: "text", label: "What can you conclude, and about whom?" },
  ];
  const fmt = (value: number) => (item.parameter === "proportions" ? value.toFixed(3) : value.toFixed(2));
  const criteria: ConstructedResponseCriterion[] = [
    {
      id: "group-order",
      statement: `Names the difference as one group minus the other (${a.label} minus ${b.label}, or ${b.label} minus ${a.label}; both are accepted).`,
      check: { kind: "custom", fieldIds: ["difference"], evaluate: orderCriterion(item) },
      cue: "Name both groups, as the first group minus the second.",
    },
    {
      id: "method",
      statement: `Names a two-sample procedure for ${what} (${item.parameter === "proportions" ? "two-proportion z interval" : "two-sample t interval"}) with a reason drawn from how the data were collected or what kind of data they are. A paired procedure, or one for ${item.parameter === "proportions" ? "means" : "proportions"}, is not met.`,
      check: { kind: "custom", fieldIds: ["method"], evaluate: methodCriterion(item) },
      cue: "Name a procedure that compares two groups, and say why it fits how the data were collected.",
      cues: {
        reason_missing: "You named a procedure. Now say why it fits: what kind of data, and how the groups were formed.",
        paired: "The two groups were formed separately, not in matched pairs. Which procedure fits two separate groups?",
        wrong_parameter: item.parameter === "proportions" ? "Check what each group gives you: a proportion of yes answers, or a mean of measurements." : "Check what each group gives you: a mean of measurements, or a proportion of yes answers.",
      },
    },
    {
      id: "conditions",
      statement: item.parameter === "proportions"
        ? "Checks independence (two independent random samples) and the large-counts condition (yes and no counts of at least 10 in each group)."
        : "Checks independence (random assignment to two separate groups) and the sample-size or shape condition (30 or more in each group, or no strong skew or outliers).",
      check: { kind: "custom", fieldIds: ["conditions"], evaluate: conditionsCriterion(item) },
      cue: "Name the conditions this procedure needs, and check each one against the study.",
      cues: { one_condition: "You checked one condition. Which other condition does this procedure need?" },
    },
    {
      id: "estimate",
      statement: `Gives the point estimate for the learner's own order: ${fmt(item.estimate)} for ${a.label} minus ${b.label}, ${fmt(-item.estimate)} for the reverse (within ${item.tolerance}${item.parameter === "proportions" ? "; percentage points accepted" : ""}).`,
      check: { kind: "custom", fieldIds: ["difference", "estimate"], evaluate: estimateCriterion(item) },
      cue: "Work out your estimate again: the first group's result minus the second group's.",
      cues: { sign_mismatch: "Check the sign: your estimate should go with the order you wrote.", order_missing: "Write the difference you are estimating first." },
    },
    {
      id: "interval",
      statement: `Gives the 95% interval for the learner's own order: (${fmt(item.interval[0])}, ${fmt(item.interval[1])}) for ${a.label} minus ${b.label}, (${fmt(-item.interval[1])}, ${fmt(-item.interval[0])}) for the reverse (each end within ${item.tolerance}).`,
      check: { kind: "custom", fieldIds: ["difference", "interval"], evaluate: intervalCriterion(item) },
      cue: "Work out the interval again: your estimate, plus and minus the margin of error for 95% confidence.",
      cues: {
        sign_mismatch: "Your interval's sign does not go with the order you wrote. Check which group comes first.",
        reversed_bounds: "Put the lower end of the interval first.",
        incomplete: "Give both ends of the interval.",
        order_missing: "Write the difference you are estimating first.",
      },
    },
    {
      id: "conclusion",
      statement: item.design === "random_samples"
        ? `States that ${item.estimate > 0 ? a.label : b.label}'s population ${what === "proportions" ? "proportion" : "mean"} is higher, as an association between the two sampled populations. A causal claim, a claim about every individual, or a claim about people outside the two sampled populations is not met.`
        : `States that ${item.estimate > 0 ? a.label : b.label} gives the higher mean. Random assignment supports a causal claim for people like the volunteers; a claim about all students, or about every individual, is not met.`,
      check: { kind: "custom", fieldIds: ["conclusion"], evaluate: conclusionCriterion(item) },
      cue: "Say which group comes out higher, using your interval.",
      cues: {
        causal_claim: "These groups were surveyed, not assigned. Can this study show that one thing causes another?",
        individual_claim: "An interval describes each group as a whole. Does it tell you about every single one?",
        beyond_population: "Which populations were sampled? Keep your conclusion about those two.",
        beyond_sample: "Who took part in this study? Keep your conclusion about people like them.",
        no_difference: "Check where 0 is compared with your interval before you say there is no difference.",
        direction_reversed: "Check which group comes out higher: look at your interval and the order you wrote.",
      },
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
      reviewerNote:
        "Check work the rules could not read: a difference written without both group names, a method or condition stated in other words, a claim that a condition fails, a number in an unlisted unit, and a conclusion that names no direction. Decide whether a justification in other words is sound; the rubric only recognises listed wordings.",
    },
  };
}

/* ------------------------------- The four items ---------------------------- */

/**
 * Independent check: random surveys of Riverside (118 of 200 yes) and
 * Hillcrest (81 of 180 yes) residents. p1 = 0.59, p2 = 0.45, estimate 0.14,
 * 95% two-proportion z interval (0.040, 0.240).
 */
export const NOVA_TWO_SAMPLE_CHECK_FORM = twoSampleInferenceDefinition({
  formId: "nova.two-sample.check",
  title: "Grade 12 two-sample inference: independent check, Riverside and Hillcrest bike-lane survey",
  parameter: "proportions",
  design: "random_samples",
  groups: [
    { label: "Riverside", aliases: ["riverside"] },
    { label: "Hillcrest", aliases: ["hillcrest"] },
  ],
  estimate: 0.14,
  interval: [0.04, 0.24],
  tolerance: 0.011,
  individuals: ["resident", "residents", "person", "household", "voter"],
});

/**
 * Reserve recheck: random surveys of Lakeview (54 of 150) and Pinecrest
 * (70 of 140) households. p1 = 0.36, p2 = 0.50, estimate -0.14, interval
 * (-0.253, -0.027): the second group is higher.
 */
export const NOVA_TWO_SAMPLE_RECHECK_FORM = twoSampleInferenceDefinition({
  formId: "nova.two-sample.recheck",
  title: "Grade 12 two-sample inference: reserve recheck, Lakeview and Pinecrest recycling survey",
  parameter: "proportions",
  design: "random_samples",
  groups: [
    { label: "Lakeview", aliases: ["lakeview"] },
    { label: "Pinecrest", aliases: ["pinecrest"] },
  ],
  estimate: -0.14,
  interval: [-0.253, -0.027],
  tolerance: 0.011,
  individuals: ["household", "households", "home", "family", "resident"],
});

/**
 * Delayed form: random surveys of Eastside (90 of 120) and Westside (78 of
 * 130) riders. p1 = 0.75, p2 = 0.60, estimate 0.15, interval (0.036, 0.264).
 */
export const NOVA_TWO_SAMPLE_DELAYED_FORM = twoSampleInferenceDefinition({
  formId: "nova.two-sample.delayed",
  title: "Grade 12 two-sample inference: delayed form, Eastside and Westside rider survey",
  parameter: "proportions",
  design: "random_samples",
  groups: [
    { label: "Eastside", aliases: ["eastside"] },
    { label: "Westside", aliases: ["westside"] },
  ],
  estimate: 0.15,
  interval: [0.036, 0.264],
  tolerance: 0.011,
  individuals: ["rider", "riders", "person", "passenger", "commuter"],
});

/**
 * Fresh transfer, new data and a new design: 64 volunteer students randomly
 * assigned, 32 to a flashcard app and 32 to a quiz app. Mean score gains
 * 14.2 (SD 3.1) and 11.6 (SD 3.4). Estimate 2.6; a 95% two-sample t
 * interval is about (0.97, 4.23); z or a conservative df shift each end by
 * under 0.05.
 */
export const NOVA_TWO_SAMPLE_TRANSFER_FORM = twoSampleInferenceDefinition({
  formId: "nova.two-sample.transfer",
  title: "Grade 12 two-sample inference: transfer, randomized flashcard and quiz app experiment on volunteers",
  parameter: "means",
  design: "randomized_experiment",
  groups: [
    { label: "Flashcard app", aliases: ["flashcard", "flashcards"] },
    { label: "Quiz app", aliases: ["quiz", "quizzes"] },
  ],
  estimate: 2.6,
  interval: [0.97, 4.23],
  tolerance: 0.07,
  individuals: ["student", "volunteer", "participant", "person", "learner"],
});

/** Every definition version 2 of the lesson serves, in step order (registered in `CONSTRUCTED_RESPONSE_DEFINITIONS`). */
export const NOVA_TWO_SAMPLE_INFERENCE_DEFINITIONS: readonly ConstructedResponseDefinition[] = [
  NOVA_TWO_SAMPLE_CHECK_FORM,
  NOVA_TWO_SAMPLE_TRANSFER_FORM,
  NOVA_TWO_SAMPLE_RECHECK_FORM,
  NOVA_TWO_SAMPLE_DELAYED_FORM,
];
