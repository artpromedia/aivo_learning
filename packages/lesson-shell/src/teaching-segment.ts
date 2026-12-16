/**
 * teaching-segment/v1 — the shared contract for a TEACHER DEMONSTRATION
 * inside a teach step (Teaching-First F2/F3/F7).
 *
 * A teach step that carries `teaching` is rendered as a domain workbench in
 * teacher-model mode: ordered beats whose captions are paired with the exact
 * visible model state, then a hand-over to the learner for guided practice,
 * an optional misconception contrast with an alternative demonstration, and a
 * fresh guided task. Everything here is DATA for approved renderers; no
 * markup, code or navigation ever rides on it.
 *
 * Evidence boundary: nothing a learner does inside a segment is scored or
 * credited. Viewing the model, finishing the beats and the guided picks are
 * participation only; the step still advances through the ordinary
 * `{acknowledged: true}` teach answer. Independent evidence comes from the
 * lesson's later scored steps, served and graded by the server.
 *
 * Exact math: labels, partitions and equality are computed by the functions
 * below (the "math engine" for this model kind), never authored as strings,
 * so a theme can change the object but never the quantity.
 */
import { z } from "zod";
import { getTeachingDomain, getTeachingDomainModelSchemas } from "./teaching/domains/index.js";
import { formatCoefficientTerm, formatExactRatio, formatMathExpression, formatMathTextExpression, formatRatioCoefficientTerm, fraction } from "./teaching-math-format.js";

export const TEACHING_SEGMENT_VERSION = "teaching-segment/v1" as const;

/** The sixteen subject domains a studio can serve (F3/F9). */
export const TEACHING_DOMAINS = [
  "math",
  "reading",
  "writing",
  "science",
  "social_studies",
  "geography",
  "communication",
  "sel",
  "coding",
  "engineering",
  "art",
  "music",
  "pe_health",
  "world_languages",
  "life_skills",
  "executive_function",
] as const;
export type TeachingDomain = (typeof TEACHING_DOMAINS)[number];

/** Model kinds a v1 renderer may implement. A kind no renderer knows falls back to the step's authored chunks. */
export const TEACHING_MODEL_KINDS = [
  "fraction_area",
  "number_line",
  "angle",
  "balance",
  "coordinate",
  "linear_function",
  "count_bond",
  "array",
  "count_compare",
  "shape_attributes",
  "measurement",
  "data_display",
  "pattern",
  "open_line",
  "place_value",
  "tape_diagram",
  "fraction_ops",
  "area_model",
  "ratio_table",
  "expression",
  "function_family",
  "probability",
  "transformation",
  "solid_figure",
  "circle_measure",
  "right_triangle",
  "proof_steps",
  "unit_circle",
  "vector_plane",
  "matrix_grid",
  "rate_of_change",
  "logic_graph",
  "finance_ledger",
] as const;
export type TeachingModelKind = (typeof TEACHING_MODEL_KINDS)[number];

// ---------------------------------------------------------------------------
// Fraction area math engine
// ---------------------------------------------------------------------------

export const MAX_FRACTION_PARTS = 12;

/** A whole as the engine sees it: how it is cut, which parts are shaded. */
export interface FractionWhole {
  parts: number;
  /** Relative part sizes. Absent ⇒ equal parts. Present ⇒ the whole is cut unequally (misconception demos). */
  weights?: number[];
  shaded: number[];
  /** Show the engine's label for the shaded amount under this whole. */
  label?: boolean;
}

export interface PartGeometry {
  index: number;
  /** Start of the part as a 0–1 fraction of the whole. */
  start: number;
  /** Size of the part as a 0–1 fraction of the whole. */
  size: number;
}

/** True when every part has the same size (absent weights are equal by definition). */
export function isEqualPartition(whole: Pick<FractionWhole, "parts" | "weights">): boolean {
  if (!whole.weights) return true;
  return whole.weights.every((w) => Math.abs(w - whole.weights![0]!) < 1e-9);
}

/** Exact 0–1 geometry of each part of a whole. */
export function partitionGeometry(whole: Pick<FractionWhole, "parts" | "weights">): PartGeometry[] {
  const weights = whole.weights ?? Array.from({ length: whole.parts }, () => 1);
  const total = weights.reduce((sum, w) => sum + w, 0);
  let cursor = 0;
  return weights.map((w, index) => {
    const part = { index, start: cursor / total, size: w / total };
    cursor += w;
    return part;
  });
}

/**
 * The canonical label for a whole's shaded amount: "n/d" when the parts are
 * equal; null when they are not, because an unequal part is not a unit
 * fraction of the whole and must never be named as one.
 */
export function fractionLabel(whole: Pick<FractionWhole, "parts" | "weights" | "shaded">): string | null {
  if (!isEqualPartition(whole)) return null;
  return `${whole.shaded.length}/${whole.parts}`;
}

/** Value of a whole's shaded amount (equal or unequal parts), 0–1. */
export function shadedValue(whole: Pick<FractionWhole, "parts" | "weights" | "shaded">): number {
  const geo = partitionGeometry(whole);
  return whole.shaded.reduce((sum, i) => sum + (geo[i]?.size ?? 0), 0);
}

/** Compare two equal-sized wholes' shaded amounts: -1, 0 or 1. */
export function compareShaded(a: FractionWhole, b: FractionWhole): -1 | 0 | 1 {
  const d = shadedValue(a) - shadedValue(b);
  if (Math.abs(d) < 1e-9) return 0;
  return d < 0 ? -1 : 1;
}

/**
 * Guided check for "show one of N equal parts": exactly one part picked of a
 * whole with `parts` equal parts. Deterministic and local — participation
 * feedback, never sent for scoring.
 */
export function isUnitFractionPick(parts: number, picked: readonly number[]): boolean {
  return picked.length === 1 && picked[0]! >= 0 && picked[0]! < parts;
}

const wholeSchema = z
  .object({
    parts: z.number().int().min(1).max(MAX_FRACTION_PARTS),
    weights: z.array(z.number().positive()).optional(),
    shaded: z.array(z.number().int().min(0)).default([]),
    label: z.boolean().optional(),
  })
  .strict()
  .superRefine((w, ctx) => {
    if (w.weights && w.weights.length !== w.parts) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "weights must have one entry per part" });
    if (w.shaded.some((i) => i >= w.parts)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "shaded index out of range" });
    if (new Set(w.shaded).size !== w.shaded.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "shaded indexes must be unique" });
  });

// ---------------------------------------------------------------------------
// Profile-interest realizations (F7)
// ---------------------------------------------------------------------------

/**
 * The construct the model teaches. Variants are allowed per construct: an
 * area-part/whole idea may be realised as ANY single whole cut into equal
 * areas (a bar, a train's cargo panel, a fruit cut into sectors) but never
 * as a set of counted objects (four train cars), which is a different idea.
 */
export const SEGMENT_FRACTION_CONSTRUCTS = ["area_part_whole"] as const;
export type SegmentFractionConstruct = (typeof SEGMENT_FRACTION_CONSTRUCTS)[number];

export const FRACTION_VARIANTS = ["plain", "train_cargo", "orange", "apple"] as const;
export type FractionVariant = (typeof FRACTION_VARIANTS)[number];

/** Shape the renderer draws for a variant. Geometry still comes from the engine. */
export const FRACTION_VARIANT_SHAPE: Record<FractionVariant, "bar" | "panel" | "disc"> = {
  plain: "bar",
  train_cargo: "panel",
  orange: "disc",
  apple: "disc",
};

export const CONSTRUCT_VARIANTS: Record<SegmentFractionConstruct, readonly FractionVariant[]> = {
  area_part_whole: ["plain", "train_cargo", "orange", "apple"],
};

/** Interest slugs (special-interest-engine catalog + common learner words) → variant. */
const INTEREST_VARIANT: Record<string, FractionVariant> = {
  trains: "train_cargo",
  train: "train_cargo",
  vehicles: "train_cargo",
  orange: "orange",
  oranges: "orange",
  fruit: "orange",
  apple: "apple",
  apples: "apple",
};

/**
 * The variant a learner's interest maps to for a construct, or null when the
 * interest has no realization this construct allows. Null means "offer a
 * choice or teach plainly", never "invent an interest".
 */
export function variantForInterest(slug: string | null | undefined, construct: SegmentFractionConstruct): FractionVariant | null {
  if (!slug) return null;
  const v = INTEREST_VARIANT[slug.trim().toLowerCase()];
  return v && CONSTRUCT_VARIANTS[construct].includes(v) ? v : null;
}

const variantCopySchema = z
  .object({
    variant: z.enum(FRACTION_VARIANTS),
    /** Learner-facing name of the picture ("Train cargo"). */
    label: z.string().min(1).max(40),
    /** One short context sentence shown before the first beat. */
    intro: z.string().min(1).max(200).optional(),
    /** Nouns substituted into `{whole}`, `{wholes}`, `{part}`, `{parts}` in captions and prompts. */
    nouns: z
      .object({
        whole: z.string().min(1).max(30),
        wholes: z.string().min(1).max(30),
        part: z.string().min(1).max(30),
        parts: z.string().min(1).max(30),
      })
      .strict(),
  })
  .strict();
export type FractionVariantCopy = z.infer<typeof variantCopySchema>;

/** Fill `{whole}`/`{wholes}`/`{part}`/`{parts}` from a variant's nouns. Unknown tokens stay as written. */
export function realizeText(text: string, copy: Pick<FractionVariantCopy, "nouns">): string {
  return text.replace(/\{(whole|wholes|part|parts)\}/g, (_, key: keyof FractionVariantCopy["nouns"]) => copy.nouns[key]);
}

// ---------------------------------------------------------------------------
// Beats, hand-over and misconception
// ---------------------------------------------------------------------------

export const TEACHING_BEAT_ACTIONS = ["show_whole", "split", "highlight", "label", "align", "overlay", "compare"] as const;

const beatSchema = z
  .object({
    id: z.string().min(1).max(40),
    action: z.enum(TEACHING_BEAT_ACTIONS),
    /** The exact model state visible AFTER this beat. */
    wholes: z.array(wholeSchema).min(1).max(2),
    /** Draw the wholes edge-aligned on one axis (comparison). */
    aligned: z.boolean().optional(),
    /** Caption = narration: the words paired with this visible state. */
    caption: z.string().min(1).max(280),
    /** The reasoning step the caption demonstrates (why this change matters). */
    why: z.string().min(1).max(200).optional(),
  })
  .strict();
export type TeachingBeat = z.infer<typeof beatSchema>;

const guidedTaskSchema = z
  .object({
    id: z.string().min(1).max(40),
    prompt: z.string().min(1).max(200),
    /** Learner shows ONE of `parts` equal parts. */
    parts: z.number().int().min(2).max(MAX_FRACTION_PARTS),
    state: z.object({
      parts: z.number().int().min(2).max(MAX_FRACTION_PARTS),
      numerator: z.number().int().min(0).max(MAX_FRACTION_PARTS),
    }).strict().optional(),
    choices: z.array(z.object({ label: z.string().min(1).max(40) }).strict()).length(3).optional(),
    correct: z.number().int().min(0).max(2).optional(),
    hints: z.array(z.string().min(1).max(200)).max(3).default([]),
    right: z.string().min(1).max(200),
  })
  .strict()
  .superRefine((task, ctx) => {
    if (task.choices && task.correct === undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "guided choice task requires correct index" });
    if (task.correct !== undefined && task.correct >= (task.choices?.length ?? 0)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "guided correct index is out of range" });
    if (task.state && task.parts !== task.state.parts) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "guided task state must match its displayed parts" });
    if (task.state && task.choices && task.correct !== undefined) {
      const expected = fractionLabel({
        parts: task.state.parts,
        shaded: Array.from({ length: task.state.numerator }, (_, index) => index),
      });
      if (task.choices[task.correct]?.label !== expected) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "guided choice must match its fraction task state" });
      }
    }
  });
export type TeachingGuidedTask = z.infer<typeof guidedTaskSchema>;

const misconceptionSchema = z
  .object({
    id: z.string().min(1).max(40),
    prompt: z.string().min(1).max(200),
    /** The deliberately unequal cut shown to the learner. */
    whole: wholeSchema,
    /** Whether the claim in `prompt` is true for `whole` (computed check, see below). */
    claimHolds: z.boolean(),
    feedbackYes: z.string().min(1).max(200),
    feedbackNo: z.string().min(1).max(200),
    /** The alternative equal-parts demonstration (a different representation than the main model). */
    reteach: z.array(beatSchema).min(1).max(4),
    /** Fresh guided action after the reteach. */
    fresh: guidedTaskSchema,
  })
  .strict()
  .superRefine((m, ctx) => {
    if (m.claimHolds !== isEqualPartition(m.whole)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the engine's equal-partition check" });
    }
  });

export const fractionAreaModelSchema = z
  .object({
    kind: z.literal("fraction_area"),
    construct: z.enum(SEGMENT_FRACTION_CONSTRUCTS),
    beats: z.array(beatSchema).min(2).max(10),
    guided: guidedTaskSchema,
    misconception: misconceptionSchema.optional(),
    variants: z.array(variantCopySchema).min(1).max(FRACTION_VARIANTS.length),
  })
  .strict()
  .superRefine((m, ctx) => {
    if (!m.variants.some((v) => v.variant === "plain")) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "a plain variant is required" });
    for (const v of m.variants) {
      if (!CONSTRUCT_VARIANTS[m.construct].includes(v.variant)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `variant ${v.variant} is not valid for ${m.construct}` });
    }
    if (new Set(m.variants.map((v) => v.variant)).size !== m.variants.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "duplicate variant" });
    if (new Set(m.beats.map((b) => b.id)).size !== m.beats.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "duplicate beat id" });
  });
export type FractionAreaModel = z.infer<typeof fractionAreaModelSchema>;

const numberLineStateSchema = z.object({
  start: z.number().finite(),
  end: z.number().finite(),
  partitions: z.number().int().min(1).max(24),
  hops: z.number().int().min(0),
  showLanding: z.boolean().optional(),
  tickLabels: z.boolean().optional(),
}).strict().superRefine((s, ctx) => {
  if (s.hops > s.partitions) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "hops must not exceed partitions" });
});
const angleStateSchema = z.object({
  degrees: z.number().int().min(0).max(360),
  otherDegrees: z.number().int().min(0).max(360).optional(),
  focus: z.enum(["additive", "supplementary"]).optional(),
  showMeasure: z.boolean().optional(),
  showOther: z.boolean().optional(),
  rightMark: z.boolean().optional(),
  rayScale: z.number().min(0.4).max(1).optional(),
  overlayScale: z.number().min(0.4).max(1).optional(),
}).strict().superRefine((s, ctx) => {
  if (s.rightMark && s.degrees !== 90) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "rightMark is only valid at 90 degrees" });
});
const balanceStateSchema = z.object({
  xCount: z.number().int().min(1).max(3),
  leftUnits: z.number().int().min(0).max(20),
  rightUnits: z.number().int().min(0).max(40),
  removedLeft: z.number().int().min(0),
  removedRight: z.number().int().min(0),
  showSolution: z.boolean().optional(),
}).strict().superRefine((s, ctx) => {
  if (s.removedLeft > s.rightUnits || s.removedRight > s.rightUnits) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "removed units exceed the shown units" });
  if (s.rightUnits - s.leftUnits < 0 || (s.rightUnits - s.leftUnits) % s.xCount !== 0) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "balance solution must be a non-negative integer" });
});
const coordinateStateSchema = z.object({
  min: z.number().int().min(-10).max(0).optional(),
  max: z.number().int().min(4).max(10),
  points: z.array(z.object({ x: z.number().int().min(-10), y: z.number().int().min(-10), show: z.boolean().optional(), label: z.boolean().optional() }).strict()).max(5),
  trace: z.object({ x: z.number().int().min(-10), y: z.number().int().min(-10) }).strict().optional(),
  polygon: z.boolean().optional(),
}).strict().superRefine((s, ctx) => {
  const min = s.min ?? 0;
  if (s.points.some(p => p.x < min || p.y < min || p.x > s.max || p.y > s.max) ||
    (s.trace && (s.trace.x < min || s.trace.y < min || s.trace.x > s.max || s.trace.y > s.max))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "coordinate is outside the grid" });
  }
});
const linearFunctionStateSchema = z.object({
  points: z.tuple([
    z.tuple([z.number().int().min(-6).max(6), z.number().int().min(-6).max(6)]),
    z.tuple([z.number().int().min(-6).max(6), z.number().int().min(-6).max(6)]),
  ]),
  showRiseRun: z.boolean().optional(),
  showSlope: z.boolean().optional(),
  showLine: z.boolean().optional(),
  showIntercept: z.boolean().optional(),
  showEquation: z.boolean().optional(),
}).strict().superRefine((s, ctx) => {
  if (s.points[0][0] === s.points[1][0]) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "linear points need distinct x values" });
});
const countBondStateSchema = z.object({
  total: z.number().int().min(1).max(10),
  left: z.number().int().min(0).max(10),
  right: z.number().int().min(0).max(10),
  showEquation: z.boolean().optional(),
}).strict().superRefine((s, ctx) => {
  if (s.left + s.right > s.total) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "bond parts cannot exceed total" });
});
const arrayStateSchema = z.object({
  rows: z.number().int().min(1).max(14),
  columns: z.number().int().min(1).max(14),
  filledRows: z.number().int().min(0).max(14),
  showEquation: z.boolean().optional(),
  focus: z.enum(["divide", "commute", "factors", "gcf", "divide_remainder"]).optional(),
  remainder: z.number().int().min(0).max(100).optional(),
  other: z.number().int().min(1).max(1000).optional(),
  target: z.number().int().min(1).max(1000).optional(),
}).strict().superRefine((s, ctx) => {
  if (s.filledRows > s.rows) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "filledRows cannot exceed rows" });
  if (s.focus === "gcf" && s.target !== undefined && s.target !== s.rows * s.columns) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "gcf target must match the array dimensions" });
  }
});

const countCompareStateSchema = z.object({
  focus: z.enum(["count_touch", "match", "more_fewer", "subitize", "one_more", "one_less"]),
  leftCount: z.number().int().min(0).max(12),
  rightCount: z.number().int().min(0).max(12),
  showTags: z.boolean().optional(),
  spread: z.boolean().optional(),
  claim: z.enum(["spread-more", "touch-twice"]).optional(),
}).strict();
const shapeAttributesStateSchema = z.object({
  focus: z.enum(["name", "sides_vertices", "flat_solid", "compose", "position", "orientation", "equal_shares", "classify", "hierarchy", "lines", "symmetry", "triangle_inequality", "definitions"]),
  shape: z.enum(["triangle", "square", "rectangle", "rhombus", "trapezoid", "pentagon", "hexagon", "circle", "cube"]),
  highlight: z.enum(["sides", "vertices", "shares", "symmetry", "parallel", "right"]).optional(),
  shares: z.number().int().min(1).max(12).optional(),
  shareWeights: z.array(z.number().positive()).min(1).max(12).optional(),
  rotated: z.boolean().optional(),
  sideLengths: z.array(z.number().positive().max(20)).length(3).optional(),
  claim: z.enum(["rotated-triangle", "unequal-shares", "square-not-rectangle", "triangle-inequality"]).optional(),
}).strict();
const measurementStateSchema = z.object({
  tool: z.enum(["ruler", "clock", "coins", "scale", "liquid", "compare_length"]),
  value: z.number().finite().min(0).max(10000),
  other: z.number().finite().min(0).max(10000).optional(),
  start: z.number().finite().min(0).max(10000).optional(),
  denominator: z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8)]).optional(),
  unit: z.string().min(1).max(20),
  hour: z.number().int().min(1).max(12).optional(),
  minute: z.number().int().min(0).max(59).optional(),
  coins: z.array(z.object({ denomination: z.union([z.literal(1), z.literal(5), z.literal(10), z.literal(25)]), count: z.number().int().min(0).max(100) }).strict()).max(4).optional(),
  otherCoins: z.array(z.object({ denomination: z.union([z.literal(1), z.literal(5), z.literal(10), z.literal(25)]), count: z.number().int().min(0).max(100) }).strict()).max(4).optional(),
  claim: z.enum(["ruler-endmark", "ignore-hour", "coin-count", "unaligned-lengths"]).optional(),
}).strict();
const dataDisplayStateSchema = z.object({
  view: z.enum(["picture", "tally", "bar", "line_plot", "dot_plot", "histogram", "box", "scatter", "sample_means", "normal"]),
  focus: z.enum(["read", "compare", "center", "spread", "fraction_difference", "shape", "variability", "fit", "sort", "random_sample", "inference", "study_design", "normal"]),
  values: z.array(z.number().finite().min(-10000).max(10000)).min(1).max(100),
  other: z.array(z.number().finite().min(-10000).max(10000)).max(100).optional(),
  scale: z.number().finite().positive().max(100).optional(),
  showCounts: z.boolean().optional(),
      claim: z.enum(["mean-middle", "picture-scale", "correlation-causation", "range-count", "compare-order"]).optional(),
}).strict().superRefine((s, ctx) => {
  if (s.view === "scatter" && s.values.length % 2 !== 0) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "scatter values must be x/y pairs" });
});
const patternStateSchema = z.object({
  view: z.enum(["repeat", "grow", "sequence", "odd_even", "machine", "two_rules", "compose"]),
  core: z.array(z.enum(["red", "blue", "yellow", "green", "circle", "square", "triangle"])).min(1).max(8).optional(),
  start: z.number().finite().min(-1000).max(10000),
  step: z.number().finite().min(-1000).max(10000),
  rule: z.enum(["add", "multiply"]).optional(),
  f: z.object({ rule: z.enum(["add", "multiply"]), by: z.number().finite() }).strict().optional(),
  g: z.object({ rule: z.enum(["add", "multiply"]), by: z.number().finite() }).strict().optional(),
  x: z.number().finite().optional(),
  other: z.number().finite().min(-1000).max(10000).optional(),
  showNext: z.boolean().optional(),
  claim: z.enum(["first-only", "add-for-multiply", "looks-even", "function-order"]).optional(),
}).strict();
const openLineStateSchema = z.object({
  focus: z.enum(["count_on", "add", "subtract", "round", "compare", "signed", "signed_add", "signed_multiply", "absolute", "inequality", "irrational", "decimal"]),
  min: z.number().finite().min(-10000).max(10000),
  max: z.number().finite().min(-10000).max(10000),
  step: z.number().finite().positive().max(10000),
  start: z.number().finite().min(-10000).max(10000),
  jumps: z.array(z.number().finite().min(-10000).max(10000)).max(20),
  showLanding: z.boolean().optional(),
  comparisonDirection: z.enum(["greater", "less"]).optional(),
  roundTo: z.number().finite().positive().max(10000).optional(),
  ray: z.object({ direction: z.enum(["less", "greater"]), closed: z.boolean() }).strict().optional(),
  other: z.number().finite().min(-10000).max(10000).optional(),
  irrational: z.string().min(1).max(20).optional(),
  radicand: z.number().finite().min(0).max(10000).optional(),
  offset: z.number().finite().min(-10000).max(10000).optional(),
  claim: z.enum(["midpoint-down", "negative-order", "open-includes", "absolute-negative"]).optional(),
}).strict().superRefine((s, ctx) => {
  if (s.min >= s.max || s.start < s.min || s.start > s.max) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "open line range must include its start" });
  const landing = openLineLanding(s);
  if (landing < s.min || landing > s.max) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "open line jumps must stay in range" });
});
const placeValuePlacesSchema = z.array(z.object({
  power: z.number().int().min(-3).max(6),
  count: z.number().int().min(0).max(19),
}).strict()).max(10);
const placeValueStateSchema = z.object({
  focus: z.enum(["teen", "tens_ones", "tens_only", "hundreds", "hundreds_only", "compare", "ten_more", "add_regroup", "subtract_regroup", "multiply_tens", "ten_times", "power_shift", "decimal_compare", "decimal_add", "sci_notation", "repeating_decimal"]),
  value: z.number().finite().optional(),
  otherValue: z.number().finite().optional(),
  places: placeValuePlacesSchema.min(1),
  otherPlaces: placeValuePlacesSchema.optional(),
  showNumeral: z.boolean(),
  regroup: z.boolean().optional(),
  claim: z.enum(["decimal-place", "subtract-digits", "add-digits", "sci-notation", "repeating-decimal", "operation-answer"]).optional(),
  claimAnswer: z.string().optional(),
}).strict();
const tapeDiagramStateSchema = z.object({
  focus: z.enum(["part_whole", "compare", "equal_groups", "two_step", "multiplicative_compare", "ratio"]),
  a: z.number().finite().min(0).max(10000),
  b: z.number().finite().min(0).max(10000),
  first: z.number().finite().min(0).max(10000).optional(),
  second: z.number().finite().min(0).max(10000).optional(),
  showResult: z.boolean().optional(),
  claim: z.enum(["times-means-add"]).optional(),
}).strict();
const fractionOpsStateSchema = z.object({
  op: z.enum(["equivalent", "whole_as_fraction", "compare_benchmark", "add", "mixed", "multiply_whole", "tenths_hundredths", "decimal", "divide_whole", "scaling", "whole_by_unit", "unit_by_whole", "multiply", "divide"]),
  a: z.object({ numerator: z.number().int().min(0).max(1000), denominator: z.number().int().min(1).max(1000) }).strict(),
  b: z.object({ numerator: z.number().int().min(0).max(1000), denominator: z.number().int().min(1).max(1000) }).strict().optional(),
  whole: z.number().int().min(1).max(1000).optional(),
  decimalA: z.number().finite().optional(),
  decimalB: z.number().finite().optional(),
  showResult: z.boolean().optional(),
  claim: z.enum(["add-denominators", "multiply-bigger", "divide-unit-shrinks"]).optional(),
}).strict();
const areaModelStateSchema = z.object({
  view: z.enum(["tile", "perimeter", "distributive", "composite", "volume", "volume_composite", "triangle", "fraction_sides", "square_root"]),
  rows: z.number().int().min(1).max(1000),
  columns: z.number().int().min(1).max(1000),
  area: z.number().int().min(1).max(1000000).optional(),
  depth: z.number().int().min(1).max(1000).optional(),
  split: z.number().int().min(1).max(1000).optional(),
  unitNumerator: z.number().int().min(1).max(1000).optional(),
  unitDenominator: z.number().int().min(1).max(1000).optional(),
  showResult: z.boolean().optional(),
  claim: z.enum(["perimeter-area", "visible-cubes", "triangle-base-height"]).optional(),
}).strict().superRefine((s, ctx) => {
  if (s.split !== undefined && s.split >= s.columns) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "split must leave two positive rectangles" });
  if (s.view === "square_root" && s.area !== undefined && s.area !== s.rows * s.columns) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "square root area must match the square dimensions" });
  }
});

const batchTwoNumberSchema = z.number().finite().min(-10000).max(10000);
const batchTwoVectorSchema = z.array(batchTwoNumberSchema).min(1).max(20);
const batchTwoMatrixSchema = z.array(z.array(batchTwoNumberSchema).min(1).max(8)).min(1).max(8);
const batchTwoPointsSchema = z.array(z.tuple([batchTwoNumberSchema, batchTwoNumberSchema])).min(1).max(12);
const specialIntegerSchema = z.number().int().min(-1_000_000_000).max(1_000_000_000);
const specialDetailSchema = z.object({
  focus: z.string().min(1).max(40),
  values: z.array(specialIntegerSchema).max(40),
  text: z.array(z.string().max(80)).max(20),
  nodes: z.array(z.string().max(8)).max(8),
  edges: z.array(z.tuple([z.string().max(8), z.string().max(8), batchTwoNumberSchema])).max(24),
  flags: z.array(z.boolean()).max(8),
  claim: z.string().max(40).optional(),
}).strict();
const batchTwoStateSchema = z.object({
  focus: z.string().min(1).max(40),
  view: z.string().min(1).max(40).optional(),
  op: z.string().min(1).max(40).optional(),
  family: z.string().min(1).max(40).optional(),
  shape: z.string().min(1).max(40).optional(),
  theorem: z.string().min(1).max(60).optional(),
  axis: z.enum(["x", "y"]).optional(),
  unit: z.string().min(1).max(24).optional(),
  quantityLabels: z.tuple([z.string().min(1).max(24), z.string().min(1).max(24)]).optional(),
  tableCounts: z.tuple([
    z.number().int().nonnegative(),
    z.number().int().nonnegative(),
    z.number().int().nonnegative().nullable(),
    z.number().int().nonnegative().nullable(),
  ]).optional(),
  proofSteps: z.array(z.object({
    statement: z.string().min(1).max(120),
    reason: z.string().min(1).max(120),
  }).strict()).max(8).optional(),
  a: z.union([batchTwoNumberSchema, batchTwoVectorSchema, batchTwoMatrixSchema]).optional(),
  b: z.union([batchTwoNumberSchema, batchTwoVectorSchema, batchTwoMatrixSchema]).optional(),
  c: batchTwoNumberSchema.optional(),
  values: z.array(batchTwoNumberSchema).max(100).optional(),
  points: batchTwoPointsSchema.optional(),
  imagePoints: batchTwoPointsSchema.optional(),
  scale: batchTwoNumberSchema.optional(),
  second: batchTwoNumberSchema.optional(),
  degree: batchTwoNumberSchema.optional(),
  xEnd: batchTwoNumberSchema.optional(),
  angleA: batchTwoNumberSchema.optional(),
  angleB: batchTwoNumberSchema.optional(),
  target: batchTwoNumberSchema.optional(),
  answer: z.string().min(1).max(120).optional(),
  ledger: z.array(z.object({ expression: z.string().min(1).max(100), reason: z.string().min(1).max(120) }).strict()).max(8).optional(),
  showAnswer: z.boolean().optional(),
  claim: z.string().min(1).max(40).optional(),
  variable: z.string().min(1).max(4).optional(),
  pieces: z.array(z.tuple([batchTwoNumberSchema, batchTwoNumberSchema, batchTwoNumberSchema, batchTwoNumberSchema])).max(8).optional(),
  rule: z.enum(["power", "chain"]).optional(),
  outer: batchTwoNumberSchema.optional(),
  inner: batchTwoVectorSchema.optional(),
  n: z.number().int().min(1).max(100).optional(),
  r: z.number().int().min(0).max(100).optional(),
  logic: specialDetailSchema.optional(),
  finance: specialDetailSchema.optional(),
}).strict();

const BATCH_TWO_FOCUSES: Record<string, readonly string[]> = {
  ratio_table: ["convert", "density", "percent", "proportional_graph", "table", "unit_rate"],
  expression: ["binomial", "combine_like", "complete_square", "difference_squares", "distribute", "evaluate", "exponent", "exponent_rules", "factor", "order_ops", "polynomial_multiply", "rational_divide", "rational_exponent", "remainder", "structure", "write"],
  function_family: ["asymptote", "combine", "compare", "complex_roots", "focus_directrix", "growth", "inequality_region", "intersection", "inverse", "key_features", "linear_vs_nonlinear", "perpendicular", "shift", "stretch", "system", "table", "zeros"],
  probability: ["counting", "expected_value", "sample_space", "scale", "simulation", "spinner", "tree", "two_way", "venn"],
  transformation: ["congruence", "dilate", "reflect", "rotate"],
  solid_figure: ["cross_section", "net", "rotation", "surface", "volume"],
  circle_measure: ["area", "circumference", "equation", "inscribed", "sector", "similar", "tangent"],
  right_triangle: ["area_sine", "cofunction", "distance", "law_of_cosines", "pythagorean", "similar", "trig_ratio"],
  proof_steps: ["triangle_sum", "pythagorean_area", "polynomial_identity", "linear_equation_steps", "isosceles_base", "parallelogram_diagonals", "vertical_angles", "construct_perpendicular_bisector"],
  unit_circle: ["coordinates", "identity", "radian", "sum_angles", "symmetry"],
  vector_plane: ["add", "conjugate", "magnitude", "multiply_i", "scale", "subtract"],
  matrix_grid: ["determinant", "multiply", "scale", "system", "table", "transform"],
  rate_of_change: ["antiderivative", "continuity", "definite", "derivative_rule", "extrema", "limit", "riemann", "secant", "tangent"],
  logic_graph: ["venn_sets", "conditional", "truth_table", "recursion_trace", "shortest_path", "pattern_vs_proof"],
  finance_ledger: ["make_change", "budget", "discount_tax", "simple_interest", "compound_interest", "loan_total", "inflation", "insurance_ev"],
};

function batchTwoStateSchemaFor(kind: string) {
  return batchTwoStateSchema.superRefine((state, ctx) => {
    if (!BATCH_TWO_FOCUSES[kind]?.includes(state.focus)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${kind} focus is not supported` });
    }
    if (kind === "logic_graph" && state.logic?.focus !== state.focus) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "logic graph state must match its focus" });
    }
    if (kind === "finance_ledger" && state.finance?.focus !== state.focus) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "finance ledger state must match its focus" });
    }
  });
}

export type NumberLineState = z.infer<typeof numberLineStateSchema>;
export type AngleState = z.infer<typeof angleStateSchema>;
export type BalanceState = z.infer<typeof balanceStateSchema>;
export type CoordinateState = z.infer<typeof coordinateStateSchema>;
export type LinearFunctionState = z.infer<typeof linearFunctionStateSchema>;
export type CountBondState = z.infer<typeof countBondStateSchema>;
export type ArrayState = z.infer<typeof arrayStateSchema>;
export type CountCompareState = z.infer<typeof countCompareStateSchema>;
export type ShapeAttributesState = z.infer<typeof shapeAttributesStateSchema>;
export type MeasurementState = z.infer<typeof measurementStateSchema>;
export type DataDisplayState = z.infer<typeof dataDisplayStateSchema>;
export type PatternState = z.infer<typeof patternStateSchema>;
export type OpenLineState = z.infer<typeof openLineStateSchema>;
export type PlaceValueState = z.infer<typeof placeValueStateSchema>;
export type TapeDiagramState = z.infer<typeof tapeDiagramStateSchema>;
export type FractionOpsState = z.infer<typeof fractionOpsStateSchema>;
export type AreaModelState = z.infer<typeof areaModelStateSchema>;

export function numberLineLanding(s: NumberLineState): number {
  return s.start + s.hops * (s.end - s.start) / s.partitions;
}

export function numberLineLabel(s: NumberLineState): string {
  if (s.start === 0 && s.end === 1) return `${s.hops}/${s.partitions}`;
  return numberLineLanding(s).toFixed(4).replace(/\.?0+$/, "");
}

export function angleKind(deg: number): "acute" | "right" | "obtuse" | "straight" | "reflex" {
  if (deg === 90) return "right";
  if (deg < 90) return "acute";
  if (deg === 180) return "straight";
  return deg < 180 ? "obtuse" : "reflex";
}

export function angleCombinedMeasure(s: AngleState): number {
  return s.degrees + (s.otherDegrees ?? 0);
}

export function balanceX(s: BalanceState): number {
  return (s.rightUnits - s.leftUnits) / s.xCount;
}

export function balanceTilt(s: BalanceState): -1 | 0 | 1 {
  const left = s.xCount * balanceX(s) + s.leftUnits - s.removedLeft;
  const right = s.rightUnits - s.removedRight;
  return left === right ? 0 : left < right ? -1 : 1;
}

export function lineSlope(s: LinearFunctionState): number {
  return (s.points[1][1] - s.points[0][1]) / (s.points[1][0] - s.points[0][0]);
}

export function slopeLabel(s: LinearFunctionState): string {
  let rise = s.points[1][1] - s.points[0][1];
  let run = s.points[1][0] - s.points[0][0];
  const negative = rise * run < 0;
  rise = Math.abs(rise);
  run = Math.abs(run);
  let a = rise;
  let b = run;
  while (b) [a, b] = [b, a % b];
  const divisor = a || 1;
  const numerator = rise / divisor;
  const denominator = run / divisor;
  return `${negative ? "−" : ""}${numerator}${denominator === 1 ? "" : `/${denominator}`}`;
}

export function lineIntercept(s: LinearFunctionState): number {
  return s.points[0][1] - lineSlope(s) * s.points[0][0];
}

export function lineEquationLabel(s: LinearFunctionState): string {
  const m = slopeLabel(s);
  const b = lineIntercept(s);
  return `y = ${formatMathTextExpression([{ coefficient: m, variable: "x" }, { coefficient: formatCoefficientTerm(b) }])}`;
}

export function bondLabel(s: CountBondState): string | null {
  return s.left + s.right === s.total ? `${s.left} + ${s.right} = ${s.total}` : null;
}

export function arrayLabel(s: ArrayState): string | null {
  return s.filledRows === s.rows ? `${s.rows} × ${s.columns} = ${s.rows * s.columns}` : null;
}

export function arrayAnswer(s: ArrayState): number {
  if (s.focus === "divide") return s.columns;
  if (s.focus === "divide_remainder") return s.columns;
  if (s.focus === "gcf") {
    let a = s.target ?? s.rows * s.columns;
    let b = s.other ?? s.rows + s.columns;
    while (b) [a, b] = [b, a % b];
    return a;
  }
  if (s.focus === "factors") return s.rows * s.columns;
  return s.rows * s.columns;
}

export function countCompareCount(s: CountCompareState, side: "left" | "right"): number {
  return side === "left" ? s.leftCount : s.rightCount;
}

export function countComparePairs(s: CountCompareState): number {
  return Math.min(s.leftCount, s.rightCount);
}

export function countCompareLeftover(s: CountCompareState): number {
  return Math.abs(s.leftCount - s.rightCount);
}

export function countCompareClaimHolds(s: CountCompareState): boolean {
  if (s.claim === "spread-more") return s.leftCount > s.rightCount;
  if (s.claim === "touch-twice") return s.leftCount + 1 === s.leftCount;
  return false;
}

export function shapeFacts(shape: ShapeAttributesState["shape"]) {
  const facts = {
    triangle: { sides: 3, vertices: 3, solid: false, rectangle: false, parallelPairs: 0, rightAngles: 0, symmetryAxes: 1 },
    square: { sides: 4, vertices: 4, solid: false, rectangle: true, parallelPairs: 2, rightAngles: 4, symmetryAxes: 4 },
    rectangle: { sides: 4, vertices: 4, solid: false, rectangle: true, parallelPairs: 2, rightAngles: 4, symmetryAxes: 2 },
    rhombus: { sides: 4, vertices: 4, solid: false, rectangle: false, parallelPairs: 2, rightAngles: 0, symmetryAxes: 2 },
    trapezoid: { sides: 4, vertices: 4, solid: false, rectangle: false, parallelPairs: 1, rightAngles: 0, symmetryAxes: 1 },
    pentagon: { sides: 5, vertices: 5, solid: false, rectangle: false, parallelPairs: 0, rightAngles: 0, symmetryAxes: 5 },
    hexagon: { sides: 6, vertices: 6, solid: false, rectangle: false, parallelPairs: 3, rightAngles: 0, symmetryAxes: 6 },
    circle: { sides: 0, vertices: 0, solid: false, rectangle: false, parallelPairs: 0, rightAngles: 0, symmetryAxes: 0 },
    cube: { sides: 12, vertices: 8, solid: true, rectangle: false, parallelPairs: 3, rightAngles: 8, symmetryAxes: 9 },
  } as const;
  return facts[shape];
}

export function shapeClaimHolds(s: ShapeAttributesState): boolean {
  if (s.claim === "rotated-triangle") return s.shape !== "triangle";
  if (s.claim === "unequal-shares") return !!s.shareWeights && s.shareWeights.every((weight) => weight === s.shareWeights![0]);
  if (s.claim === "square-not-rectangle") return !(s.shape === "square" && shapeFacts(s.shape).rectangle);
  if (s.claim === "triangle-inequality") {
    if (s.sideLengths?.length !== 3) return false;
    const [a, b, c] = s.sideLengths;
    return a! + b! > c! && a! + c! > b! && b! + c! > a!;
  }
  return false;
}

export function measurementValue(s: MeasurementState): number {
  if (s.tool === "ruler") return s.value - (s.start ?? 0);
  if (s.tool === "coins") return (s.coins ?? []).reduce((sum, coin) => sum + coin.denomination * coin.count, 0);
  return s.value;
}

export function clockHands(minutes: number): { hourDegrees: number; minuteDegrees: number } {
  const withinDay = ((minutes % 720) + 720) % 720;
  return { hourDegrees: (withinDay / 60) * 30, minuteDegrees: (withinDay % 60) * 6 };
}

export function measurementClaimHolds(s: MeasurementState): boolean {
  if (s.claim === "ruler-endmark") return measurementValue(s) === s.value;
  if (s.claim === "ignore-hour") return clockHands(s.value).hourDegrees === 0;
  if (s.claim === "coin-count") {
    const value = (s.coins ?? []).reduce((sum, coin) => sum + coin.denomination * coin.count, 0);
    const otherValue = (s.otherCoins ?? []).reduce((sum, coin) => sum + coin.denomination * coin.count, 0);
    const count = (s.coins ?? []).reduce((sum, coin) => sum + coin.count, 0);
    const otherCount = (s.otherCoins ?? []).reduce((sum, coin) => sum + coin.count, 0);
    return count > otherCount && value > otherValue;
  }
  if (s.claim === "unaligned-lengths") return s.other === undefined || s.value === s.other;
  return false;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

export function dataDisplayStats(s: DataDisplayState) {
  const sorted = [...s.values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const lower = sorted.length % 2 ? sorted.slice(0, middle) : sorted.slice(0, middle);
  const upper = sorted.length % 2 ? sorted.slice(middle + 1) : sorted.slice(middle);
  const points = s.view === "scatter"
    ? Array.from({ length: s.values.length / 2 }, (_, i) => [s.values[i * 2]!, s.values[i * 2 + 1]!] as const)
    : [];
  const xMean = points.length ? points.reduce((sum, p) => sum + p[0], 0) / points.length : 0;
  const yMean = points.length ? points.reduce((sum, p) => sum + p[1], 0) / points.length : 0;
  const denominator = points.reduce((sum, p) => sum + (p[0] - xMean) ** 2, 0);
  const slope = denominator === 0 ? 0 : points.reduce((sum, p) => sum + (p[0] - xMean) * (p[1] - yMean), 0) / denominator;
  const scale = s.scale ?? 1;
  return {
    count: s.values.length,
    mean: s.values.reduce((sum, value) => sum + value, 0) / s.values.length,
    median: median(s.values),
    q1: lower.length ? median(lower) : sorted[0]!,
    q3: upper.length ? median(upper) : sorted[sorted.length - 1]!,
    iqr: (upper.length ? median(upper) : sorted[sorted.length - 1]!) - (lower.length ? median(lower) : sorted[0]!),
    range: sorted[sorted.length - 1]! - sorted[0]!,
    bins: sorted.reduce<Record<string, number>>((result, value) => {
      const bin = Math.floor(value / 5) * 5;
      result[String(bin)] = (result[String(bin)] ?? 0) + 1;
      return result;
    }, {}),
    leastSquaresSlope: slope,
    pictureValue: s.values.reduce((sum, value) => sum + value, 0) * scale,
  };
}

export function dataDisplayClaimHolds(s: DataDisplayState): boolean {
  if (s.claim === "mean-middle") {
    const unsortedMiddle = s.values[Math.floor(s.values.length / 2)]!;
    return dataDisplayStats(s).mean === unsortedMiddle;
  }
  if (s.claim === "picture-scale") {
    const stats = dataDisplayStats(s);
    return stats.pictureValue === s.values.reduce((sum, value) => sum + value, 0);
  }
  if (s.claim === "correlation-causation") return false;
  if (s.claim === "range-count") return dataDisplayStats(s).range === s.values.length;
  return false;
}

export function dataDisplayAnswer(s: DataDisplayState): number {
  const stats = dataDisplayStats(s);
  if (s.view === "picture" && (s.scale ?? 1) > 1) return stats.pictureValue;
  if (s.view === "normal") return s.values[0] ?? 0;
  if (s.focus === "sort") return Math.min(...s.values);
  if (s.focus === "read") return s.values.reduce((sum, value) => sum + value, 0) * (s.scale ?? 1);
  if (s.focus === "compare") {
    const left = s.other?.length ? stats.median : (s.values[0] ?? 0);
    const right = s.other?.length ? median(s.other) : (s.values[1] ?? s.values[0] ?? 0);
    return Math.max(left, right);
  }
  if (s.focus === "spread") return stats.range;
  if (s.focus === "fraction_difference") return Math.max(...s.values) - Math.min(...s.values);
  if (s.focus === "variability") return stats.iqr;
  if (s.focus === "fit" && s.view === "scatter") return stats.leastSquaresSlope;
  if (s.focus === "center") return stats.median;
  if (s.focus === "shape") return Math.max(...Object.values(stats.bins));
  if (s.focus === "random_sample" || s.focus === "inference") return stats.mean;
  if (s.focus === "study_design") return stats.count;
  return stats.mean;
}

export function patternTerms(s: PatternState, count = 6): (string | number)[] {
  if (s.view === "compose" && s.f && s.g && s.x !== undefined) {
    const apply = (rule: "add" | "multiply", by: number, value: number) => rule === "add" ? value + by : value * by;
    const inner = apply(s.g.rule, s.g.by, s.x);
    return [s.x, inner, apply(s.f.rule, s.f.by, inner), ...Array.from({ length: Math.max(0, count - 3) }, () => apply(s.f!.rule, s.f!.by, inner))];
  }
  const core = s.core;
  if (s.view === "repeat" && core?.length) return Array.from({ length: count }, (_, i) => core[i % core.length]!);
  if (s.rule === "multiply") return Array.from({ length: count }, (_, i) => s.start * s.step ** i);
  if (s.view === "odd_even") return Array.from({ length: count }, (_, i) => s.start + s.step * i);
  return Array.from({ length: count }, (_, i) => s.start + s.step * i);
}

export function patternClaimHolds(s: PatternState): boolean {
  if (s.claim === "function-order" && s.f && s.g && s.x !== undefined) {
    const apply = (rule: "add" | "multiply", by: number, value: number) => rule === "add" ? value + by : value * by;
    return apply(s.f.rule, s.f.by, apply(s.g.rule, s.g.by, s.x)) === apply(s.g.rule, s.g.by, apply(s.f.rule, s.f.by, s.x));
  }
  const terms = patternTerms(s, 3);
  if (s.claim === "first-only") return s.view === "repeat" && terms[1] === terms[0];
  if (s.claim === "add-for-multiply") return s.rule !== "multiply" || s.start + s.step === s.start * s.step;
  if (s.claim === "looks-even") return typeof terms[1] === "number" && terms[1]! % 2 === 0;
  return false;
}

export function openLineLanding(s: Pick<OpenLineState, "start" | "step" | "jumps">): number {
  const precision = Math.max(0, String(s.step).split(".")[1]?.length ?? 0);
  return Number((s.start + s.jumps.reduce((sum, jump) => sum + jump, 0)).toFixed(precision));
}

export function openLineRound(value: number, roundTo: number): number {
  const precision = Math.max(0, String(roundTo).split(".")[1]?.length ?? 0);
  return Number((Math.floor(value / roundTo + 0.5) * roundTo).toFixed(precision));
}

export function openLineClaimHolds(s: OpenLineState): boolean {
  if (s.claim === "midpoint-down") return s.roundTo !== undefined && openLineRound(s.start, s.roundTo) === Math.floor(s.start / s.roundTo) * s.roundTo;
  if (s.claim === "negative-order") return s.other !== undefined && s.start > s.other;
  if (s.claim === "open-includes") return !!s.ray?.closed;
  if (s.claim === "absolute-negative") return Math.abs(s.start) === s.start;
  return false;
}

export function placeValueNumber(places: PlaceValueState["places"]): number {
  const value = places.reduce((sum, place) => sum + place.count * 10 ** place.power, 0);
  return Number(value.toFixed(3));
}

export function placeValueScientificNotation(s: Pick<PlaceValueState, "places">): string {
  const value = placeValueNumber(s.places);
  if (value === 0) return "0 × 10^0";
  const exponent = Math.floor(Math.log10(Math.abs(value)));
  const coefficient = Number((value / 10 ** exponent).toPrecision(3));
  return `${coefficient} × 10^${exponent}`;
}

export function placeValueRepeatingDecimal(s: Pick<PlaceValueState, "places" | "otherPlaces">): string {
  const numerator = Math.trunc(placeValueNumber(s.places));
  const denominator = Math.trunc(placeValueNumber(s.otherPlaces ?? []));
  if (denominator <= 0) throw new RangeError("A repeating decimal needs a positive denominator");
  const sign = numerator < 0 ? "−" : "";
  const absoluteNumerator = Math.abs(numerator);
  const whole = Math.floor(absoluteNumerator / denominator);
  let remainder = absoluteNumerator % denominator;
  if (remainder === 0) return `${sign}${whole}`;
  const seen = new Map<number, number>();
  let expansion = "";
  while (remainder !== 0 && !seen.has(remainder) && expansion.length < 18) {
    seen.set(remainder, expansion.length);
    remainder *= 10;
    expansion += String(Math.floor(remainder / denominator));
    remainder %= denominator;
  }
  if (remainder === 0) return `${sign}${whole}.${expansion}`;
  const repeatStart = seen.get(remainder) ?? 0;
  return `${sign}${whole}.${expansion.slice(0, repeatStart)}(${expansion.slice(repeatStart)})`;
}

export function placeValueClaimHolds(s: PlaceValueState): boolean {
  const value = placeValueNumber(s.places);
  const other = s.otherPlaces ? placeValueNumber(s.otherPlaces) : 0;
  if (s.claim === "decimal-place") return value > other;
  if (s.claim === "sci-notation") return placeValueScientificNotation(s) === s.claimAnswer;
  if (s.claim === "repeating-decimal") return placeValueRepeatingDecimal(s) === s.claimAnswer;
  if (s.claim === "operation-answer") {
    const result = s.focus === "compare" || s.focus === "decimal_compare" ? Math.max(value, other)
      : s.focus === "ten_more" ? value + 10
        : s.focus === "add_regroup" || s.focus === "decimal_add" ? value + other
          : s.focus === "subtract_regroup" ? value - other
            : s.focus === "multiply_tens" || s.focus === "power_shift" ? value * other
              : s.focus === "ten_times" ? value * 10
                : value;
    return Number(result.toFixed(3)) === Number(s.claimAnswer);
  }
  if (s.claim === "subtract-digits") {
    const left = new Map(s.places.map((place) => [place.power, place.count]));
    const right = new Map((s.otherPlaces ?? []).map((place) => [place.power, place.count]));
    const digitwise = [...new Set([...left.keys(), ...right.keys()])].reduce((sum, power) => sum + Math.abs((left.get(power) ?? 0) - (right.get(power) ?? 0)) * 10 ** power, 0);
    return Number(digitwise.toFixed(3)) === Number((value - other).toFixed(3));
  }
  if (s.claim === "add-digits") return value === s.places.reduce((sum, place) => sum + place.count, 0);
  return false;
}

export function tapeDiagramResult(s: TapeDiagramState): number {
  if (s.focus === "equal_groups" || s.focus === "multiplicative_compare") return s.a * s.b;
  if (s.focus === "compare") return Math.abs(s.a - s.b);
  return s.a + s.b;
}

export function tapeDiagramClaimHolds(s: TapeDiagramState): boolean {
  return s.claim === "times-means-add" && tapeDiagramResult(s) === s.a + s.b;
}

function reduceFraction(numerator: number, denominator: number): { numerator: number; denominator: number } {
  let a = Math.abs(numerator);
  let b = Math.abs(denominator);
  while (b) [a, b] = [b, a % b];
  const divisor = a || 1;
  const sign = denominator < 0 ? -1 : 1;
  return { numerator: sign * numerator / divisor, denominator: Math.abs(denominator) / divisor };
}

export function fractionOperationResult(s: FractionOpsState): { numerator: number; denominator: number } {
  const a = s.a;
  const b = s.b ?? { numerator: 0, denominator: 1 };
  const whole = s.whole ?? 1;
  let numerator = a.numerator;
  let denominator = a.denominator;
  if (["add", "mixed", "tenths_hundredths"].includes(s.op)) {
    numerator = a.numerator * b.denominator + b.numerator * a.denominator;
    denominator = a.denominator * b.denominator;
  } else if (s.op === "multiply" || s.op === "multiply_whole" || s.op === "scaling" || s.op === "unit_by_whole") {
    numerator = a.numerator * (s.op === "multiply" ? b.numerator : whole);
    denominator = a.denominator * (s.op === "multiply" ? b.denominator : 1);
  } else if (s.op === "divide" || s.op === "divide_whole" || s.op === "whole_by_unit") {
    numerator = (s.op === "divide" ? a.numerator * b.denominator : whole * a.denominator);
    denominator = (s.op === "divide" ? a.denominator * b.numerator : a.numerator);
  }
  return reduceFraction(numerator, denominator);
}

export function fractionOpsClaimHolds(s: FractionOpsState): boolean {
  const result = fractionOperationResult(s);
  if (s.claim === "add-denominators" && s.b) {
    return result.numerator / result.denominator === (s.a.numerator + s.b.numerator) / (s.a.denominator + s.b.denominator);
  }
  const a = s.a.numerator / s.a.denominator;
  const value = result.numerator / result.denominator;
  if (s.claim === "multiply-bigger") return value > a;
  if (s.claim === "divide-unit-shrinks") return value < a;
  return false;
}

export function areaModelResult(s: AreaModelState): number {
  if (s.view === "perimeter") return 2 * (s.rows + s.columns);
  if (s.view === "square_root") return Math.sqrt(s.area ?? s.rows * s.columns);
  if (s.view === "triangle") return s.rows * s.columns / 2;
  if (s.view === "volume" || s.view === "volume_composite") return s.rows * s.columns * (s.depth ?? 1);
  if (s.view === "fraction_sides") return s.rows * s.columns * (s.unitNumerator ?? 1) / (s.unitDenominator ?? 1);
  return s.rows * s.columns;
}

export function areaModelClaimHolds(s: AreaModelState): boolean {
  const result = areaModelResult(s);
  if (s.claim === "perimeter-area") return result === s.rows * s.columns;
  if (s.claim === "visible-cubes") return result === s.rows * s.columns;
  if (s.claim === "triangle-base-height") return result === s.rows * s.columns;
  return false;
}

export type BatchTwoState = z.infer<typeof batchTwoStateSchema>;
type SpecialDetail = z.infer<typeof specialDetailSchema>;

function roundedRatio(numerator: bigint, denominator: bigint): number {
  return Number((numerator * 2n + denominator) / (denominator * 2n));
}

function moneyLabel(cents: number): string {
  const amount = Math.abs(Math.trunc(cents));
  return `${cents < 0 ? "−" : ""}$${Math.floor(amount / 100).toLocaleString("en-US")}.${String(amount % 100).padStart(2, "0")}`;
}

export function logicGraphResult(s: SpecialDetail): string {
  const [first = 0, second = 0, third = 0] = s.values;
  if (s.focus === "venn_sets") {
    const common = Array.from({ length: first }, (_, i) => i + 1).filter((n) => n % 2 === 0 && n % 3 === 0);
    return `{${common.join(", ")}}`;
  }
  if (s.focus === "conditional") return `No; ${first} is even but not a multiple of 4.`;
  if (s.focus === "truth_table") return String(first === 0 || second === 1);
  if (s.focus === "recursion_trace") return String(first + (third - 1) * second);
  if (s.focus === "shortest_path") {
    const distance = new Map<string, number>([[s.nodes[0] ?? "A", 0]]);
    const previous = new Map<string, string>();
    const remaining = new Set(s.nodes);
    while (remaining.size) {
      const node = [...remaining].sort((a, b) => (distance.get(a) ?? Infinity) - (distance.get(b) ?? Infinity))[0]!;
      remaining.delete(node);
      for (const [from, to, weight] of s.edges) {
        const next = from === node ? to : to === node ? from : null;
        if (next && remaining.has(next) && (distance.get(next) ?? Infinity) > (distance.get(node) ?? Infinity) + weight) {
          distance.set(next, (distance.get(node) ?? 0) + weight);
          previous.set(next, node);
        }
      }
    }
    const goal = s.nodes.at(-1) ?? "E";
    const path = [goal];
    while (previous.has(path[0]!)) path.unshift(previous.get(path[0]!)!);
    return `${path.join(" → ")} (${distance.get(goal) ?? 0})`;
  }
  const counterexample = third;
  const value = counterexample * counterexample + counterexample + 41;
  return `No; n = ${counterexample} gives ${value} = 41².`;
}

export function financeLedgerResult(s: SpecialDetail): number {
  const [a = 0, b = 0, c = 0, d = 0, e = 0] = s.values;
  if (s.focus === "make_change") return b - a;
  if (s.focus === "budget") return a - s.values.slice(2).reduce((sum, n) => sum + n, 0) - b;
  if (s.focus === "discount_tax") {
    const discounted = a - roundedRatio(BigInt(a) * BigInt(b), 10000n);
    return discounted + roundedRatio(BigInt(discounted) * BigInt(c), 10000n);
  }
  if (s.focus === "simple_interest") return roundedRatio(BigInt(a) * BigInt(b) * BigInt(c), 10000n);
  if (s.focus === "loan_total") return financeLedgerPaymentCents(a, b, c) * c;
  if (s.focus === "insurance_ev") return roundedRatio(BigInt(a) * BigInt(b), 10000n);
  const factor = BigInt(10000 + b) ** BigInt(c);
  const denominator = 10000n ** BigInt(c);
  const total = roundedRatio(BigInt(a) * factor, denominator);
  if (s.focus === "compound_interest" || s.focus === "inflation") return total;
  return total - a;
}

export function financeLedgerPaymentCents(principalCents: number, monthlyRateBasisPoints: number, payments: number): number {
  if (payments <= 0) return 0;
  if (monthlyRateBasisPoints <= 0) return roundedRatio(BigInt(principalCents), BigInt(payments));
  const rate = BigInt(monthlyRateBasisPoints);
  const count = BigInt(payments);
  const factor = (10000n + rate) ** count;
  return roundedRatio(BigInt(principalCents) * rate * factor, 10000n * (factor - 10000n ** count));
}

export function financeLedgerTimeline(s: SpecialDetail): { period: number; balanceCents: number }[] {
  const [principal = 0, rate = 0, count = 0] = s.values;
  if (s.focus === "loan_total") {
    const payment = financeLedgerPaymentCents(principal, rate, count);
    let balance = principal;
    const timeline = [{ period: 0, balanceCents: balance }];
    for (let period = 1; period <= count; period++) {
      const accrued = roundedRatio(BigInt(balance) * BigInt(10000 + rate), 10000n);
      balance = period === count ? 0 : Math.max(0, accrued - payment);
      timeline.push({ period, balanceCents: balance });
    }
    return timeline;
  }
  if (!["simple_interest", "compound_interest", "inflation"].includes(s.focus)) return [];
  return Array.from({ length: count + 1 }, (_, period) => {
    const balance = financeLedgerResult({ ...s, values: [principal, rate, period] });
    return { period, balanceCents: s.focus === "simple_interest" ? principal + balance : balance };
  });
}

export function financeLedgerAnswer(s: SpecialDetail): string {
  const answer = financeLedgerResult(s);
  const label = s.focus === "make_change" ? "Change" : s.focus === "budget" ? "Left after the savings goal"
    : s.focus === "discount_tax" ? "Total after tax" : s.focus === "simple_interest" ? "Simple interest"
      : s.focus === "compound_interest" ? "Compound balance" : s.focus === "loan_total" ? "Total paid"
        : s.focus === "inflation" ? "Future cost" : "Expected loss";
  return `${label}: ${moneyLabel(answer)}.`;
}

function specialClaimHolds(kind: string, s: SpecialDetail): boolean {
  const [a = 0, b = 0, c = 0] = s.values;
  if (kind === "logic_graph") {
    if (s.focus === "venn_sets") {
      const left = Array.from({ length: a }, (_, i) => i + 1).filter((n) => n % 2 === 0);
      const right = Array.from({ length: a }, (_, i) => i + 1).filter((n) => n % 3 === 0);
      return new Set([...left, ...right]).size === left.length + right.length;
    }
    if (s.focus === "conditional") return !(a % 2 === 0 && a % 4 !== 0);
    if (s.focus === "truth_table") return a === 0 && b === 0 && logicGraphResult(s) === "false";
    if (s.focus === "recursion_trace") return a + c * b === Number(logicGraphResult(s));
    if (s.focus === "shortest_path") {
      const firstRoute = (node: string, goal: string, seen: Set<string>): { path: string[]; weight: number } | null => {
        if (node === goal) return { path: [goal], weight: 0 };
        for (const [from, to, weight] of s.edges) {
          const next = from === node ? to : to === node ? from : "";
          if (!next || seen.has(next)) continue;
          const rest = firstRoute(next, goal, new Set([...seen, next]));
          if (rest) return { path: [node, ...rest.path], weight: weight + rest.weight };
        }
        return null;
      };
      const start = s.nodes[0] ?? "A";
      const first = firstRoute(start, s.nodes.at(-1) ?? "E", new Set([start]));
      const shortest = Number(logicGraphResult(s).match(/\((\d+)\)$/)?.[1]);
      return first !== null && first.weight === shortest;
    }
    const value = c * c + c + 41;
    for (let divisor = 2; divisor * divisor <= value; divisor++) {
      if (value % divisor === 0) return false;
    }
    return true;
  }
  if (s.focus === "make_change") return b - a === 240;
  if (s.focus === "budget") return financeLedgerResult(s) === a - s.values.slice(2).reduce((sum, n) => sum + n, 0);
  if (s.focus === "discount_tax") return financeLedgerResult(s) === roundedRatio(BigInt(a) * BigInt(10000 - b + c), 10000n);
  if (s.focus === "simple_interest") return financeLedgerResult(s) === roundedRatio(BigInt(a) * BigInt(b), 10000n);
  if (s.focus === "compound_interest") return financeLedgerResult(s) === a + roundedRatio(BigInt(a) * BigInt(b) * BigInt(c), 10000n);
  if (s.focus === "loan_total") return financeLedgerResult(s) === a;
  if (s.focus === "inflation") return financeLedgerResult(s) === a + roundedRatio(BigInt(a) * BigInt(b) * BigInt(c), 10000n);
  return s.text[0] === "risk_neutral" && financeLedgerResult(s) >= (s.values[2] ?? 0);
}

function vector(value: BatchTwoState["a"]): number[] {
  return Array.isArray(value) && typeof value[0] === "number" ? value as number[] : [];
}

function matrix(value: BatchTwoState["a"]): number[][] {
  return Array.isArray(value) && Array.isArray(value[0]) ? value as number[][] : [];
}

export function batchTwoResult(kind: string, s: BatchTwoState): string {
  const a = typeof s.a === "number" ? s.a : 0;
  const b = typeof s.b === "number" ? s.b : 0;
  const c = s.c ?? 0;
  const values = s.values ?? [];
  const av = vector(s.a);
  const bv = vector(s.b);
  const am = matrix(s.a);
  const bm = matrix(s.b);
  const fmt = (n: number) => Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
  const gcd = (x: number, y: number): number => y ? gcd(y, x % y) : Math.abs(x);
  const sqrtLabel = (n: number) => {
    if (n < 0) return `${fmt(Math.sqrt(-n))}i`;
    let outside = 1;
    let inside = n;
    for (let factor = 2; factor * factor <= inside; factor++) {
      while (inside % (factor * factor) === 0) {
        inside /= factor * factor;
        outside *= factor;
      }
    }
    if (inside === 1) return fmt(outside);
    return `${outside === 1 ? "" : fmt(outside)}√${fmt(inside)}`;
  };
  const inverseInput = (value: number) => value < 0 ? `x + ${fmt(-value)}` : `x − ${fmt(value)}`;
  switch (kind) {
    case "ratio_table":
      if (s.focus === "percent") return `${fmt(a * b / 100)} ${s.unit ?? ""}`.trim();
      if (s.focus === "convert") return `${fmt(a * b)} ${s.unit?.split("→")[1] ?? ""}`.trim();
      // A slope stays a reduced fraction (2/5x, never 0.4x): the rule is read
      // off two points on the line, so the ratio is what the learner sees.
      if (s.focus === "proportional_graph") {
        const slope = fraction(b < 0 ? -a : a, Math.abs(b || 1));
        return `y = ${formatMathTextExpression([{ coefficient: slope, variable: "x" }])}`;
      }
      if (s.focus === "density" || s.focus === "unit_rate") return formatExactRatio(a, b || 1);
      if (s.focus === "table") {
        const factor = s.second ?? 2;
        return `${fmt(a * factor)}:${fmt(b * factor)}`;
      }
      return fmt(a === 0 ? 0 : b / a);
    case "expression": {
      if (s.focus === "exponent_rules") return `x^${fmt(b + c)}`;
      if (s.focus === "rational_exponent") return fmt(a ** (b / (c || 1)));
      if (s.focus === "difference_squares") return `(x − ${fmt(b)}) (x + ${fmt(b)})`;
      if (s.focus === "factor") {
        const first = Math.round((b - Math.sqrt(Math.max(0, b * b - 4 * c))) / 2);
        const second = Math.round((b + Math.sqrt(Math.max(0, b * b - 4 * c))) / 2);
        return `(x + ${fmt(first)}) (x + ${fmt(second)})`;
      }
      if (s.focus === "complete_square") return `(x + ${fmt(b / 2)})² − ${fmt(b * b / 4 - c)}`;
      if (s.focus === "polynomial_multiply") return formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: a + b, variable: "x" }, { coefficient: a * b }]);
      if (s.focus === "binomial") return formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: a + c, variable: "x" }, { coefficient: a * c }]);
      if (s.focus === "rational_divide") return fraction(a, b * (c || 1) || 1);
      if (s.focus === "remainder") return `remainder ${fmt(a * a + b * a + c)}`;
      if (s.focus === "combine_like") return formatMathExpression([{ coefficient: a + b, variable: "x" }, { coefficient: c }]);
      if (s.focus === "structure") return formatMathExpression([{ coefficient: a, variable: "x" }, { coefficient: b + c }]);
      if (s.focus === "write") return formatMathExpression([{ coefficient: a, variable: "x" }, { coefficient: b }]);
      const value = s.focus === "order_ops" ? a + b * c
        : s.focus === "distribute" && s.variable ? `${fmt(a)}${s.variable} + ${fmt(a * b)}`
          : s.focus === "distribute" ? a * (b + c)
          : s.focus === "exponent" || s.focus === "exponent_rules" ? a ** b
            : s.focus === "evaluate" ? a * c + b
              : s.focus === "factor" ? `${fmt(a)}(x + ${fmt(b)})`
                : a + b + c;
      return typeof value === "number" ? fmt(value) : value;
    }
    case "function_family": {
      if (s.focus === "combine") return fmt(a * ((s.degree ?? 1) + c) + b);
      if (s.focus === "inequality_region") return (s.second ?? 0) >= a * (s.degree ?? 0) + c ? "yes" : "no";
      if (s.focus === "key_features" && s.family === "piecewise") {
        const directions = (s.pieces ?? []).map(([x1, y1, x2, y2]) => {
          const direction = y2 > y1 ? "up" : y2 < y1 ? "down" : "flat";
          return `${direction} ${fmt(x1)}–${fmt(x2)}`;
        });
        return directions.join("; ");
      }
      if (s.focus === "compare") {
        const x = s.degree ?? 2;
        const first = s.family === "quadratic" ? a * (x - b) ** 2 + c : a * x + b;
        const second = s.family === "quadratic" ? (s.second ?? 0) * x : c * x + (s.second ?? 0);
        return fmt(Math.max(first, second));
      }
      if (s.focus === "linear_vs_nonlinear") return s.family === "linear" ? "linear" : "nonlinear";
      if (s.focus === "shift") return `(${fmt(b)}, ${fmt(c)})`;
      if (s.focus === "stretch") return `amplitude ${fmt(Math.abs(a))}; period ${fmt(360 / Math.abs(s.second ?? 1))}°`;
      if (s.focus === "perpendicular") return a ? fraction(-1, a) : "vertical line";
      if (s.focus === "focus_directrix") {
        const p = 1 / (4 * (a || 1));
        return `focus (${fmt(b)}, ${fmt(c + p)}); directrix y = ${fmt(c - p)}`;
      }
      if (s.focus === "complex_roots") {
        const squaredValue = ((s.target ?? 0) - c) / (a || 1);
        const root = Math.sqrt(Math.abs(squaredValue));
        return squaredValue < 0
          ? `x = ${fmt(b)} + ${fmt(root)}i or x = ${fmt(b)} − ${fmt(root)}i`
          : `x = ${fmt(b - root)} or x = ${fmt(b + root)}`;
      }
      if (s.focus === "key_features") {
        if (s.family === "quadratic" || s.family === "absolute") return `vertex (${fmt(b)}, ${fmt(c)})`;
        if (s.family === "exponential" || s.family === "logarithmic") return `horizontal asymptote y = ${fmt(c)}`;
        if (s.family === "linear") return `slope ${fmt(a)}; y-intercept ${fmt(c)}`;
      }
      if (s.focus === "inverse") return s.family === "logarithmic"
        ? `y = ${fmt(s.second ?? 2)}^((${inverseInput(c)})/${fmt(a || 1)})`
        : `y = (${inverseInput(c)})/${fmt(a || 1)}`;
      if (s.focus === "growth") return fmt(a * (s.second ?? 2) ** (s.degree ?? 1));
      if (s.focus === "zeros") {
        if (s.family === "quadratic") {
          if (c / (a || 1) > 0) return "no real zeros";
          const root = Math.sqrt(-c / (a || 1));
          return root === 0 ? `x = ${fmt(b)}` : `x = ${fmt(b - root)} or ${fmt(b + root)}`;
        }
        if (s.family === "cubic") return `x = ${fmt(b + Math.cbrt(-c / (a || 1)))}`;
        if (s.family === "linear") return `x = ${fmt(b - c / (a || 1))}`;
      }
      if (s.focus === "intersection") {
        if (s.family === "sqrt") return `x = ${fmt((s.second ?? 2) ** 2)}, y = ${fmt(s.second ?? 2)}`;
        if (s.family === "exponential") {
          const base = s.second ?? 2;
          if (base > Math.E) return "x = 1";
          let low = 1 + 1e-8;
          let high = Math.max(2, base);
          const difference = (x: number) => base ** (x - 1) - x;
          while (difference(high) < 0 && high < 64) high *= 2;
          for (let index = 0; index < 64; index += 1) {
            const middle = (low + high) / 2;
            if (difference(middle) < 0) low = middle;
            else high = middle;
          }
          const secondIntersection = (low + high) / 2;
          return Math.abs(secondIntersection - 1) < 1e-6
            ? "x = 1"
            : `x = 1 or ${fmt(secondIntersection)}`;
        }
        if (s.family === "quadratic") {
          const slope = s.second ?? 0;
          const linear = -2 * a * b - slope;
          const constant = a * b * b + c;
          const discriminant = linear * linear - 4 * a * constant;
          if (discriminant < 0) return "no real intersections";
          const root = Math.sqrt(discriminant);
          return root === 0
            ? `x = ${fmt(-linear / (2 * a))}`
            : `x = ${fmt((-linear - root) / (2 * a))} or x = ${fmt((-linear + root) / (2 * a))}`;
        }
      }
      if (s.focus === "system" && s.second !== undefined) {
        const otherSlope = typeof s.b === "number" ? s.b : 0;
        const runDifference = a - otherSlope;
        if (runDifference === 0) return c === s.second ? "the same line" : "no intersection";
        const at = (s.second - c) / runDifference;
        return `x = ${fmt(at)}, y = ${fmt(a * at + c)}`;
      }
      const x = s.degree ?? 1;
      if (s.family === "quadratic") {
        return fmt(a * (x - b) ** 2 + c);
      }
      if (s.family === "exponential") return fmt(a * (s.second ?? 2) ** (x - b) + c);
      if (s.family === "logarithmic") return fmt(a * Math.log(Math.max(1, x - b)) / Math.log(Math.max(2, s.second ?? 2)) + c);
      if (s.family === "linear") return fmt(a * (x - b) + c);
      if (s.family === "sine") return fmt(a * Math.sin((s.second ?? 1) * x * Math.PI / 180) + c);
      if (s.focus === "table") return fmt(a * (x - b) + c);
      if (s.focus === "intersection") return `x = ${fmt(s.second ?? 0)}`;
      if (s.focus === "asymptote") return `x = ${fmt(b)}`;
      if (s.focus === "zeros") return `x = ${fmt(-b)}`;
      return `${s.family ?? "linear"} rule`;
    }
    case "probability":
      if (s.view === "counting") {
        const n = s.n ?? a;
        const r = s.r ?? b;
        let combinations = 1;
        for (let index = 1; index <= r; index += 1) combinations = combinations * (n - r + index) / index;
        return fmt(combinations);
      }
      if (s.view === "expected_value") return fmt(values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : (a + 1) / 2);
      if (s.view === "simulation") {
        const trials = s.values ?? [];
        return fraction(trials.filter((value) => value === 1).length, Math.max(1, trials.length));
      }
      if (s.view === "two_way") return fraction(b, s.second ?? a);
      if (s.view === "venn") return fraction(b + (s.second ?? 0) - (s.c ?? 0), a);
      if (s.view === "sample_space") return fraction(b, a * (s.second ?? 1));
      if (s.view === "tree") return fraction(b, a * (s.second ?? a));
      return fraction(Math.min(a, b), Math.max(1, a));
    case "transformation":
      return (s.imagePoints ?? []).map(([x, y]) => `(${fmt(x)}, ${fmt(y)})`).join("; ");
    case "solid_figure": {
      const [x = a, y = b, z = c] = values;
      if (s.focus === "surface") return s.shape === "cylinder" ? `${fmt(2 * x * (x + y))}π` : fmt(2 * (x * y + x * z + y * z));
      if (s.focus === "net" || s.focus === "cross_section") return fmt(x * y);
      if (s.shape === "cone") return fraction(x * x * y, 3) === "1" ? "π" : `${fraction(x * x * y, 3)}π`;
      if (s.shape === "cylinder") return `${fmt(x * x * y)}π`;
      return fmt(x * y * z);
    }
    case "circle_measure":
      if (s.focus === "tangent") return "90°";
      if (s.focus === "similar") {
        const numerator = s.second ?? b;
        const denominator = a || 1;
        const g = gcd(numerator, denominator) || 1;
        const lengthScale = `${numerator / g}/${denominator / g}`;
        const areaNumerator = numerator * numerator;
        const areaDenominator = denominator * denominator;
        const areaGcd = gcd(areaNumerator, areaDenominator) || 1;
        return `circumference × ${lengthScale}; area × ${areaNumerator / areaGcd}/${areaDenominator / areaGcd}`;
      }
      if (s.focus === "circumference") return `${fmt(2 * a)}π`;
      if (s.focus === "area") return `${fmt(a * a)}π`;
      if (s.focus === "sector") return `${fraction(a * a * b, 360)}π`;
      if (s.focus === "inscribed") return `${fmt(b / 2)}°`;
      if (s.focus === "equation") {
        const coordinate = (variable: string, center: number) => center > 0
          ? `(${variable} − ${fmt(center)})²`
          : center < 0
            ? `(${variable} + ${fmt(-center)})²`
            : `${variable}²`;
        return `${coordinate("x", b)} + ${coordinate("y", c)} = ${fmt(a * a)}`;
      }
      return `${fmt(a)}π`;
    case "right_triangle": {
      if (s.focus === "pythagorean" || s.focus === "distance") return sqrtLabel(a * a + b * b);
      if (s.focus === "area_sine") return fmt(a * b * Math.sin((s.degree ?? 90) * Math.PI / 180) / 2);
      if (s.focus === "trig_ratio") {
        const squaredHypotenuse = a * a + b * b;
        const hypotenuse = Math.sqrt(squaredHypotenuse);
        if (Number.isInteger(hypotenuse)) return fraction(a, hypotenuse);
        let outside = 1;
        let inside = squaredHypotenuse;
        for (let factor = 2; factor * factor <= inside; factor++) {
          while (inside % (factor * factor) === 0) {
            inside /= factor * factor;
            outside *= factor;
          }
        }
        const numerator = a * outside;
        const common = gcd(numerator, squaredHypotenuse) || 1;
        const reducedNumerator = numerator / common;
        const reducedDenominator = squaredHypotenuse / common;
        return `${reducedNumerator === 1 ? "" : fmt(reducedNumerator)}√${fmt(inside)}/${fmt(reducedDenominator)}`;
      }
      if (s.focus === "cofunction") return `${fmt(90 - a)}°`;
      if (s.focus === "law_of_cosines") return sqrtLabel(a * a + b * b - a * b);
      if (s.focus === "similar") return fraction(b, a || 1);
      return fmt(a + b);
    }
    case "proof_steps":
      switch (s.theorem) {
        case "triangle_sum": return "Triangle angle-sum theorem";
        case "pythagorean_area": return "Pythagorean theorem";
        case "polynomial_identity": return "Binomial square identity";
        case "linear_equation_steps": return "Subtraction property of equality";
        case "isosceles_base": return "Isosceles triangle base-angle theorem";
        case "parallelogram_diagonals": return "Diagonals bisect each other";
        case "vertical_angles": return "Vertical angles are congruent";
        case "construct_perpendicular_bisector": return `PB = ${fmt(a)} cm`;
        default: return "A matching reason";
      }
    case "unit_circle": {
      const degree = ((s.degree ?? 0) % 360 + 360) % 360;
      const radians = (angle: number) => {
        const reduced = fraction(Math.round(angle), 180);
        if (reduced === "0") return "0";
        if (reduced === "1") return "π";
        if (reduced.startsWith("1/")) return `π/${reduced.slice(2)}`;
        return reduced.includes("/") ? `${reduced.replace("/", "π/")}` : `${reduced}π`;
      };
      const trigValue = (angle: number, cosine: boolean) => {
        const normalized = ((angle % 360) + 360) % 360;
        const reference = normalized <= 90 ? normalized
          : normalized <= 180 ? 180 - normalized
            : normalized <= 270 ? normalized - 180
              : 360 - normalized;
        const radical = reference === 30 ? (cosine ? "√3/2" : "1/2")
          : reference === 45 ? "√2/2"
            : reference === 60 ? (cosine ? "1/2" : "√3/2")
              : reference === 0 ? (cosine ? "1" : "0")
                : fmt(cosine ? Math.cos(angle * Math.PI / 180) : Math.sin(angle * Math.PI / 180));
        const sign = cosine ? (normalized > 90 && normalized < 270 ? "−" : "")
          : normalized > 180 ? "−" : "";
        return `${sign}${radical}`;
      };
      if (s.focus === "radian") return radians(degree);
      if (s.focus === "coordinates") return `(${trigValue(degree, true)}, ${trigValue(degree, false)})`;
      if (s.focus === "symmetry") return `${fmt(360 - (s.degree ?? 0))}°`;
      if (s.focus === "sum_angles") return `sin ${degree}° = ${trigValue(degree, false)}`;
      if (s.focus === "identity") return "1";
      return "1";
    }
    case "vector_plane": {
      const complex = (real: number, imaginary: number) => {
        const imaginaryText = Math.abs(imaginary) === 1 ? "i" : `${fmt(Math.abs(imaginary))}i`;
        if (real === 0) return imaginary < 0 ? `−${imaginaryText}` : imaginaryText;
        if (imaginary === 0) return fmt(real);
        return `${fmt(real)} ${imaginary < 0 ? "−" : "+"} ${imaginaryText}`;
      };
      if (s.view === "vector") {
        if (s.op === "magnitude") return sqrtLabel(av.reduce((sum, n) => sum + n * n, 0));
        const out = s.op === "subtract" ? av.map((n, i) => n - (bv[i] ?? 0))
          : s.op === "scale" ? av.map((n) => n * (s.scale ?? 1))
            : av.map((n, i) => n + (bv[i] ?? 0));
        return `<${out.map(fmt).join(", ")}>`;
      }
      if (s.op === "conjugate") return complex(av[0] ?? 0, -(av[1] ?? 0));
      if (s.op === "multiply_i") return complex(-(av[1] ?? 0), av[0] ?? 0);
      if (s.op === "multiply") return complex(
        (av[0] ?? 0) * (bv[0] ?? 0) - (av[1] ?? 0) * (bv[1] ?? 0),
        (av[0] ?? 0) * (bv[1] ?? 0) + (av[1] ?? 0) * (bv[0] ?? 0),
      );
      return complex((av[0] ?? 0) + (bv[0] ?? 0), (av[1] ?? 0) + (bv[1] ?? 0));
    }
    case "matrix_grid":
      if (s.op === "table") return `row 1, column 2 = ${fmt(am[0]?.[1] ?? 0)}`;
      if (s.op === "determinant") return fmt((am[0]?.[0] ?? 0) * (am[1]?.[1] ?? 0) - (am[0]?.[1] ?? 0) * (am[1]?.[0] ?? 0));
      if (s.op === "scale") return am.map((row) => `[${row.map((n) => fmt(n * (s.scale ?? 1))).join(", ")}]`).join(" ");
      if (s.op === "multiply") {
        const product = am.map((row) => (bm[0] ?? []).map((_, column) => row.reduce((sum, n, index) => sum + n * (bm[index]?.[column] ?? 0), 0)));
        return product.map((row) => `[${row.map(fmt).join(", ")}]`).join(" ");
      }
      if (s.op === "transform") {
        const vector = bm.map((row) => row[0] ?? 0);
        return `<${am.map((row) => fmt(row.reduce((sum, n, index) => sum + n * (vector[index] ?? 0), 0))).join(", ")}>`;
      }
      if (s.op === "system") {
        const determinant = (am[0]?.[0] ?? 0) * (am[1]?.[1] ?? 0) - (am[0]?.[1] ?? 0) * (am[1]?.[0] ?? 0);
        if (!determinant) return "no unique solution";
        const rhs = bm.map((row) => row[0] ?? 0);
        const x = (rhs[0] * (am[1]?.[1] ?? 0) - (am[0]?.[1] ?? 0) * rhs[1]) / determinant;
        const y = ((am[0]?.[0] ?? 0) * rhs[1] - rhs[0] * (am[1]?.[0] ?? 0)) / determinant;
        return `x = ${fmt(x)}, y = ${fmt(y)}`;
      }
      return am.map((row) => `[${row.map(fmt).join(", ")}]`).join(" ");
    case "rate_of_change": {
      const [x3 = 0, x2 = 0, x1 = 0] = values;
      if (s.view === "derivative_rule") {
        if (s.rule === "chain") {
          const multiplier = s.inner?.[0] ?? 1;
          const offset = s.inner?.[1] ?? 0;
          const coefficient = (s.outer ?? 2) * multiplier * multiplier;
          const constant = (s.outer ?? 2) * multiplier * offset;
          return `f′(x) = ${formatMathExpression([{ coefficient, variable: "x" }, { coefficient: constant }])}`;
        }
        if (values.length >= 3) return fmt(2 * (values[0] ?? 0) * a + (values[1] ?? 0));
        return `f′(x) = ${formatMathExpression([
          { coefficient: 3 * x3, variable: "x", exponent: 2 },
          { coefficient: 2 * x2, variable: "x" },
          { coefficient: x1 },
        ])}`;
      }
      if (s.view === "definite") {
        const [quadratic = 0, linear = 0, constant = 0] = values;
        const primitive = (x: number) => quadratic * x ** 3 / 3 + linear * x ** 2 / 2 + constant * x;
        return fmt(primitive(Number(s.b ?? b)) - primitive(Number(a)));
      }
      if (s.view === "antiderivative") {
        const [quadratic = 0, linear = 0, constant = 0] = values;
        return `${formatMathTextExpression([
          ...(quadratic ? [{ coefficient: fraction(quadratic, 3), variable: "x", exponent: 3 }] : []),
          ...(linear ? [{ coefficient: fraction(linear, 2), variable: "x", exponent: 2 }] : []),
          ...(constant ? [{ coefficient: fmt(constant), variable: "x" }] : []),
        ])} + C`;
      }
      if (s.view === "continuity") return `f is continuous at x = ${fmt(a)}`;
      if (s.view === "tangent") {
        const slope = 3 * x3 * a * a + 2 * x2 * a + x1;
        const value = x3 * a ** 3 + x2 * a ** 2 + x1 * a;
        return `y = ${fmt(slope)}(x − ${fmt(a)})${value < 0 ? " − " : " + "}${fmt(Math.abs(value))}`;
      }
      if (s.view === "extrema") {
        const quadratic = 3 * x3;
        const linear = 2 * x2;
        const constant = x1;
        if (quadratic === 0) return linear === 0 ? "Every x" : `x = ${fmt(-constant / linear)}`;
        const discriminant = linear * linear - 4 * quadratic * constant;
        if (discriminant < 0) return "No real critical x-value";
        const first = (-linear - Math.sqrt(discriminant)) / (2 * quadratic);
        const second = (-linear + Math.sqrt(discriminant)) / (2 * quadratic);
        return Math.abs(first - second) < 1e-9 ? `x = ${fmt(first)}` : `x = ${fmt(first)} or ${fmt(second)}`;
      }
      if (s.view === "secant") {
        const f = (x: number) => x3 * x ** 3 + x2 * x ** 2 + x1 * x;
        const end = s.xEnd ?? a + b;
        return fmt((f(end) - f(a)) / (end - a || 1));
      }
      if (s.view === "limit") return fmt(3 * x3 * a * a + 2 * x2 * a + x1);
      if (s.view === "riemann") {
        const n = Math.max(1, Math.round(s.second ?? 4));
        const width = b / n;
        return fmt(Array.from({ length: n }, (_, i) => {
          const x = a + i * width;
          return (x3 * x ** 3 + x2 * x ** 2 + x1 * x) * width;
        }).reduce((sum, value) => sum + value, 0));
      }
      return fmt(x3 * (a + b) ** 3 + x2 * (a + b) ** 2 + x1 * (a + b));
    }
    default: return "0";
  }
}

export function batchTwoClaimHolds(kind: string, s: BatchTwoState): boolean {
  if (!s.claim) return false;
  if (kind === "logic_graph") return s.logic ? specialClaimHolds(kind, s.logic) : false;
  if (kind === "finance_ledger") return s.finance ? specialClaimHolds(kind, s.finance) : false;
  if (kind === "ratio_table") return s.claim === "add-ratio" ? s.focus === "table" && s.a === s.b : s.focus === "proportional_graph" && s.claim === "nonorigin";
  if (kind === "expression") return false;
  if (kind === "function_family") return false;
  if (kind === "probability") return false;
  if (kind === "transformation") return false;
  if (kind === "solid_figure") return false;
  if (kind === "circle_measure") return false;
  if (kind === "right_triangle") return false;
  if (kind === "proof_steps") return s.claim === "valid" && s.theorem === "triangle_sum";
  if (kind === "unit_circle") return false;
  if (kind === "vector_plane") return false;
  if (kind === "matrix_grid") return false;
  return false;
}

const mathStateSchemas = {
  number_line: numberLineStateSchema,
  angle: angleStateSchema,
  balance: balanceStateSchema,
  coordinate: coordinateStateSchema,
  linear_function: linearFunctionStateSchema,
  count_bond: countBondStateSchema,
  array: arrayStateSchema,
  count_compare: countCompareStateSchema,
  shape_attributes: shapeAttributesStateSchema,
  measurement: measurementStateSchema,
  data_display: dataDisplayStateSchema,
  pattern: patternStateSchema,
  open_line: openLineStateSchema,
  place_value: placeValueStateSchema,
  tape_diagram: tapeDiagramStateSchema,
  fraction_ops: fractionOpsStateSchema,
  area_model: areaModelStateSchema,
  ratio_table: batchTwoStateSchemaFor("ratio_table"),
  expression: batchTwoStateSchemaFor("expression"),
  function_family: batchTwoStateSchemaFor("function_family"),
  probability: batchTwoStateSchemaFor("probability"),
  transformation: batchTwoStateSchemaFor("transformation"),
  solid_figure: batchTwoStateSchemaFor("solid_figure"),
  circle_measure: batchTwoStateSchemaFor("circle_measure"),
  right_triangle: batchTwoStateSchemaFor("right_triangle"),
  proof_steps: batchTwoStateSchemaFor("proof_steps"),
  unit_circle: batchTwoStateSchemaFor("unit_circle"),
  vector_plane: batchTwoStateSchemaFor("vector_plane"),
  matrix_grid: batchTwoStateSchemaFor("matrix_grid"),
  rate_of_change: batchTwoStateSchemaFor("rate_of_change"),
  logic_graph: batchTwoStateSchemaFor("logic_graph"),
  finance_ledger: batchTwoStateSchemaFor("finance_ledger"),
} as const;

type MathStateFor<K extends keyof typeof mathStateSchemas> = z.infer<(typeof mathStateSchemas)[K]>;
type MathBeatFor<K extends keyof typeof mathStateSchemas> = { id: string; caption: string; why?: string; state: MathStateFor<K> };
type MathChoiceFor<K extends keyof typeof mathStateSchemas> = { label: string; state?: MathStateFor<K> };
type MathGuidedFor<K extends keyof typeof mathStateSchemas> = {
  id: string; prompt: string; state?: MathStateFor<K>; choices: MathChoiceFor<K>[];
  correct: number; hints: string[]; right: string;
};
type MathSceneForKind<K extends keyof typeof mathStateSchemas> = {
  kind: K; construct: string; beats: MathBeatFor<K>[]; guided: MathGuidedFor<K>;
  misconception?: {
    id: string; prompt: string; state: MathStateFor<K>; claimHolds: boolean; feedbackYes: string;
    feedbackNo: string; reteach: MathBeatFor<K>[]; fresh: MathGuidedFor<K>;
  };
};

function mathSceneSchemaForKind<K extends keyof typeof mathStateSchemas>(kind: K): z.ZodType<MathSceneForKind<K>> {
  const stateSchema = mathStateSchemas[kind];
  const beatSchema = z.object({
    id: z.string().min(1).max(40),
    caption: z.string().min(1).max(280),
    why: z.string().min(1).max(200).optional(),
    state: stateSchema,
  }).strict();
  const guidedSchema = z.object({
    id: z.string().min(1).max(40),
    prompt: z.string().min(1).max(200),
    state: stateSchema.optional(),
    choices: z.array(z.object({ label: z.string().min(1).max(40), state: stateSchema.optional() }).strict()).min(2).max(4),
    correct: z.number().int().min(0),
    hints: z.array(z.string().min(1).max(200)).max(3).default([]),
    right: z.string().min(1).max(200),
  }).strict().superRefine((g, ctx) => {
    if (g.correct >= g.choices.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "guided correct index is out of range" });
  });
  const misconceptionSchema = z.object({
    id: z.string().min(1).max(40),
    prompt: z.string().min(1).max(200),
    state: stateSchema,
    claimHolds: z.boolean(),
    feedbackYes: z.string().min(1).max(200),
    feedbackNo: z.string().min(1).max(200),
    reteach: z.array(beatSchema).min(1).max(4),
    fresh: guidedSchema,
  }).strict().superRefine((m, ctx) => {
    if (kind === "count_bond") {
      const s = m.state as z.infer<typeof countBondStateSchema>;
      if (m.claimHolds !== (s.left + s.right === s.total)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the number-bond engine" });
    }
    if (kind === "array") {
      const s = m.state as z.infer<typeof arrayStateSchema>;
      if (m.claimHolds !== (s.rows * s.columns === s.rows + s.columns)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the array equation" });
    }
    if (kind === "count_compare" && m.claimHolds !== countCompareClaimHolds(m.state as CountCompareState)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the counter comparison engine" });
    }
    if (kind === "shape_attributes" && m.claimHolds !== shapeClaimHolds(m.state as ShapeAttributesState)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the shape attributes engine" });
    }
    if (kind === "measurement" && m.claimHolds !== measurementClaimHolds(m.state as MeasurementState)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the measurement engine" });
    }
    if (kind === "data_display" && m.claimHolds !== dataDisplayClaimHolds(m.state as DataDisplayState)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the data display engine" });
    }
    if (kind === "pattern" && m.claimHolds !== patternClaimHolds(m.state as PatternState)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the pattern engine" });
    }
    if (kind === "open_line" && m.claimHolds !== openLineClaimHolds(m.state as OpenLineState)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the open number line engine" });
    }
    if (kind === "place_value" && m.claimHolds !== placeValueClaimHolds(m.state as PlaceValueState)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the place value engine" });
    }
    if (kind === "tape_diagram" && m.claimHolds !== tapeDiagramClaimHolds(m.state as TapeDiagramState)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the tape diagram engine" });
    }
    if (kind === "fraction_ops" && m.claimHolds !== fractionOpsClaimHolds(m.state as FractionOpsState)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the fraction operations engine" });
    }
    if (kind === "area_model" && m.claimHolds !== areaModelClaimHolds(m.state as AreaModelState)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the area model engine" });
    }
    if ([
      "ratio_table", "expression", "function_family", "probability", "transformation", "solid_figure",
      "circle_measure", "right_triangle", "proof_steps", "unit_circle", "vector_plane", "matrix_grid", "rate_of_change",
      "logic_graph", "finance_ledger",
    ].includes(kind) && m.claimHolds !== batchTwoClaimHolds(kind, m.state as BatchTwoState)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "claimHolds must match the batch-two engine" });
    }
  });
  return z.object({
    kind: z.literal(kind),
    construct: z.string().min(1).max(60),
    beats: z.array(beatSchema).min(2).max(8),
    guided: guidedSchema,
    misconception: misconceptionSchema.optional(),
  }).strict().superRefine((m, ctx) => {
    if (new Set(m.beats.map((b) => b.id)).size !== m.beats.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "duplicate beat id" });
  }) as unknown as z.ZodType<MathSceneForKind<K>>;
}

type MathSceneModelFromSchemas = {
  [K in keyof typeof mathStateSchemas]: MathSceneForKind<K>
}[keyof typeof mathStateSchemas];

export const mathSceneModelSchemas = [
  mathSceneSchemaForKind("number_line"),
  mathSceneSchemaForKind("angle"),
  mathSceneSchemaForKind("balance"),
  mathSceneSchemaForKind("coordinate"),
  mathSceneSchemaForKind("linear_function"),
  mathSceneSchemaForKind("count_bond"),
  mathSceneSchemaForKind("array"),
  mathSceneSchemaForKind("count_compare"),
  mathSceneSchemaForKind("shape_attributes"),
  mathSceneSchemaForKind("measurement"),
  mathSceneSchemaForKind("data_display"),
  mathSceneSchemaForKind("pattern"),
  mathSceneSchemaForKind("open_line"),
  mathSceneSchemaForKind("place_value"),
  mathSceneSchemaForKind("tape_diagram"),
  mathSceneSchemaForKind("fraction_ops"),
  mathSceneSchemaForKind("area_model"),
  mathSceneSchemaForKind("ratio_table"),
  mathSceneSchemaForKind("expression"),
  mathSceneSchemaForKind("function_family"),
  mathSceneSchemaForKind("probability"),
  mathSceneSchemaForKind("transformation"),
  mathSceneSchemaForKind("solid_figure"),
  mathSceneSchemaForKind("circle_measure"),
  mathSceneSchemaForKind("right_triangle"),
  mathSceneSchemaForKind("proof_steps"),
  mathSceneSchemaForKind("unit_circle"),
  mathSceneSchemaForKind("vector_plane"),
  mathSceneSchemaForKind("matrix_grid"),
  mathSceneSchemaForKind("rate_of_change"),
  mathSceneSchemaForKind("logic_graph"),
  mathSceneSchemaForKind("finance_ledger"),
] as const;
export const mathSceneModelSchema: z.ZodType<MathSceneModelFromSchemas> = z.union(
  mathSceneModelSchemas as unknown as [z.ZodTypeAny, z.ZodTypeAny, ...z.ZodTypeAny[]],
) as unknown as z.ZodType<MathSceneModelFromSchemas>;
export type MathSceneModel = MathSceneModelFromSchemas;
export type MathBeat = MathSceneModel["beats"][number];
export type MathGuided = MathSceneModel["guided"];

export type TeachingSegment = {
  version: typeof TEACHING_SEGMENT_VERSION;
  segmentId: string;
  domain: TeachingDomain;
  path?: string;
  model: FractionAreaModel | MathSceneModel;
};

export function buildTeachingModelSchema(schemas: readonly z.ZodTypeAny[]): z.ZodTypeAny {
  if (schemas.length === 0) return z.never();
  if (schemas.length === 1) return schemas[0]!;
  return z.union(schemas as [z.ZodTypeAny, z.ZodTypeAny, ...z.ZodTypeAny[]]);
}

export function getNovaTeachingModelSchemas(): readonly z.ZodTypeAny[] {
  return [fractionAreaModelSchema, ...mathSceneModelSchemas];
}

export const registeredTeachingModelSchema = z.lazy(() =>
  buildTeachingModelSchema(getTeachingDomainModelSchemas()),
);

export const teachingSegmentSchema: z.ZodType<TeachingSegment> = z
  .object({
    version: z.literal(TEACHING_SEGMENT_VERSION),
    segmentId: z.string().min(1).max(80),
    domain: z.enum(TEACHING_DOMAINS),
    /**
     * Target and prerequisite as ONE path ("First we'll check equal parts;
     * then we'll compare fractions."). Never claims prior mastery.
     */
    path: z.string().min(1).max(200).optional(),
    model: registeredTeachingModelSchema,
  })
  .strict()
  // OWNERSHIP: the domain and the model used to be validated independently,
  // so any registered model shape passed under any domain. Two tutors can
  // register the same bare kind (Sage and Echo both own a `sentence_builder`
  // shape), and a client that dispatches on the kind alone mounts the first
  // tutor that lists it. The pair is valid only when the tutor that owns the
  // segment's domain registers a schema that accepts the model, so the wire
  // domain is the resolved owner and `teachingSegmentOwner` reads it back.
  .superRefine((segment, ctx) => {
    const owner = TEACHING_STUDIOS[segment.domain as TeachingDomain]?.tutor;
    const schemas = owner ? getTeachingDomain(owner)?.modelSchemas ?? [] : [];
    if (!schemas.some((schema) => schema.safeParse(segment.model).success)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["model"],
        message: `model kind "${String((segment.model as { kind?: unknown } | null)?.kind ?? "unknown")}" is not a ${owner ?? "registered"} model for domain "${segment.domain}"`,
      });
    }
  }) as unknown as z.ZodType<TeachingSegment>;

/** Variant copy for a variant id, falling back to the required plain copy. */
export function variantCopy(model: FractionAreaModel, variant: FractionVariant | null | undefined): FractionVariantCopy {
  return model.variants.find((v) => v.variant === variant) ?? model.variants.find((v) => v.variant === "plain")!;
}

// ---------------------------------------------------------------------------
// Domain studios (F3/F9): one shell, sixteen subject workspaces
// ---------------------------------------------------------------------------

export interface TeachingStudio {
  domain: TeachingDomain;
  tutor: string;
  /** What the primary canvas IS for this subject. */
  workspace: string;
  /** Model kinds a renderer implements for this domain today. Empty ⇒ no teacher-model renderer yet (authored chunks render). */
  modelKinds: readonly TeachingModelKind[];
}

/** Fourteen tutor identities across sixteen domains. */
export const TEACHING_STUDIOS: Record<TeachingDomain, TeachingStudio> = {
  math: { domain: "math", tutor: "nova", workspace: "semantic manipulatives and notation", modelKinds: [...TEACHING_MODEL_KINDS] },
  reading: { domain: "reading", tutor: "sage", workspace: "actual text, sounds and evidence", modelKinds: [] },
  writing: { domain: "writing", tutor: "sage", workspace: "drafting and revision", modelKinds: [] },
  science: { domain: "science", tutor: "spark", workspace: "phenomena, controls and data", modelKinds: [] },
  social_studies: { domain: "social_studies", tutor: "chrono", workspace: "sources, timeline and claims", modelKinds: [] },
  geography: { domain: "geography", tutor: "atlas", workspace: "the map", modelKinds: [] },
  communication: { domain: "communication", tutor: "echo", workspace: "supported exchanges", modelKinds: [] },
  sel: { domain: "sel", tutor: "harmony", workspace: "scenarios and strategy practice", modelKinds: [] },
  coding: { domain: "coding", tutor: "pixel", workspace: "editor and execution", modelKinds: [] },
  engineering: { domain: "engineering", tutor: "forge", workspace: "design, test and revision", modelKinds: [] },
  art: { domain: "art", tutor: "muse", workspace: "a creative canvas", modelKinds: [] },
  music: { domain: "music", tutor: "cadence", workspace: "playable rhythm, notation and composition", modelKinds: [] },
  pe_health: { domain: "pe_health", tutor: "vigor", workspace: "adapted movement and health demonstration", modelKinds: [] },
  world_languages: { domain: "world_languages", tutor: "lingua", workspace: "contextual language interaction", modelKinds: [] },
  life_skills: { domain: "life_skills", tutor: "compass", workspace: "practical procedures", modelKinds: [] },
  executive_function: { domain: "executive_function", tutor: "compass", workspace: "planning and self-monitoring", modelKinds: [] },
};

/**
 * The tutor that owns a teaching segment, read from its wire domain: the
 * key a renderer must dispatch on TOGETHER with the model kind. Sage owns
 * reading and writing; Compass owns life skills and executive function.
 * Null for a value that is not a valid, owned segment (a stale session's
 * payload renders its authored chunks instead).
 */
export function teachingSegmentOwner(value: unknown): { tutor: string; domain: TeachingDomain; kind: string } | null {
  const parsed = teachingSegmentSchema.safeParse(value);
  if (!parsed.success) return null;
  return { tutor: TEACHING_STUDIOS[parsed.data.domain].tutor, domain: parsed.data.domain, kind: parsed.data.model.kind };
}

/**
 * True when a client renderer that implements `rendererKinds` can show the
 * segment as a demonstration. False ⇒ render the step's authored chunks
 * (the truthful fallback), never a bare quiz labelled as a lesson.
 */
export function isRenderableTeachingSegment(value: unknown, rendererKinds?: readonly string[]): value is TeachingSegment {
  const parsed = teachingSegmentSchema.safeParse(value);
  return parsed.success && (!rendererKinds || rendererKinds.includes(parsed.data.model.kind));
}
