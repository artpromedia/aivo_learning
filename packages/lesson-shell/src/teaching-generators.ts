import { isScoredKind, type Lesson, type Step } from "./types.js";
import { formatMathExpression } from "./teaching-math-format.js";
import {
  arrayAnswer,
  angleCombinedMeasure,
  angleKind,
  areaModelResult,
  arrayLabel,
  balanceTilt,
  balanceX,
  bondLabel,
  clockHands,
  compareShaded,
  countCompareCount,
  dataDisplayStats,
  fractionOperationResult,
  fractionLabel,
  measurementValue,
  openLineLanding,
  openLineRound,
  patternTerms,
  lineEquationLabel,
  lineIntercept,
  lineSlope,
  numberLineLabel,
  placeValueNumber,
  shapeFacts,
  tapeDiagramResult,
  slopeLabel,
  teachingSegmentSchema,
  type MathSceneModel,
  type TeachingSegment,
} from "./teaching-segment.js";
import { resolveMathTopic, topicTeachingSpec } from "./math-topic-map.js";
export { scoredAnswerValues } from "./scored-answers.js";
import { generateTopicMathScene, topicModelAnswer } from "./teaching-topic-generators.js";
import { TEACHING_DOMAIN_REGISTRY } from "./teaching/domains/index.js";
import { applyStudioCopyVariant, checkStudioCopy, studioCopyVariantByRef } from "./teaching-reading-variants.js";
import { registerNovaTeachingAttach } from "./teaching/domains/nova.js";
import type {
  TeachingAttachContext,
  TeachingAttachmentOutcome,
  TeachingAttachmentReason,
  TeachingModelSource,
} from "./teaching/domains/types.js";

export type TeachingSpec =
  | { kind: "fraction_area"; numerator: number; denominator: number; scoredNumerator?: number; compareTo?: { numerator: number; denominator: number } }
  | { kind: "number_line"; denominator: number; scoredNumerator: number; variant?: number }
  | { kind: "angle"; scoredTarget: number; focus?: "additive" | "supplementary"; variant?: number }
  | { kind: "balance"; scored: { leftUnits: number; rightUnits: number }; xCount?: number; variant?: number }
  | { kind: "coordinate"; point: { x: number; y: number }; scoredPoint: { x: number; y: number }; givenPoints?: { x: number; y: number }[]; signed?: boolean; focus?: "partition"; polygon?: boolean; variant?: number }
  | { kind: "linear_function"; points: [[number, number], [number, number]]; scoredPoints: [[number, number], [number, number]]; variant?: number }
  | { kind: "count_bond"; total: number; left: number; right: number; scored: { total: number; left: number; right: number } }
  | { kind: "array"; rows: number; columns: number; scored: { rows: number; columns: number }; focus?: "divide" | "commute" | "factors" | "gcf" | "divide_remainder"; remainder?: number; other?: number }
  | { kind: "count_compare"; focus: "count_touch" | "match" | "more_fewer" | "subitize" | "one_more" | "one_less"; left: number; right: number }
  | { kind: "shape_attributes"; focus: "name" | "sides_vertices" | "flat_solid" | "compose" | "position" | "orientation" | "equal_shares" | "classify" | "hierarchy" | "lines" | "symmetry" | "triangle_inequality" | "definitions"; shape: "triangle" | "square" | "rectangle" | "rhombus" | "trapezoid" | "pentagon" | "hexagon" | "circle" | "cube"; shares?: number }
  | { kind: "measurement"; tool: "ruler" | "clock" | "coins" | "scale" | "liquid" | "compare_length"; value: number; other?: number; unit: string; denominator?: 1 | 2 | 4 | 8 }
  | { kind: "data_display"; view: "picture" | "tally" | "bar" | "line_plot" | "dot_plot" | "histogram" | "box" | "scatter" | "sample_means" | "normal"; focus: "read" | "compare" | "center" | "spread" | "fraction_difference" | "shape" | "variability" | "fit" | "sort" | "random_sample" | "inference" | "study_design" | "normal"; values: number[]; other?: number[]; scale?: number }
  | { kind: "pattern"; view: "repeat" | "grow" | "sequence" | "odd_even" | "machine" | "two_rules" | "compose"; start: number; step: number; rule?: "add" | "multiply"; other?: number; core?: string[]; f?: { rule: "add" | "multiply"; by: number }; g?: { rule: "add" | "multiply"; by: number }; x?: number }
  | { kind: "open_line"; focus: "count_on" | "add" | "subtract" | "round" | "compare" | "signed" | "signed_add" | "signed_multiply" | "absolute" | "inequality" | "irrational" | "decimal"; min: number; max: number; step: number; start: number; jumps: number[]; roundTo?: number; direction?: "less" | "greater"; comparisonDirection?: "less" | "greater"; closed?: boolean; other?: number; irrational?: string }
  | { kind: "place_value"; focus: "teen" | "tens_ones" | "tens_only" | "hundreds" | "hundreds_only" | "compare" | "ten_more" | "add_regroup" | "subtract_regroup" | "multiply_tens" | "ten_times" | "power_shift" | "decimal_compare" | "decimal_add" | "sci_notation" | "repeating_decimal"; value: number; other?: number }
  | { kind: "tape_diagram"; focus: "part_whole" | "compare" | "equal_groups" | "two_step" | "multiplicative_compare" | "ratio"; a: number; b: number }
  | { kind: "fraction_ops"; op: "equivalent" | "whole_as_fraction" | "compare_benchmark" | "add" | "mixed" | "multiply_whole" | "tenths_hundredths" | "decimal" | "divide_whole" | "scaling" | "whole_by_unit" | "unit_by_whole" | "multiply" | "divide"; a: [number, number]; b?: [number, number]; whole?: number }
  | { kind: "area_model"; view: "tile" | "perimeter" | "distributive" | "composite" | "volume" | "volume_composite" | "triangle" | "fraction_sides" | "square_root"; rows: number; columns: number; depth?: number; split?: number; unitDen?: [number, number] }
  | ({ kind: "ratio_table" | "expression" | "function_family" | "probability" | "transformation" | "solid_figure" | "circle_measure" | "right_triangle" | "proof_steps" | "unit_circle" | "vector_plane" | "matrix_grid" | "rate_of_change" | "logic_graph" | "finance_ledger" } & Record<string, unknown>);

type SegmentBase = Pick<TeachingSegment, "version" | "domain" | "segmentId">;
const base = (segmentId: string): SegmentBase => ({ version: "teaching-segment/v1", domain: "math", segmentId });
const beat = (id: string, caption: string, state: Record<string, unknown>, why?: string) => ({ id, caption, state, ...(why ? { why } : {}) });
type MathKind = Exclude<TeachingSpec["kind"], "fraction_area">;
type MathChoice = { label: string; state?: Record<string, unknown> };
const TASK_HINTS: Record<MathKind, [string, string]> = {
  number_line: ["Count the hops from zero.", "Each hop is the same size."],
  angle: ["A right angle looks like the corner of a page.", "Compare the opening, not the ray length."],
  balance: ["Whatever you do to one side, do to the other.", "Keep the scale level by making equal changes."],
  coordinate: ["Go across first, then up.", "The first coordinate tells how far to go across."],
  linear_function: ["Rise is the up-and-down change; run is the across change.", "Slope is rise divided by run."],
  count_bond: ["Count on from the first group.", "Keep counting until you reach the total."],
  array: ["Count the dots in one row, then count the rows.", "Equal rows use multiplication."],
  count_compare: ["Touch each counter once.", "The last number tag tells how many."],
  shape_attributes: ["Look at the sides and vertices.", "Turning a shape does not change its attributes."],
  measurement: ["Line up the starting edge.", "Read each hand or unit carefully."],
  data_display: ["Sort the data before finding its center.", "Use the display scale for each mark."],
  pattern: ["Find the unit that repeats.", "Check whether the rule adds or multiplies."],
  open_line: ["Count the jumps from the start.", "Use the scale shown on the line."],
  place_value: ["Name each digit by its place.", "A zero can hold a place."],
  tape_diagram: ["Compare equal-sized segments.", "Multiply groups; do not add the multiplier."],
  fraction_ops: ["Keep equal-sized parts together.", "Reduce the result after computing."],
  area_model: ["Count rows and columns for area.", "Perimeter measures the outside edge."],
  ratio_table: ["Keep the same multiplier in both columns.", "Check that the graph starts at zero."],
  expression: ["Follow the operation order.", "Write one equal step at a time."],
  function_family: ["Match each input to its output.", "Check the rule and graph together."],
  probability: ["Count the outcomes that fit.", "Use the whole sample space as the denominator."],
  transformation: ["Apply the same move to every vertex.", "Check each image coordinate."],
  solid_figure: ["Use the solid's dimensions.", "For a cone, one third of the base-area times height."],
  circle_measure: ["Use the radius in the circle formula.", "An inscribed angle is half its intercepted arc."],
  right_triangle: ["Name the sides before choosing a rule.", "Keep opposite, adjacent, and hypotenuse straight."],
  proof_steps: ["Match each statement to a theorem.", "A reason must prove this exact step."],
  unit_circle: ["Use the angle from the positive x-axis.", "Cosine is the x-coordinate; sine is the y-coordinate."],
  vector_plane: ["Combine matching coordinates.", "Magnitude uses the square root of the sum of squares."],
  matrix_grid: ["Check row and column positions.", "Matrix products use row-by-column multiplication."],
  rate_of_change: ["Compare the change in output to the change in input.", "Check whether the slope is increasing or decreasing."],
  logic_graph: ["Test a claim with the stated cases or graph.", "A counterexample can disprove a claim; examples alone do not prove every case."],
  finance_ledger: ["Track each amount in cents.", "Use the rate with the amount and time stated."],
};

function stableHash(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function buildTask(
  segmentId: string,
  kind: MathKind,
  id: string,
  prompt: string,
  choices: MathChoice[],
  correct: number,
  right: string,
  state?: Record<string, unknown>,
  hints: string[] = TASK_HINTS[kind],
) {
  const offset = choices.length ? stableHash(`${segmentId}:${id}`) % choices.length : 0;
  const rotated = choices.map((_, index) => choices[(index - offset + choices.length) % choices.length]!);
  return {
    id, prompt, choices: rotated, correct: (correct + offset) % choices.length, right, hints,
    ...(state ? { state } : {}),
  };
}

function fractionAreaSpec(numerator: number, denominator: number): Extract<TeachingSpec, { kind: "fraction_area" }> | null {
  if (!Number.isInteger(numerator) || !Number.isInteger(denominator) || denominator < 1 || numerator < 0 || numerator > denominator) return null;
  let a = numerator;
  let b = denominator;
  while (b) [a, b] = [b, a % b];
  const divisor = a || 1;
  const reducedNumerator = numerator / divisor;
  const reducedDenominator = denominator / divisor;
  if (reducedDenominator > 12) return null;
  return { kind: "fraction_area", numerator: reducedNumerator, denominator: reducedDenominator };
}

function numberLineSpec(denominator: number, scoredNumerator: number): Extract<TeachingSpec, { kind: "number_line" }> | null {
  if (!Number.isInteger(denominator) || denominator < 1 || denominator > 24 ||
    !Number.isInteger(scoredNumerator) || scoredNumerator < 0 || scoredNumerator > denominator) return null;
  return { kind: "number_line", denominator, scoredNumerator };
}

function validCoordinate(point: { x: number; y: number }, signed = false): boolean {
  const min = signed ? -10 : 0;
  return Number.isInteger(point.x) && Number.isInteger(point.y) && point.x >= min && point.x <= 10 && point.y >= min && point.y <= 10;
}

function validLinearPoints(points: [[number, number], [number, number]]): boolean {
  return points.every(([x, y]) => Number.isInteger(x) && Number.isInteger(y) && x >= -6 && x <= 6 && y >= -6 && y <= 6) &&
    points[0][0] !== points[1][0];
}

function pickDifferent(candidates: number[], ...excluded: number[]): number | null {
  return candidates.find((n) => !excluded.includes(n)) ?? null;
}

function countPhrase(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function numberChoices(answer: number, state?: Record<string, unknown>): MathChoice[] {
  const distractors = [answer + 1, answer - 1, answer + 2, answer - 2].filter((value, index, all) => value !== answer && all.indexOf(value) === index);
  return [answer, ...distractors.slice(0, 2)].map((value) => ({ label: String(value), ...(state ? { state } : {}) }));
}

function generateFraction(spec: Extract<TeachingSpec, { kind: "fraction_area" }>, segmentId: string): TeachingSegment | null {
  const { denominator, compareTo } = spec;
  let numerator = spec.numerator;
  if (
    !Number.isInteger(numerator) || !Number.isInteger(denominator) || denominator < 1 || denominator > 12 ||
    numerator < 0 || numerator > denominator ||
    (spec.scoredNumerator !== undefined && (!Number.isInteger(spec.scoredNumerator) || spec.scoredNumerator < 0 || spec.scoredNumerator > denominator)) ||
    (compareTo && (!Number.isInteger(compareTo.numerator) || !Number.isInteger(compareTo.denominator) ||
      compareTo.denominator < 1 || compareTo.denominator > 12 || compareTo.numerator < 0 || compareTo.numerator > compareTo.denominator))
  ) return null;
  if (spec.scoredNumerator !== undefined && numerator === spec.scoredNumerator) {
    const siblings = Array.from({ length: denominator + 1 }, (_, value) => value).filter((value) => value !== spec.scoredNumerator);
    const sibling = siblings.find((value) => value > 0) ?? siblings[0];
    if (sibling === undefined) return null;
    numerator = sibling;
  }
  const wholes = (n: number, d: number, label = true) => ({ parts: d, shaded: Array.from({ length: n }, (_, i) => i), ...(label ? { label: true } : {}) });
  const comparisonCopy = compareTo
    ? (() => {
      const left = { parts: denominator, shaded: Array.from({ length: numerator }, (_, i) => i) };
      const right = { parts: compareTo.denominator, shaded: Array.from({ length: compareTo.numerator }, (_, i) => i) };
      const leftLabel = fractionLabel(left)!;
      const rightLabel = fractionLabel(right)!;
      const comparison = compareShaded(left, right);
      const larger = comparison === 0 ? "They show the same amount." : `${comparison > 0 ? leftLabel : rightLabel} is larger.`;
      return {
        secondWhole: `Here is a second {whole}, exactly the same size. This time I split it into ${compareTo.denominator} equal {parts}.`,
        align: `Line them up. ${leftLabel} and ${rightLabel}; ${larger}`,
      };
    })()
    : null;
  const beats = [
    { id: "whole", action: "show_whole", wholes: [{ parts: 1, shaded: [] }], caption: "Here is one whole {whole}. Everything today starts with one whole." },
    { id: "split", action: "split", wholes: [{ parts: denominator, shaded: [] }], caption: `I split the {whole} into ${denominator} equal {parts}. Equal means every {part} is exactly the same size.` },
    { id: "shade", action: "highlight", wholes: [wholes(numerator, denominator)], caption: `I shade ${numerator} of the ${denominator} equal {parts}. That is ${fractionLabel(wholes(numerator, denominator))}: ${denominator} equal {parts}, and we take ${numerator}.` },
    ...(compareTo ? [
      { id: "second-whole", action: "split", wholes: [wholes(numerator, denominator), { parts: compareTo.denominator, shaded: [] }], aligned: true, caption: comparisonCopy!.secondWhole },
      { id: "align", action: "align", wholes: [wholes(numerator, denominator), wholes(compareTo.numerator, compareTo.denominator)], aligned: true, caption: comparisonCopy!.align },
    ] : []),
  ];
  const pickChoices = (parts: number) => {
    const label = (numerator: number) => numerator === 0 ? "0" : numerator === parts ? "1" : fractionLabel({ parts, shaded: Array.from({ length: numerator }, (_, index) => index) })!;
    const distractors = [2, 3, parts - 1, parts].filter((value, index, all) => value > 0 && value <= parts && value !== 1 && all.indexOf(value) === index);
    const labels = [label(1), ...distractors.map(label), "1/3", "2/3", "3/4", "1/4"];
    return labels.filter((value, index, all) => all.indexOf(value) === index).slice(0, 3).map((value) => ({ label: value }));
  };
  const taskState = (parts: number) => ({ parts, numerator: 1 });
  const guidedParts = Math.max(2, denominator);
  const model = {
    kind: "fraction_area" as const,
    construct: "area_part_whole" as const,
    beats,
    guided: {
      id: "guided-part-pick",
      prompt: `Your turn. This {whole} has ${guidedParts} equal {parts}. Choose one {part} to show 1/${guidedParts}.`,
      parts: guidedParts,
      state: taskState(guidedParts),
      choices: pickChoices(guidedParts),
      correct: 0,
      hints: ["Choose just one equal part.", "Each part has the same size."],
      right: `Yes. ${fractionLabel({ parts: denominator, shaded: [0] })} is one equal part of the whole.`,
    },
    misconception: {
      id: "unequal-parts", prompt: "Is this shaded part one equal part?", whole: { parts: 3, weights: [2, 1, 1], shaded: [1] }, claimHolds: false,
      feedbackYes: "The parts are not the same size, so the claim does not hold.", feedbackNo: "Right. Equal parts must all have the same size.",
      reteach: [{ id: "compare-parts", action: "overlay", wholes: [{ parts: 3, weights: [2, 1, 1], shaded: [1] }, { parts: 3, shaded: [0], label: true }], aligned: true, caption: "Compare the uneven parts with three equal parts." }],
      fresh: (() => {
        const freshParts = denominator === 3 ? 2 : denominator <= 2 ? 3 : denominator - 1;
        const label = fractionLabel({ parts: freshParts, shaded: [0] });
        return {
          id: "fresh-part-pick",
          prompt: `Your turn. This {whole} has ${freshParts} equal {parts}. Choose one {part} to show 1/${freshParts}.`,
          parts: freshParts,
          state: taskState(freshParts),
          choices: pickChoices(freshParts),
          correct: 0,
          hints: ["Choose one equal part.", "Each part has the same size."],
          right: `You showed ${label}, one equal part.`,
        };
      })(),
    },
    variants: [
      { variant: "plain", label: "Plain bars", nouns: { whole: "bar", wholes: "bars", part: "part", parts: "parts" }, intro: "Let's build it." },
      { variant: "train_cargo", label: "Train cargo", intro: "This train carries one long cargo panel. Let's share its space fairly.", nouns: { whole: "cargo panel", wholes: "cargo panels", part: "section", parts: "sections" } },
      { variant: "orange", label: "Oranges", intro: "Here is one orange, the same size every time.", nouns: { whole: "orange", wholes: "oranges", part: "slice", parts: "slices" } },
      { variant: "apple", label: "Apples", intro: "Here is one apple, the same size every time.", nouns: { whole: "apple", wholes: "apples", part: "slice", parts: "slices" } },
    ],
  };
  return teachingSegmentSchema.parse({ ...base(segmentId), model });
}

/**
 * The same candidate list, started `variant` places later. A parallel
 * example draws its demonstration, guided and fresh numbers from further
 * down the generator's own ordered list of safe candidates, so it teaches
 * the same relationship with different values. Variant 0 is the list as
 * authored (existing output is unchanged).
 */
function fromVariant<T>(list: readonly T[], variant: number | undefined): T[] {
  const n = list.length;
  if (!n || !variant) return [...list];
  const start = ((variant % n) + n) % n;
  return [...list.slice(start), ...list.slice(0, start)];
}

function generateMathScene(spec: Exclude<TeachingSpec, { kind: "fraction_area" }>, segmentId: string): TeachingSegment | null {
  const topicScene = generateTopicMathScene(spec, segmentId);
  if (topicScene) return topicScene;
  let model: Record<string, unknown>;
  const task = (
    id: string,
    prompt: string,
    choices: MathChoice[],
    correct: number,
    right: string,
    state?: Record<string, unknown>,
    hints?: string[],
  ) => buildTask(segmentId, spec.kind, id, prompt, choices, correct, right, state, hints);
  if (spec.kind === "number_line") {
    const d = spec.denominator;
    if (!Number.isInteger(d) || d < 2 || d > 24 || !Number.isInteger(spec.scoredNumerator) ||
      spec.scoredNumerator < 0 || spec.scoredNumerator > d || spec.scoredNumerator === 0) return null;
    const candidates = Array.from({ length: d + 1 }, (_, i) => i);
    const k = candidates.find((value) => value >= 2 && value !== spec.scoredNumerator && value - 1 !== spec.scoredNumerator);
    if (k === undefined) return null;
    const safe = candidates.filter((value) => value !== spec.scoredNumerator && value !== k);
    const guidedK = safe.find((value) => value > 0);
    const freshK = safe.find((value) => value > 0 && value !== guidedK);
    if (guidedK === undefined || freshK === undefined) return null;
    const line = (hops: number, showLanding = false, partitions = d, tickLabels = true) => ({ start: 0, end: 1, partitions, hops, showLanding, tickLabels });
    const wrong = k - 1;
    const choicesFor = (target: number) => {
      const eligible = candidates.filter((value) => value !== spec.scoredNumerator && value !== target);
      const nonzero = eligible.filter((value) => value !== 0);
      const pool = nonzero.length >= 2 ? nonzero : eligible;
      const neighbors = [target - 1, target + 1].filter((value) => pool.includes(value));
      const distractors = [...neighbors, ...pool.filter((value) => !neighbors.includes(value))].slice(0, 2);
      if (distractors.length < 2) return null;
      return [target, ...distractors].map((hops) => ({ label: numberLineLabel(line(hops)), state: line(hops, false, d, false) }));
    };
    const guidedChoices = choicesFor(guidedK);
    const freshChoices = choicesFor(freshK);
    if (!guidedChoices || !freshChoices) return null;
    model = {
      kind: spec.kind, construct: "number_line_position",
      beats: [
        beat("whole-line", "The line runs from zero to one whole.", line(0, false, 1)),
        beat("equal-hops", `Cut the whole into ${countPhrase(d, "equal hop", "equal hops")}.`, line(0), "Each hop has the same length."),
        beat("hop", `Count ${countPhrase(k, "hop")} from zero.`, line(k), "Count hops, not marks."),
        beat("landing", `The landing label is ${numberLineLabel(line(k, true))}.`, line(k, true)),
      ],
      guided: task(`${guidedK}-hops`, `Where do you land after ${countPhrase(guidedK, "hop")}?`, guidedChoices, 0,
        `${numberLineLabel(line(guidedK))} is ${countPhrase(guidedK, "hop")} from zero.`, line(guidedK), ["Count the hops from zero.", `Each hop is 1/${d}.`]),
      misconception: {
        id: "count-zero-mark", prompt: "If we count the zero mark as hop one, does that give the right landing?", state: line(wrong), claimHolds: false,
        feedbackYes: "The zero mark is the start, not a hop.", feedbackNo: "Right. Count the spaces between marks.",
        reteach: [beat("hop-arrows", "Follow each hop arrow from zero to the landing.", line(k), "Count spaces, not marks.")],
        fresh: task("fresh-hop", `Where do you land after ${countPhrase(freshK, "hop")}?`, freshChoices, 0,
          `The landing is ${numberLineLabel(line(freshK))}.`, line(freshK), ["Count the hops from zero.", `Each hop is 1/${d}.`]),
      },
    };
  } else if (spec.kind === "angle") {
    if (!Number.isInteger(spec.scoredTarget) || spec.scoredTarget < 0 || spec.scoredTarget > 360 || spec.scoredTarget === 0) return null;
    if (spec.focus) {
      const supplementary = spec.focus === "supplementary";
      const demoA = supplementary ? spec.scoredTarget : 35;
      const demoB = supplementary ? 180 - demoA : 40;
      const guidedA = supplementary ? Math.max(1, demoA - 10) : 42;
      const guidedB = supplementary ? 180 - guidedA : 38;
      const freshA = supplementary ? Math.max(1, demoA - 20) : 26;
      const freshB = supplementary ? 180 - freshA : 54;
      const state = (degrees: number, otherDegrees: number, showOther = false) => ({
        degrees, otherDegrees, focus: spec.focus, showMeasure: true, showOther,
      });
      const guidedSum = angleCombinedMeasure(state(guidedA, guidedB));
      const freshSum = angleCombinedMeasure(state(freshA, freshB));
      const sumChoices = (value: number, s: ReturnType<typeof state>) => numberChoices(value, s);
      model = {
        kind: spec.kind, construct: "angle_measure",
        beats: [
          beat("angle-first", `The first turn measures ${demoA}° and the next measures ${demoB}°.`, state(demoA, demoB)),
          beat("angle-add", `${demoA}° + ${demoB}° = ${angleCombinedMeasure(state(demoA, demoB))}°.`, state(demoA, demoB, true), "Add the angle measures when the two turns form one total."),
          beat("angle-classify", supplementary ? "Supplementary angles add to 180°." : "Adjacent angles combine by adding their measures.", state(demoA, demoB, true)),
        ],
        guided: task("angle-guided", supplementary ? `These angles form a straight line. What is ${guidedA}° + ${guidedB}°?` : `What is ${guidedA}° + ${guidedB}°?`, sumChoices(guidedSum, state(guidedA, guidedB)), 0,
          `The sum is ${guidedSum}°.`, state(guidedA, guidedB)),
        misconception: {
          id: "angle-side-length", prompt: "Do longer rays make the angle opening larger?",
          state: { degrees: 60, rayScale: 0.55, overlayScale: 1, showMeasure: true }, claimHolds: false,
          feedbackYes: "The rays are longer, but the opening has not changed.",
          feedbackNo: "Right. Angle size depends on the turn, not ray length.",
          reteach: [beat("same-opening", "These rays have different lengths but the same 60° opening.", { degrees: 60, rayScale: 0.55, overlayScale: 1, showMeasure: true })],
          fresh: task("angle-fresh", supplementary ? `These angles form a straight line. What is ${freshA}° + ${freshB}°?` : `What is ${freshA}° + ${freshB}°?`, sumChoices(freshSum, state(freshA, freshB)), 0,
            `The sum is ${freshSum}°.`, state(freshA, freshB)),
        },
      };
    } else {
    const acuteAngles = [20, 30, 40, 45, 60, 70, 80].filter((degrees) => degrees !== spec.scoredTarget);
    const obtuseAngles = [100, 110, 120, 135, 150, 160].filter((degrees) => degrees !== spec.scoredTarget);
    const [small, guidedAcute, freshAcute] = fromVariant(acuteAngles, spec.variant);
    const [large, guidedObtuse, freshObtuse] = fromVariant(obtuseAngles, spec.variant);
    if (![small, guidedAcute, freshAcute, large, guidedObtuse, freshObtuse].every(Number.isFinite)) return null;
    const choices = [guidedAcute, 90, guidedObtuse];
    const misconceptionAngle = small;
    model = {
      kind: spec.kind, construct: "angle_measure",
      beats: [
        beat("ray", "One ray starts at zero degrees.", { degrees: 0, showMeasure: true }),
        beat("right-angle", "Turn a quarter turn: a right angle is 90°.", { degrees: 90, rightMark: true, showMeasure: true }),
        beat("acute-angle", `A smaller turn is ${small}°: an acute angle.`, { degrees: small, showMeasure: true }),
        beat("obtuse-angle", `A wider turn is ${large}°: an obtuse angle.`, { degrees: large, showMeasure: true }, "90° is the benchmark: smaller turns are acute, wider turns are obtuse."),
      ],
      // The benchmark itself is a fixed fact: every version of this model
      // shows that a right angle is 90°. What varies is the task. As
      // authored it asks for the measure; the parallel version is a
      // transfer in a different representation: unlabelled pictures, so the
      // answer is recognising the square corner, not repeating a number.
      guided: spec.variant
        ? (() => {
          const pictures = task("right-angle-picture", "No measures this time. Which picture shows the square corner of a right angle?",
            choices.map((degrees) => ({ label: `${degrees}`, state: { degrees, rightMark: false, showMeasure: false } })), 1,
            "That picture has the square corner: a quarter turn.", { degrees: 90, rightMark: false, showMeasure: false });
          // Letter the pictures in the order they are shown, after the
          // task's own choice rotation, so the labels carry no measure.
          return { ...pictures, choices: pictures.choices.map((choice, i) => ({ ...choice, label: `Picture ${"ABC"[i]}` })) };
        })()
        : task("right-angle-pick", "Which angle measures 90°?", choices.map((degrees) => ({ label: `${degrees}°`, state: { degrees, rightMark: false, showMeasure: true } })), 1,
          "A right angle measures 90°.", { degrees: 90, rightMark: false, showMeasure: true }),
      misconception: {
        id: "side-length-angle", prompt: "Do longer sides make a bigger angle?", state: { degrees: misconceptionAngle, rayScale: 0.55, overlayScale: 1, showMeasure: true }, claimHolds: false,
        feedbackYes: `The rays are longer, but the opening is still ${misconceptionAngle}°.`,
        feedbackNo: "Right. Angle size is the turn, not the side length.",
        reteach: [beat("same-angle", `These two rays have different lengths but the same ${misconceptionAngle}° opening.`, { degrees: misconceptionAngle, rayScale: 0.55, overlayScale: 1, showMeasure: true })],
        fresh: task("acute-pick", `Is the ${freshAcute}° angle acute?`, [
          { label: "Yes", state: { degrees: freshAcute, rightMark: false, showMeasure: true } },
          { label: "No, it is a right angle", state: { degrees: freshAcute, rightMark: false, showMeasure: true } },
          { label: "No, it is obtuse", state: { degrees: freshAcute, rightMark: false, showMeasure: true } },
        ], 0, `Yes. ${freshAcute}° is acute.`, { degrees: freshAcute, rightMark: false, showMeasure: true }),
      },
    };
    }
  } else if (spec.kind === "balance") {
    const a0 = spec.scored.leftUnits;
    const b0 = spec.scored.rightUnits;
    const xCount = spec.xCount ?? 1;
    if (!Number.isInteger(a0) || !Number.isInteger(b0) || a0 < 0 || a0 > 20 || b0 < a0 || b0 > 40 ||
      !Number.isInteger(xCount) || xCount < 1 || xCount > 3 || (b0 - a0) % xCount !== 0) return null;
    const scoredX = (b0 - a0) / xCount;
    const curated = xCount === 1
      ? [[2, 5], [4, 9], [3, 8], [5, 11], [6, 10], [2, 9], [4, 7], [3, 10], [5, 9], [7, 12]] as const
      : xCount === 2
        ? [[4, 10], [2, 14], [6, 18], [4, 16], [2, 20], [8, 20], [6, 24], [4, 22], [10, 26], [8, 28]] as const
        : [[6, 12], [9, 18], [3, 15], [12, 24], [6, 27], [9, 30], [12, 33], [3, 24], [15, 33], [6, 30]] as const;
    const safePairs = curated.filter(([left, right]) =>
      right - left >= xCount * 2 && (right - left) % xCount === 0 &&
      (right - left) / xCount !== scoredX &&
      !(left === a0 && right === b0));
    const [demo, guidedPair, freshPair] = fromVariant(safePairs, spec.variant);
    if (!demo || !guidedPair || !freshPair) return null;
    const [a, b] = demo;
    const [a2, b2] = guidedPair;
    const [a3, b3] = freshPair;
    const s = (leftUnits: number, rightUnits: number, removedLeft = 0, removedRight = 0, showSolution = false) => ({
      xCount, leftUnits, rightUnits, removedLeft, removedRight, showSolution,
    });
    const tipped = s(a, b, a, 0);
    const rebalanced = s(a, b, a, a);
    const solution = s(a, b, a, a, true);
    const guidedChoices = [
      { label: `${a2} from both sides`, state: s(a2, b2, a2, a2) },
      { label: `${a2} from the left only`, state: s(a2, b2, a2, 0) },
      { label: `${b2} from both sides`, state: s(a2, b2, b2, b2) },
    ];
    const freshChoices = [
      { label: `${a3} from both sides`, state: s(a3, b3, a3, a3) },
      { label: `${a3} from the left only`, state: s(a3, b3, a3, 0) },
      { label: `${b3} from both sides`, state: s(a3, b3, b3, b3) },
    ];
    const equation = (left: number, right: number) => `${formatMathExpression([{ coefficient: xCount, variable: "x" }, { coefficient: left }])} = ${right}`;
    model = {
      kind: spec.kind, construct: "balance_equation",
      beats: [
        beat("level-scale", `The scale is level: ${equation(a, b)}.`, s(a, b)),
        beat("one-side", `Remove ${countPhrase(a, "one")} from the left only. The scale tips — not fair.`, tipped, "One side changed, so the scale is no longer level."),
        beat("both-sides", `Remove ${countPhrase(a, "one")} from both sides to keep it level.`, rebalanced),
        beat("solve-x", `Now x = ${balanceX(solution)}.`, solution),
      ],
      guided: task("balance-remove", `For ${equation(a2, b2)}, how many ones come off each side?`, guidedChoices, 0,
        `Take ${countPhrase(a2, "one")} from both sides to keep the scale level.`, s(a2, b2)),
      misconception: {
        id: "one-side-only", prompt: "Take the ones off one side only and it stays balanced. Is that true?", state: tipped, claimHolds: balanceTilt(tipped) === 0,
        feedbackYes: "The scale tips when only one side changes.", feedbackNo: "Right. Both sides must change equally.",
        reteach: [beat("tipped-scale", "Taking ones from only one side makes the scale tip.", tipped), beat("relevel", "Take the same number from both sides to level it again.", rebalanced)],
        fresh: task("fresh-balance", `For ${equation(a3, b3)}, how many ones come off each side?`, freshChoices, 0,
          `Take ${countPhrase(a3, "one")} from both sides to keep the scale level.`, s(a3, b3)),
      },
    };
  } else if (spec.kind === "coordinate") {
    const forbidden = [spec.point, spec.scoredPoint, ...(spec.givenPoints ?? [])];
    if (forbidden.some((point) => !validCoordinate(point, spec.signed))) return null;
    const max = 10;
    const preferred = spec.signed
      ? [{ x: -3, y: 2 }, { x: 2, y: -4 }, { x: -4, y: -3 }, { x: 5, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 4 }]
      : [{ x: 3, y: 2 }, { x: 2, y: 4 }, { x: 4, y: 3 }, { x: 5, y: 2 }];
    const candidates = [...preferred, ...Array.from({ length: 100 }, (_, i) => ({
      x: (spec.signed ? i % 11 - 5 : i % 8 + 2),
      y: (spec.signed ? Math.floor(i / 11) % 11 - 5 : Math.floor(i / 8) + 2),
    }))]
      .filter((point, index, all) => (spec.signed || (point.x >= 2 && point.y >= 2)) && point.x >= (spec.signed ? -10 : 0) && point.y >= (spec.signed ? -10 : 0) && point.x <= max && point.y <= max &&
        all.findIndex((candidate) => candidate.x === point.x && candidate.y === point.y) === index);
    const forbiddenPoint = (p: { x: number; y: number }) => forbidden.some((q) => p.x === q.x && p.y === q.y);
    const validCandidate = (p: { x: number; y: number }) => p.x !== p.y && !forbiddenPoint(p) && !forbiddenPoint({ x: p.y, y: p.x });
    const ordered = fromVariant(candidates.filter(validCandidate), (spec.variant ?? 0) * 3);
    const point = ordered[0];
    const p2 = ordered.find((p) => !!point && (p.x !== point.x || p.y !== point.y) && (p.x !== point.y || p.y !== point.x));
    const p3 = ordered.find((p) => !!point && !!p2 &&
      [point, p2].every((q) => (p.x !== q.x || p.y !== q.y) && (p.x !== q.y || p.y !== q.x)));
    if (!point || !p2 || !p3) return null;
    const signedMin = spec.signed ? { min: -10 } : {};
    const state = (x: number, y: number, trace = false, label = false) => ({
      ...signedMin, max,
      points: [...(spec.focus === "partition" ? (spec.givenPoints ?? []) : []).map((p) => ({ ...p })), { x, y, ...(label ? { label: true } : {}) }],
      ...(trace ? { trace: { x, y } } : {}),
      ...(spec.polygon ? { polygon: true } : {}),
    });
    const guided = (p: { x: number; y: number }, id: string) => {
      const other = candidates.find((candidate) => validCandidate(candidate) &&
        (candidate.x !== p.x || candidate.y !== p.y) &&
        (candidate.x !== p.y || candidate.y !== p.x) &&
        (candidate.x !== point.x || candidate.y !== point.y) &&
        (candidate.x !== p2.x || candidate.y !== p2.y) &&
        (candidate.x !== p3.x || candidate.y !== p3.y));
      if (!other) return null;
      return task(id, `Which dot is (${p.x}, ${p.y})?`, [
        { label: `(${p.x}, ${p.y})`, state: state(p.x, p.y) },
        { label: `(${p.y}, ${p.x})`, state: state(p.y, p.x) },
        { label: `(${other.x}, ${other.y})`, state: state(other.x, other.y) },
      ], 0, `Across ${p.x}, then up ${p.y}.`, state(p.x, p.y));
    };
    const guidedTask = guided(p2, "plot-coordinate");
    const freshTask = guided(p3, "fresh-coordinate");
    if (!guidedTask || !freshTask) return null;
    model = {
      kind: spec.kind, construct: "coordinate_plot",
      beats: [
        beat("grid", "Here is the coordinate grid.", { ...signedMin, max, points: [] }),
        beat("across", `Move across ${point.x} to x = ${point.x}.`, { ...signedMin, max, points: [], trace: { x: point.x, y: 0 } }),
        beat("up", `Then move up ${point.y} to y = ${point.y}.`, { ...signedMin, max, points: [], trace: { x: point.x, y: point.y } }),
        beat("plot-point", `The point is (${point.x}, ${point.y}).`, state(point.x, point.y, true, true), "Across first, then up."),
      ],
      guided: guidedTask,
      misconception: {
        id: "swap-coordinate", prompt: `Does (${point.y}, ${point.x}) show the same point as (${point.x}, ${point.y})?`, state: state(point.y, point.x), claimHolds: false,
        feedbackYes: "The order matters: across comes first.", feedbackNo: "Right. Across first, then up.",
        reteach: [beat("trace-point", `Trace across ${point.x}, then up ${point.y}.`, { ...signedMin, max, points: [{ x: point.x, y: point.y }], trace: { x: point.x, y: point.y } })],
        fresh: freshTask,
      },
    };
  } else if (spec.kind === "linear_function") {
    if (!validLinearPoints(spec.points) || !validLinearPoints(spec.scoredPoints)) return null;
    const scoredSlope = (spec.scoredPoints[1][1] - spec.scoredPoints[0][1]) / (spec.scoredPoints[1][0] - spec.scoredPoints[0][0]);
    const scoredIntercept = spec.scoredPoints[0][1] - scoredSlope * spec.scoredPoints[0][0];
    const options: [[number, number], [number, number]][] = [];
    for (let x1 = -4; x1 <= 4; x1++) for (let x2 = x1 + 2; x2 <= 4; x2++) {
      for (let y1 = -4; y1 <= 4; y1++) for (let y2 = -4; y2 <= 4; y2++) options.push([[x1, y1], [x2, y2]]);
    }
    const params = (p: [[number, number], [number, number]]) => {
      const slope = (p[1][1] - p[0][1]) / (p[1][0] - p[0][0]);
      return { slope, intercept: p[0][1] - slope * p[0][0] };
    };
    const safe = (p: [[number, number], [number, number]]) => {
      const { slope, intercept } = params(p);
      const run = p[1][0] - p[0][0];
      return run >= 2 && p.every(([x, y]) => x >= -4 && x <= 4 && y >= -4 && y <= 4) &&
        intercept >= -4 && intercept <= 4 && slope !== 0 && Math.abs(slope) !== 1 &&
        slope !== scoredSlope && intercept !== scoredIntercept &&
        (spec.points.flat().some((value) => value < 0) || slope > 0);
    };
    const safeOptions = options.filter(safe);
    const preferredSlopes = [2, -2, 3, 0.5];
    const orderedOptions = fromVariant([
      ...preferredSlopes.flatMap((slope) => safeOptions.filter((p) => params(p).slope === slope)),
      ...safeOptions.filter((p) => !preferredSlopes.includes(params(p).slope)),
    ], (spec.variant ?? 0) * 7);
    const points = orderedOptions[0];
    const demoParams = points ? params(points) : null;
    const guidedPoints = orderedOptions.find((p) => demoParams !== null && params(p).slope !== demoParams.slope && params(p).intercept !== demoParams.intercept);
    const guidedParams = guidedPoints ? params(guidedPoints) : null;
    const freshPoints = orderedOptions.find((p) => demoParams !== null && guidedParams !== null &&
      params(p).slope !== demoParams.slope && params(p).intercept !== demoParams.intercept &&
      params(p).slope !== guidedParams.slope && params(p).intercept !== guidedParams.intercept);
    if (!points || !guidedPoints || !freshPoints) return null;
    const equationState = { points, showRiseRun: true, showSlope: true, showLine: true, showIntercept: true, showEquation: true };
    const slope = slopeLabel(equationState);
    const slopeFor = (p: [[number, number], [number, number]]) => slopeLabel({ points: p });
    const riseRunDistractor = (p: [[number, number], [number, number]]) => {
      const rise = p[1][1] - p[0][1];
      const run = p[1][0] - p[0][0];
      return rise === 0 ? "1" : slopeFor([[0, 0], [rise, run]]);
    };
    const halfSlopeDistractor = (p: [[number, number], [number, number]]) => {
      const rise = p[1][1] - p[0][1];
      const run = p[1][0] - p[0][0];
      return slopeFor([[0, 0], [rise, 2 * run]]);
    };
    const guidedState = { points: guidedPoints, showRiseRun: true };
    const correctSlope = slopeFor(guidedPoints);
    const freshState = { points: freshPoints, showRiseRun: true };
    const freshSlope = slopeFor(freshPoints);
    const distractor = riseRunDistractor(guidedPoints);
    const freshDistractor = riseRunDistractor(freshPoints);
    const guidedHalfSlope = halfSlopeDistractor(guidedPoints);
    const freshHalfSlope = halfSlopeDistractor(freshPoints);
    model = {
      kind: spec.kind, construct: "slope_intercept",
      beats: [
        beat("plot-points", `Plot (${points[0][0]}, ${points[0][1]}) and (${points[1][0]}, ${points[1][1]}).`, { points, showLine: false }),
        beat("rise-run", "Count the rise and the run between the points.", { points, showRiseRun: true }),
        beat("slope", `Slope is rise over run: ${slope}.`, { points, showRiseRun: true, showSlope: true }),
        beat("line", "Draw the straight line through both points.", { points, showLine: true }),
        beat("intercept-equation", `The y-intercept is ${lineIntercept(equationState)}; ${lineEquationLabel(equationState)}.`, equationState),
      ],
      guided: task("slope-pick", `What is the slope through (${guidedPoints[0][0]}, ${guidedPoints[0][1]}) and (${guidedPoints[1][0]}, ${guidedPoints[1][1]})?`, [{ label: correctSlope }, { label: distractor }, { label: guidedHalfSlope }], 0, `Rise over run gives slope ${correctSlope}.`, guidedState),
      misconception: {
        id: "run-over-rise", prompt: "Is slope run divided by rise?", state: guidedState, claimHolds: false,
        feedbackYes: "Slope is rise over run, not run over rise.", feedbackNo: "Right. Rise goes on top.",
        reteach: [beat("rise-over-run", "Compare vertical change (rise) over horizontal change (run).", { points, showRiseRun: true })],
        fresh: task("fresh-slope", `What is the slope through (${freshPoints[0][0]}, ${freshPoints[0][1]}) and (${freshPoints[1][0]}, ${freshPoints[1][1]})?`, [{ label: freshSlope }, { label: freshDistractor }, { label: freshHalfSlope }], 0, `The slope is ${freshSlope}.`, freshState),
      },
    };
  } else if (spec.kind === "count_bond") {
    const { total } = spec;
    const scored = spec.scored;
    if (!Number.isInteger(total) || total < 2 || total > 10 ||
      scored.total !== total || !Number.isInteger(scored.left) || !Number.isInteger(scored.right) ||
      scored.left < 0 || scored.right < 0 || scored.left + scored.right !== total ||
      !Number.isInteger(spec.left) || !Number.isInteger(spec.right) ||
      spec.left < 0 || spec.right < 0 || spec.left + spec.right !== total) return null;
    const splits = Array.from({ length: total + 1 }, (_, left) => left);
    const isScoredSplit = (left: number) =>
      (left === scored.left && total - left === scored.right) ||
      (left === scored.right && total - left === scored.left);
    const safeSplits = splits.filter((left) => !isScoredSplit(left));
    const eligibleSplits = total >= 3 ? safeSplits.filter((value) => value > 0 && value < total) : safeSplits;
    const sibling = eligibleSplits[0];
    const left = eligibleSplits.includes(spec.left) ? spec.left : sibling ?? pickDifferent(eligibleSplits);
    if (left === null) return null;
    const right = total - left;
    const guidedTotal = total < 9 ? total + 1 : total - 1;
    const freshTotal = total < 8 ? total + 2 : total - 2;
    const state = (l: number, r: number, showEquation = false, bondTotal = total) => ({ total: bondTotal, left: l, right: r, showEquation });
    const guidedSplits = Array.from({ length: guidedTotal - 1 }, (_, index) => index + 1);
    const freshSplits = Array.from({ length: freshTotal - 1 }, (_, index) => index + 1);
    const guidedLeft = pickDifferent(guidedSplits, left) ?? 1;
    const freshLeft = pickDifferent(freshSplits, left, guidedLeft) ?? Math.min(freshTotal - 1, 2);
    const guidedRight = guidedTotal - guidedLeft;
    const freshRight = freshTotal - freshLeft;
    const wrongSplits = (l: number, r: number) => l > 0 && r > 0
      ? [{ left: l - 1, right: r }, { left: l, right: r - 1 }]
      : l === 0
        ? [{ left: 0, right: r - 1 }, { left: 0, right: Math.max(0, r - 2) }]
        : [{ left: l - 1, right: 0 }, { left: Math.max(0, l - 2), right: 0 }];
    const choicesFor = (l: number, r: number, bondTotal: number) => {
      const wrong = wrongSplits(l, r);
      if (wrong.length < 2) return null;
      return [
        { label: `${l} and ${r}`, state: state(l, r, false, bondTotal) },
        ...wrong.map((split) => ({ label: `${split.left} and ${split.right}`, state: state(split.left, split.right, false, bondTotal) })),
      ];
    };
    const guidedChoices = choicesFor(guidedLeft, guidedRight, guidedTotal);
    const freshChoices = choicesFor(freshLeft, freshRight, freshTotal);
    if (!guidedChoices || !freshChoices || total < 2) return null;
    const misconceptionState = state(left, Math.max(0, total - left - 1));
    model = {
      kind: spec.kind, construct: "number_bond",
      beats: [
        beat("empty-frame", `The ${total <= 5 ? "five-frame" : "ten-frame"} will hold ${countPhrase(total, "counter")}.`, state(0, 0)),
        beat("first-group", `Put ${countPhrase(left, "counter")} in the first group.`, state(left, 0)),
        beat("count-on", `Add ${countPhrase(right, "more", "more")}. Count on to ${total}.`, state(left, right)),
        beat("bond-equation", `${bondLabel(state(left, right, true))}.`, state(left, right, true)),
      ],
      guided: task("make-total", `Which two parts make ${guidedTotal}?`, guidedChoices, 0, `${guidedLeft} and ${guidedRight} make ${guidedTotal}.`,
        state(guidedLeft, guidedRight, false, guidedTotal)),
      misconception: {
        id: "count-on-one-short", prompt: `They say ${misconceptionState.left} and ${misconceptionState.right} make ${total}. Is that right?`, state: misconceptionState,
        claimHolds: misconceptionState.left + misconceptionState.right === total,
        feedbackYes: "Count the counters again, one at a time.", feedbackNo: "Right. Count on until you reach the total.",
        reteach: [beat("count-on-again", `Start with ${countPhrase(misconceptionState.left, "counter")}; count on each next counter.`, state(misconceptionState.left, misconceptionState.right))],
        fresh: task("fresh-split", `Which two parts make ${freshTotal}?`, freshChoices, 0, `${freshLeft} and ${freshRight} make ${freshTotal}.`,
          state(freshLeft, freshRight, false, freshTotal)),
      },
    };
  } else if (spec.kind === "array") {
    if (![spec.rows, spec.columns, spec.scored.rows, spec.scored.columns].every((n) => Number.isInteger(n) && n >= 1 && n <= 14)) return null;
    const state = (r: number, c: number, filledRows: number, showEquation = false, otherValue = spec.other) => ({
      rows: r, columns: c, filledRows, showEquation,
      ...(spec.focus ? { focus: spec.focus } : {}),
      ...(spec.remainder !== undefined ? { remainder: spec.remainder } : {}),
      ...(otherValue !== undefined ? { other: otherValue } : {}),
      ...(spec.focus === "gcf" ? { target: r * c } : {}),
    });
    const dimensions = Array.from({ length: 169 }, (_, i) => ({ rows: Math.floor(i / 13) + 2, columns: i % 13 + 2 }));
    const scoredProduct = spec.scored.rows * spec.scored.columns;
    const safeDimension = (p: { rows: number; columns: number }) =>
      (p.rows !== spec.scored.rows || p.columns !== spec.scored.columns) &&
      p.rows * p.columns !== scoredProduct &&
      p.rows * p.columns !== p.rows + p.columns;
    const demoPreference = [
      { rows: spec.scored.rows, columns: spec.scored.columns - 1 },
      { rows: spec.scored.rows, columns: spec.scored.columns + 1 },
      { rows: spec.scored.rows - 1, columns: spec.scored.columns },
      { rows: spec.scored.rows + 1, columns: spec.scored.columns },
      { rows: spec.rows, columns: spec.columns },
      ...dimensions,
    ];
    const demo = demoPreference.find((p) => p.rows >= 2 && p.rows <= 14 && p.columns >= 2 && p.columns <= 14 && safeDimension(p));
    const safeDimensions = dimensions.filter(safeDimension);
    const guided = safeDimensions.find((p) => !!demo && (p.rows !== demo.rows || p.columns !== demo.columns));
    const fresh = safeDimensions.find((p) => !!guided && !!demo &&
      (p.rows !== guided.rows || p.columns !== guided.columns) && (p.rows !== demo.rows || p.columns !== demo.columns));
    if (!demo || !guided || !fresh) return null;
    const choicesFor = (target: { rows: number; columns: number }) => {
      const wrong = safeDimensions.filter((p) => p.rows * p.columns !== target.rows * target.columns &&
        (p.rows !== target.rows || p.columns !== target.columns)).slice(0, 2);
      if (wrong.length < 2) return null;
      return [
        { label: `${target.rows} rows of ${target.columns}`, state: state(target.rows, target.columns, target.rows, false) },
        ...wrong.map((p) => ({ label: `${p.rows} rows of ${p.columns}`, state: state(p.rows, p.columns, p.rows, false) })),
      ];
    };
    const guidedState = state(guided.rows, guided.columns, guided.rows);
    const freshOther = spec.focus === "gcf"
      ? Math.min(1000, (spec.other ?? fresh.rows * fresh.columns) + 2)
      : spec.other;
    const freshState = state(fresh.rows, fresh.columns, fresh.rows, false, freshOther);
    const guidedAnswer = arrayAnswer(guidedState);
    const freshAnswer = arrayAnswer(freshState);
    const guidedChoices = numberChoices(guidedAnswer, guidedState);
    const freshChoices = numberChoices(freshAnswer, freshState);
    const demoRows = demo.rows;
    const demoCols = demo.columns;
    const beats = [1, Math.min(2, demoRows), demoRows].filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).map((filled) =>
      beat(`row-${filled}`, `Build the array one row at a time: ${countPhrase(filled, "row")} filled out of ${countPhrase(demoRows, "row")}.`, state(demoRows, demoCols, filled)));
    beats.push(beat("array-equation", `${countPhrase(demoRows, "row")} of ${demoCols} ${demoRows === 1 ? "makes" : "make"} ${demoRows * demoCols}; add ${Array.from({ length: demoRows }, () => demoCols).join(" + ")}.`, state(demoRows, demoCols, demoRows, true)));
    model = {
      kind: spec.kind, construct: "equal_groups_array", beats,
      guided: task("array-two-rows", spec.focus === "divide" || spec.focus === "divide_remainder"
        ? `How many are in each of ${guided.rows} equal rows?`
        : spec.focus === "gcf" ? `What is the greatest common factor of ${guidedState.target} and ${guidedState.other ?? guided.rows + guided.columns}?`
          : `What is ${guided.rows} × ${guided.columns}?`, guidedChoices, 0,
      spec.focus === "divide_remainder"
        ? `${guided.rows * guided.columns + (spec.remainder ?? 0)} divided into ${guided.rows} rows gives ${arrayAnswer(state(guided.rows, guided.columns, guided.rows))} in each row and remainder ${spec.remainder ?? 0}.`
        : spec.focus === "gcf" ? `The greatest common factor of ${guidedState.target} and ${guidedState.other} is ${guidedAnswer}.`
        : `${countPhrase(guided.rows, "row")} of ${guided.columns} makes ${guided.rows * guided.columns}.`,
      guidedState),
      misconception: {
        id: "array-as-addition", prompt: `Are ${countPhrase(demoRows, "row")} of ${demoCols} the same as ${demoRows} + ${demoCols}?`, state: state(demoRows, demoCols, demoRows, false), claimHolds: demoRows * demoCols === demoRows + demoCols,
        feedbackYes: "An array has equal groups, so multiply rows by columns.", feedbackNo: "Right. Rows of equal groups are multiplied.",
        reteach: [beat("build-array", `Count ${demoCols} in each of ${countPhrase(demoRows, "row")}.`, state(demoRows, demoCols, demoRows))],
        fresh: task("fresh-array", spec.focus === "gcf"
          ? `What is the greatest common factor of ${freshState.target} and ${freshState.other}?`
          : `What is ${fresh.rows} × ${fresh.columns}?`, freshChoices, 0,
        spec.focus === "gcf"
          ? `The greatest common factor of ${freshState.target} and ${freshState.other} is ${freshAnswer}.`
          : `${countPhrase(fresh.rows, "row")} of ${fresh.columns} makes ${fresh.rows * fresh.columns}.`, freshState),
      },
    };
  } else return null;
  return teachingSegmentSchema.parse({ ...base(segmentId), model });
}

export function normalizeTeachingAnswerToken(value: string | number): string {
  const text = String(value).normalize("NFKC").replace(/[−–]/g, "-").trim().toLowerCase();
  return text.replace(/,/g, "").replace(/\s+/g, "").replace(/[.!?;:]+$/g, "");
}

function addAnswerValue(tokens: Set<string>, value: unknown): void {
  if (typeof value !== "string" && typeof value !== "number") return;
  const normalized = normalizeTeachingAnswerToken(value);
  if (normalized) tokens.add(normalized);
  if (typeof value === "string") {
    for (const match of value.matchAll(/[-−]?\d+(?:\.\d+)?(?:\/\d+)?/g)) {
      const number = normalizeTeachingAnswerToken(match[0]!);
      if (number) tokens.add(number);
    }
  }
}

function collectNamedAnswerValues(tokens: Set<string>, value: unknown, parent?: string): void {
  if (Array.isArray(value)) {
    for (const item of value) collectNamedAnswerValues(tokens, item, parent);
    return;
  }
  if (!value || typeof value !== "object") {
    if (parent && /^(target|expected|correct)$/i.test(parent)) addAnswerValue(tokens, value);
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (/^(target|expected|correct)$/i.test(key)) {
      const collect = (item: unknown): void => {
        if (Array.isArray(item)) item.forEach(collect);
        else if (item && typeof item === "object") Object.values(item).forEach(collect);
        else addAnswerValue(tokens, item);
      };
      collect(child);
    } else {
      collectNamedAnswerValues(tokens, child, key);
    }
  }
}

/** Correct-answer strings and structured scene targets from scored lesson steps. */
export function scoredAnswerTokens(lesson: Lesson): ReadonlySet<string> {
  const tokens = new Set<string>();
  for (const step of lesson.steps) {
    if (step.stage === "learn" || step.kind === "teach" || /reteach/i.test(step.id) || !isScoredKind(step.kind)) continue;
    for (const choice of step.choices ?? []) {
      if (choice.correct) addAnswerValue(tokens, choice.t);
    }
    if (step.scene?.answer) collectNamedAnswerValues(tokens, step.scene.answer);
  }
  return tokens;
}

function finalAnswerTokens(segment: TeachingSegment): string[] {
  const model = segment.model;
  const answers: (string | number)[] = [];
  const topicAnswer = topicModelAnswer(segment);
  if (topicAnswer !== null) answers.push(topicAnswer);
  if (model.kind !== "fraction_area") {
    const lastIndex = model.beats.length - 1;
    switch (model.kind) {
      case "number_line": answers.push(numberLineLabel(model.beats[lastIndex]!.state)); break;
      case "angle": answers.push(model.beats[lastIndex]!.state.degrees); break;
      case "balance": answers.push(balanceX(model.beats[lastIndex]!.state)); break;
      case "coordinate": {
        const points = model.beats[lastIndex]!.state.points;
        const point = points[points.length - 1];
        if (point) answers.push(`(${point.x}, ${point.y})`, point.x, point.y);
        break;
      }
      case "linear_function": {
        const state = model.beats[lastIndex]!.state;
        answers.push(slopeLabel(state), lineIntercept(state), lineEquationLabel(state));
        break;
      }
      case "count_bond": {
        const state = model.beats[lastIndex]!.state;
        answers.push(state.total, bondLabel(state) ?? "");
        break;
      }
      case "array": {
        const state = model.beats[lastIndex]!.state;
        answers.push(state.rows * state.columns, arrayLabel({ ...state, filledRows: state.rows }) ?? "");
        break;
      }
      default: break;
    }
  }
  return answers.map(normalizeTeachingAnswerToken).filter(Boolean);
}

function segmentConflictsWithAvoid(segment: TeachingSegment, avoid: ReadonlySet<string>): boolean {
  if (!avoid.size) return false;
  const model = segment.model;
  if (model.kind === "fraction_area") {
    const taskTokens = new Set<string>();
    addAnswerValue(taskTokens, model.guided.right);
    if (model.misconception) addAnswerValue(taskTokens, model.misconception.fresh.right);
    return [...taskTokens].some((token) => avoid.has(token)) || finalAnswerTokens(segment).some((token) => avoid.has(token));
  }
  const tasks = [model.guided, ...(model.misconception ? [model.misconception.fresh] : [])];
  return tasks.some((task) => {
    const correct = task.choices[task.correct];
    return !!correct && avoid.has(normalizeTeachingAnswerToken(correct.label));
  }) || finalAnswerTokens(segment).some((token) => avoid.has(token));
}

/**
 * The tokens Nova's answer guard compares with a lesson's scored answers:
 * the correct label of the guided and fresh tasks and the model's final
 * worked values. Exposed for audits and tests; the guard itself is
 * `segmentConflictsWithAvoid`.
 */
export function teachingSegmentAnswerTokens(segment: TeachingSegment): string[] {
  const model = segment.model;
  const tokens = new Set<string>();
  if (model.kind === "fraction_area") {
    addAnswerValue(tokens, model.guided.right);
    if (model.misconception) addAnswerValue(tokens, model.misconception.fresh.right);
  } else {
    for (const task of [model.guided, ...(model.misconception ? [model.misconception.fresh] : [])]) {
      const correct = task.choices[task.correct];
      if (correct) tokens.add(normalizeTeachingAnswerToken(correct.label));
    }
  }
  for (const token of finalAnswerTokens(segment)) tokens.add(token);
  return [...tokens];
}

function perturbSpec(spec: TeachingSpec, attempt: number): TeachingSpec {
  const shift = attempt + 1;
  switch (spec.kind) {
    case "fraction_area":
      return { ...spec, numerator: (spec.numerator + shift) % (spec.denominator + 1) };
    case "number_line":
      return { ...spec, scoredNumerator: (spec.scoredNumerator + shift) % (spec.denominator + 1) };
    case "angle":
      return { ...spec, scoredTarget: ((spec.scoredTarget + shift * 15) % 165) || 30 };
    case "balance":
      return { ...spec, scored: { leftUnits: spec.scored.leftUnits + shift, rightUnits: spec.scored.rightUnits + shift * 2 } };
    case "coordinate":
      return { ...spec, point: { x: spec.point.x + shift, y: spec.point.y + shift }, scoredPoint: { x: spec.scoredPoint.x + shift, y: spec.scoredPoint.y + shift } };
    case "linear_function":
      return { ...spec, points: [[spec.points[0][0], spec.points[0][1] + shift], [spec.points[1][0], spec.points[1][1] + shift]], scoredPoints: [[spec.scoredPoints[0][0], spec.scoredPoints[0][1] + shift], [spec.scoredPoints[1][0], spec.scoredPoints[1][1] + shift]] };
    case "count_bond": {
      const total = spec.total < 10 ? spec.total + shift : Math.max(2, spec.total - shift);
      return { ...spec, total, left: Math.floor(total / 2), right: Math.ceil(total / 2), scored: { total, left: Math.floor(total / 2), right: Math.ceil(total / 2) } };
    }
    case "array":
      return { ...spec, rows: Math.min(14, spec.rows + shift), columns: Math.min(14, spec.columns + shift), scored: { rows: Math.min(14, spec.scored.rows + shift), columns: Math.min(14, spec.scored.columns + shift) } };
    case "count_compare":
      return { ...spec, left: Math.min(12, spec.left + shift), right: Math.min(12, spec.right + shift) };
    case "shape_attributes":
      return { ...spec, shape: (["triangle", "square", "rectangle", "rhombus", "trapezoid", "pentagon", "hexagon", "circle", "cube"] as const)[(shift + ["triangle", "square", "rectangle", "rhombus", "trapezoid", "pentagon", "hexagon", "circle", "cube"].indexOf(spec.shape)) % 9]! };
    case "measurement":
      return { ...spec, value: spec.tool === "clock" ? (spec.value + shift * 17) % 720 : spec.value + shift, ...(spec.other !== undefined ? { other: spec.other + shift } : {}) };
    case "data_display":
      return { ...spec, values: spec.values.map((value) => value + shift), ...(spec.other ? { other: spec.other.map((value) => value + shift) } : {}) };
    case "pattern":
      return { ...spec, start: spec.start + shift };
    case "open_line": {
      const landing = spec.start + spec.jumps.reduce((sum, jump) => sum + jump, 0);
      return { ...spec, start: Math.min(spec.max - (landing - spec.start), spec.start + shift * spec.step) };
    }
    case "place_value":
      return { ...spec, value: Number((spec.value + shift * (spec.value >= 1 ? 1 : 0.01)).toFixed(3)), ...(spec.other !== undefined ? { other: Number((spec.other + shift).toFixed(3)) } : {}) };
    case "tape_diagram":
      return { ...spec, a: spec.a + shift, b: spec.b + shift };
    case "fraction_ops":
      return { ...spec, a: [spec.a[0] + shift, spec.a[1]], ...(spec.b ? { b: [spec.b[0] + shift, spec.b[1]] as [number, number] } : {}) };
    case "area_model":
      return { ...spec, rows: spec.rows + shift, columns: spec.columns + shift, ...(spec.depth !== undefined ? { depth: spec.depth + shift } : {}) };
    case "ratio_table":
    case "expression":
    case "function_family":
    case "probability":
    case "transformation":
    case "solid_figure":
    case "circle_measure":
    case "right_triangle":
    case "proof_steps":
    case "unit_circle":
    case "vector_plane":
    case "matrix_grid":
    case "rate_of_change": {
      const changed = { ...spec } as unknown as Record<string, unknown>;
      for (const key of ["a", "b", "c", "radius", "degrees", "outcomes", "favourable", "x0", "scalar"]) {
        if (typeof changed[key] === "number") changed[key] = (changed[key] as number) + shift;
      }
      for (const key of ["dims", "coeffs", "vertices"]) {
        if (Array.isArray(changed[key])) {
          changed[key] = (changed[key] as unknown[]).map((value) => typeof value === "number"
            ? value + shift
            : Array.isArray(value) ? value.map((part) => typeof part === "number" ? part + shift : part) : value);
        }
      }
      return changed as TeachingSpec;
    }
    case "logic_graph":
    case "finance_ledger":
      return spec;
  }
}

/** How many parallel examples the search may try after the authored one and its two perturbations. */
const PARALLEL_VARIANTS = 12;

/**
 * A parallel worked example for the same relationship: the generator's own
 * safe candidates taken from further down its list (balance, coordinate,
 * linear function, angle), or the same number line cut into a different
 * number of equal parts. Null for kinds that have no parallel form.
 */
function parallelSpec(spec: TeachingSpec, variant: number): TeachingSpec | null {
  switch (spec.kind) {
    case "number_line": {
      const denominators = [6, 8, 3, 5, 10, 12].filter((d) => d !== spec.denominator);
      const denominator = denominators[variant - 1];
      if (!denominator) return null;
      return { ...spec, denominator, scoredNumerator: Math.max(1, Math.min(spec.scoredNumerator, denominator - 1)) };
    }
    case "angle":
      return spec.focus ? null : { ...spec, variant };
    case "balance":
    case "coordinate":
    case "linear_function":
      return { ...spec, variant };
    default:
      return null;
  }
}

/**
 * Generate the model for a spec, avoiding the lesson's scored answers.
 * The search is bounded and deterministic: the authored example, its two
 * numeric perturbations (as before), then up to PARALLEL_VARIANTS parallel
 * examples. The first that shows no scored answer is served; if none does,
 * no model is served.
 */
export function generateTeachingSegment(spec: TeachingSpec, opts: { segmentId: string; avoid?: ReadonlySet<string> }): TeachingSegment | null {
  const avoid = opts.avoid ?? new Set<string>();
  const candidates: (TeachingSpec | null)[] = [spec, perturbSpec(spec, 0), perturbSpec(spec, 1)];
  if (avoid.size) for (let variant = 1; variant <= PARALLEL_VARIANTS; variant++) candidates.push(parallelSpec(spec, variant));
  for (const candidateSpec of candidates) {
    if (!candidateSpec) continue;
    try {
      const segment = candidateSpec.kind === "fraction_area"
        ? generateFraction(candidateSpec, opts.segmentId)
        : generateMathScene(candidateSpec, opts.segmentId);
      if (segment && !segmentConflictsWithAvoid(segment, avoid)) return segment;
    } catch {
      continue;
    }
  }
  return null;
}

function sceneSpec(step: Step): TeachingSpec | null {
  const activity = step.scene?.bandActivity;
  if (!activity) return null;
  const answer = step.scene?.answer;
  if (activity.kind === "fracline") return numberLineSpec(activity.denominator, activity.numerator);
  if (activity.kind === "angle" && answer?.kind === "range" && Number.isInteger(answer.target) && answer.target >= 0 && answer.target <= 360) {
    return { kind: "angle", scoredTarget: answer.target };
  }
  if (activity.kind === "balance") {
    const leftUnits = activity.leftUnits;
    const rightUnits = activity.rightUnits;
    if (Number.isInteger(leftUnits) && Number.isInteger(rightUnits) && leftUnits >= 0 && leftUnits <= 20 && rightUnits >= leftUnits && rightUnits <= 40) {
      return { kind: "balance", scored: { leftUnits, rightUnits } };
    }
    return null;
  }
  if (activity.kind === "coordplot") {
    const scoredPoint = { x: activity.missing[0], y: activity.missing[1] };
    const givenPoints = activity.given.map(([x, y]) => ({ x, y }));
    if (!validCoordinate(scoredPoint) || givenPoints.some((point) => !validCoordinate(point))) return null;
    return { kind: "coordinate", point: scoredPoint, scoredPoint, givenPoints };
  }
  if (activity.kind === "funcgraph" && (!activity.family || activity.family === "linear") && activity.points.length >= 2) {
    const pts = activity.points.slice(0, 2) as [[number, number], [number, number]];
    if (validLinearPoints(pts)) return { kind: "linear_function", points: pts, scoredPoints: pts };
    return null;
  }
  if (activity.kind === "novaMath") {
    const m = activity.model;
    if (m.tool === "count" && m.quantity <= 10) {
      return { kind: "count_bond", total: m.quantity, left: Math.floor(m.quantity / 2), right: Math.ceil(m.quantity / 2), scored: { total: m.quantity, left: Math.floor(m.quantity / 2), right: Math.ceil(m.quantity / 2) } };
    }
    if (m.tool === "bond" && m.total <= 10) {
      return { kind: "count_bond", total: m.total, left: Math.floor(m.total / 2), right: Math.ceil(m.total / 2), scored: { total: m.total, left: Math.floor(m.total / 2), right: Math.ceil(m.total / 2) } };
    }
    if (m.tool === "array" && m.view === "multiply" && m.rows <= 10 && m.columns <= 10) {
      return { kind: "array", rows: m.rows, columns: m.columns, scored: { rows: m.rows, columns: m.columns } };
    }
    if (m.tool === "line" && m.start === 0 && m.end === 1) {
      const partitions = (m.end - m.start) / m.step;
      const hops = (m.from - m.start) / m.step;
      const roundedPartitions = Math.round(partitions);
      const roundedHops = Math.round(hops);
      if (Math.abs(partitions - roundedPartitions) < 1e-8 && Math.abs(hops - roundedHops) < 1e-8) {
        return numberLineSpec(roundedPartitions, roundedHops);
      }
      return null;
    }
    if (m.tool === "fraction" && (m.view === "area" || m.view === "strip")) {
      const fraction = fractionAreaSpec(m.numerator, m.denominator);
      return fraction ? { ...fraction, scoredNumerator: fraction.numerator } : null;
    }
  }
  if (activity.kind === "mathlab") {
    const m = activity.model;
    if (m.mode === "function" && m.family === "linear" && m.points.length >= 2) {
      const pts = m.points.slice(0, 2) as [[number, number], [number, number]];
      if (validLinearPoints(pts)) return { kind: "linear_function", points: pts, scoredPoints: pts };
      return null;
    }
    if (m.mode === "equation" && m.leftCoefficient === 1 && m.rightCoefficient === 0 &&
      Number.isInteger(m.leftConstant) && Number.isInteger(m.rightConstant) && m.leftConstant >= 0 && m.leftConstant <= 20 &&
      m.rightConstant >= m.leftConstant && m.rightConstant <= 40) {
      return { kind: "balance", scored: { leftUnits: m.leftConstant, rightUnits: m.rightConstant } };
    }
  }
  return null;
}

export function deriveTeachingSpec(lesson: Lesson): TeachingSpec | null {
  const candidates = lesson.steps.filter((s) => s.stage === "practice" || s.stage === "guided" || s.stage === "show");
  for (const step of candidates) {
    const fromScene = sceneSpec(step);
    if (fromScene) return fromScene;
  }
  const teach = lesson.steps.find((step) => step.stage === "learn" && step.kind === "teach" && step.visual?.type === "bars");
  if (!teach || teach.visual?.type !== "bars") return null;
  const bars = teach.visual.bars;
  if (bars.length === 1) {
    const bar = bars[0]!;
    return teach.visual.numberline
      ? numberLineSpec(bar.den, bar.fill)
      : fractionAreaSpec(bar.fill, bar.den);
  }
  if (bars.length === 2) {
    const first = fractionAreaSpec(bars[0]!.fill, bars[0]!.den);
    const second = fractionAreaSpec(bars[1]!.fill, bars[1]!.den);
    return first && second ? { ...first, compareTo: { numerator: second.numerator, denominator: second.denominator } } : null;
  }
  return null;
}

/** The teach step an automatic studio may be attached to (one predicate for every tutor). */
function isAttachableTeachStep(step: Step): boolean {
  return (
    step.stage === "learn" &&
    step.kind === "teach" &&
    !step.teaching &&
    !step.teachingModel &&
    !step.id.includes("~reteach") &&
    !/~a\d+(?:-|$)/.test(step.id)
  );
}

/**
 * One domain attach over a lesson. Authored step models (`teachingModel`)
 * are set aside first and restored afterwards, so a tutor's generator never
 * overwrites a step a program already owns.
 */
function runDomainAttach(lesson: Lesson, ctx: TeachingAttachContext): Lesson {
  const domain = TEACHING_DOMAIN_REGISTRY[ctx.tutorSlug];
  const modelSteps = new Map(lesson.steps.filter((step) => step.teachingModel).map((step) => [step.id, step]));
  const attachable = modelSteps.size
    ? { ...lesson, steps: lesson.steps.filter((step) => !step.teachingModel) }
    : lesson;
  let attached: Lesson;
  try {
    attached = domain?.attach?.(attachable, ctx) ?? attachable;
  } catch {
    attached = attachable;
  }
  if (!modelSteps.size) return attached;
  const originalIds = new Set(lesson.steps.map((step) => step.id));
  const attachedById = new Map(attached.steps.map((step) => [step.id, step]));
  const steps = lesson.steps.map((step) => modelSteps.get(step.id) ?? attachedById.get(step.id) ?? step);
  steps.push(...attached.steps.filter((step) => !originalIds.has(step.id)));
  return { ...attached, steps };
}

/** The step an attach call added a segment to, if any. */
function newlyAttachedStep(before: Lesson, after: Lesson): Step | null {
  const had = new Set(before.steps.filter((step) => step.teaching).map((step) => step.id));
  return after.steps.find((step) => step.teaching && !had.has(step.id)) ?? null;
}

/**
 * The curriculum authority's spelling of a graph skill id: dotted lowercase
 * with the hyphenated framework prefix folded in ("executive-function.4.x"
 * → "executive.function.4.x"). Mirrors `normalizeCurriculumSkillId` in
 * @aivo/skill-graphs, which this package cannot import at runtime; a test
 * pins the two together over every registered template id.
 */
export function canonicalTeachingSkillId(id: string): string {
  return id.trim().toLowerCase().replace(/^([a-z0-9]+)-/, "$1.");
}

/** A skill id in the spelling the template declares and in the catalogue's. */
function skillIdSpellings(id: string): string[] {
  const canonical = canonicalTeachingSkillId(id);
  return canonical === id ? [id] : [id, canonical];
}

interface AttachCandidate {
  ctx: TeachingAttachContext;
  reason: Extract<TeachingAttachmentReason, "attached_bound_skill" | "attached_template_hint" | "attached_declared_alternate">;
  modelSkillId: string | null;
  modelSource: Exclude<TeachingModelSource, "authored">;
}

/**
 * The ordered resolutions an automatic attach may try. The bound skill is
 * resolved FIRST and on its own id, so a multi-skill template can neither
 * hand two ids to a resolver that refuses more than one match nor take the
 * first matching row of a skill that is not being served. A target serve may
 * then fall back to the template's own authored hint, and last to another
 * skill the template declares (its prerequisite bridge); a bridge serve gets
 * its bridge model or none. Every fallback is named in the outcome.
 */
function attachCandidates(ctx: TeachingAttachContext): AttachCandidate[] {
  const declared = (ctx.graphSkillIds ?? []).map((id) => id.trim()).filter(Boolean);
  const bound = ctx.boundSkillId?.trim() || declared[0] || null;
  const role = ctx.boundRole ?? "target";
  const base = { tutorSlug: ctx.tutorSlug, templateId: ctx.templateId, ...(bound ? { boundSkillId: bound } : {}), boundRole: role };
  const candidates: AttachCandidate[] = [];
  if (bound) {
    candidates.push({ ctx: { ...base, graphSkillIds: skillIdSpellings(bound) }, reason: "attached_bound_skill", modelSkillId: bound, modelSource: "bound" });
  }
  if (role === "target") {
    if (ctx.skillCode) {
      candidates.push({
        ctx: { ...base, skillCode: ctx.skillCode, graphSkillIds: bound ? skillIdSpellings(bound) : [] },
        reason: "attached_template_hint",
        modelSkillId: bound,
        modelSource: "template_hint",
      });
    }
    for (const other of declared) {
      if (bound && canonicalTeachingSkillId(other) === canonicalTeachingSkillId(bound)) continue;
      candidates.push({ ctx: { ...base, graphSkillIds: skillIdSpellings(other) }, reason: "attached_declared_alternate", modelSkillId: other, modelSource: "declared_alternate" });
    }
  }
  if (candidates.length === 0) {
    candidates.push({ ctx: { ...base, ...(ctx.skillCode ? { skillCode: ctx.skillCode } : {}), graphSkillIds: [] }, reason: "attached_template_hint", modelSkillId: null, modelSource: "template_hint" });
  }
  return candidates;
}

/**
 * Why nothing attached. `answer_collision` is established by evidence, not
 * guessed: the same candidates are re-run against the lesson WITHOUT its
 * scored steps, and a model that appears only then was withheld by the
 * answer guard. The probe's result is discarded; nothing it builds is served.
 */
function refusalReason(lesson: Lesson, ctx: TeachingAttachContext, candidates: AttachCandidate[]): TeachingAttachmentReason {
  const domain = TEACHING_DOMAIN_REGISTRY[ctx.tutorSlug];
  if (!domain?.attach) return "no_teaching_domain";
  if (!lesson.steps.some(isAttachableTeachStep)) return "no_teach_step";
  const unscored: Lesson = { ...lesson, steps: lesson.steps.filter((step) => step.kind === "welcome" || step.stage === "learn") };
  for (const candidate of candidates) {
    if (newlyAttachedStep(unscored, runDomainAttach(unscored, candidate.ctx))) return "answer_collision";
  }
  if (domain.resolveTopic) {
    const mapped = candidates.some((candidate) => {
      const ids = [...(candidate.ctx.graphSkillIds ?? []), ...(candidate.ctx.skillCode ? [candidate.ctx.skillCode] : [])];
      try {
        return ids.length > 0 && domain.resolveTopic!(ids) != null;
      } catch {
        return false;
      }
    });
    if (!mapped) return "mapping_missing";
  }
  return "generator_refused";
}

export interface TeachingAttachmentResult {
  lesson: Lesson;
  outcome: TeachingAttachmentOutcome;
}

/**
 * Attach the tutor's teaching studio to a composed lesson and report what
 * happened (teaching-attachment/v1). Precedence, unchanged:
 *   1. a lesson-level teaching program owns its whole demonstration;
 *   2. an authored segment on a teach step is served as authored;
 *   3. otherwise the tutor's generator attaches a model for the bound skill.
 * The answer guard inside each generator stays in force on every candidate.
 */
export function attachTeachingSegmentsWithOutcome(lesson: Lesson, ctx: TeachingAttachContext): TeachingAttachmentResult {
  const declared = (ctx.graphSkillIds ?? []).map((id) => id.trim()).filter(Boolean);
  const boundSkillId = ctx.boundSkillId?.trim() || declared[0] || null;
  const outcomeBase = {
    version: "teaching-attachment/v1" as const,
    tutorSlug: ctx.tutorSlug,
    templateId: ctx.templateId,
    boundSkillId,
    boundRole: boundSkillId ? (ctx.boundRole ?? "target") : null,
  };
  // teaching-program/v1 owns its complete lesson-level demonstration.
  if (lesson.teaching) {
    const modelStep = lesson.steps.find((step) => step.teachingModel) ?? null;
    return {
      lesson,
      outcome: {
        ...outcomeBase,
        status: "attached",
        reason: "lesson_level_program",
        path: "program",
        stepId: modelStep?.id ?? null,
        domain: null,
        kind: modelStep?.teachingModel?.representation ?? null,
        modelSkillId: null,
        modelSource: "authored",
      },
    };
  }
  if (ctx.tutorSlug === "nova") registerNovaTeachingAttach(attachNovaTeachingSegments);

  const authored = lesson.steps.find((step) => step.stage === "learn" && step.kind === "teach" && (step.teaching || step.teachingModel));
  if (authored && !lesson.steps.some(isAttachableTeachStep)) {
    return {
      lesson,
      outcome: {
        ...outcomeBase,
        status: "attached",
        reason: "authored_step_model",
        path: authored.teaching ? "segment" : "worked_model",
        stepId: authored.id,
        domain: authored.teaching?.domain ?? null,
        kind: authored.teaching ? String((authored.teaching.model as { kind?: unknown }).kind ?? "") || null : authored.teachingModel?.representation ?? null,
        modelSkillId: null,
        modelSource: "authored",
      },
    };
  }

  const candidates = attachCandidates(ctx);
  for (const candidate of candidates) {
    const attached = runDomainAttach(lesson, candidate.ctx);
    const step = newlyAttachedStep(lesson, attached);
    if (!step?.teaching) continue;
    // A generated segment must be a valid, OWNED pair (its wire domain's
    // tutor registers the model). An invalid one is never served: the next
    // candidate is tried, and composition is not failed over it.
    if (!teachingSegmentSchema.safeParse(step.teaching).success) continue;
    return {
      lesson: attached,
      outcome: {
        ...outcomeBase,
        status: "attached",
        reason: candidate.reason,
        path: "segment",
        stepId: step.id,
        domain: step.teaching.domain,
        kind: String((step.teaching.model as { kind?: unknown }).kind ?? "") || null,
        modelSkillId: candidate.modelSkillId,
        modelSource: candidate.modelSource,
      },
    };
  }
  return {
    lesson,
    outcome: {
      ...outcomeBase,
      status: "not_attached",
      reason: refusalReason(lesson, ctx, candidates),
      path: null,
      stepId: null,
      domain: null,
      kind: null,
      modelSkillId: null,
      modelSource: null,
    },
  };
}

export function attachTeachingSegments(lesson: Lesson, ctx: TeachingAttachContext): Lesson {
  return attachTeachingSegmentsWithOutcome(lesson, ctx).lesson;
}

/** Id of the guard-only step that carries server-held answers into a tutor's own answer guard. */
const SERVER_HELD_GUARD_STEP_ID = "~answer-isolation-guard";

export interface TeachingRevalidationInput {
  /** The FINAL lesson: after item binding, cross-domain steps and personalization. */
  lesson: Lesson;
  /** The attach context composition used (same template, same bound skill). */
  ctx: TeachingAttachContext;
  /** What composition attached. */
  prior: TeachingAttachmentOutcome;
  /**
   * Correct answers of scored work that are NOT on the lesson: an approved
   * bank item's key stays in the item bank and is scored server-side. They
   * are compared by each tutor's own guard and are never copied onto the
   * lesson, the outcome or a log.
   */
  serverHeldAnswers?: readonly (string | number)[];
}

export interface TeachingRevalidationResult extends TeachingAttachmentResult {
  /** True when the studio on the final lesson differs from the one composed. */
  changed: boolean;
}

/**
 * Final answer isolation. Composition attaches the studio against the
 * template's own scored steps, but the prepare route can bind an approved
 * bank item and add steps afterwards, so the scored work the learner
 * actually meets can differ from what the generator avoided. This re-runs
 * the SAME attach, through the same tutor guard, against the final lesson
 * plus any server-held answers.
 *
 * Generators are deterministic, so an unchanged scored set reproduces the
 * composed studio exactly (`changed: false`). When the final scored work
 * collides, the generator's next safe variant is served if it has one;
 * otherwise the lesson is served without the studio and the outcome says
 * `answer_collision`. An authored segment or lesson-level program is
 * validated where it is authored and is returned untouched.
 */
export function revalidateTeachingAttachment(input: TeachingRevalidationInput): TeachingRevalidationResult {
  const { lesson, ctx, prior } = input;
  if (prior.status !== "attached" || prior.path !== "segment" || prior.modelSource === "authored" || !prior.stepId) {
    return { lesson, outcome: prior, changed: false };
  }
  const index = lesson.steps.findIndex((step) => step.id === prior.stepId);
  const composedSegment = index >= 0 ? lesson.steps[index]!.teaching : undefined;
  if (!composedSegment) return { lesson, outcome: prior, changed: false };

  const bare: Lesson = {
    ...lesson,
    steps: lesson.steps.map((step, i) => {
      if (i !== index) return step;
      const { teaching: _removed, ...rest } = step;
      return rest;
    }),
  };
  const held = [...new Set((input.serverHeldAnswers ?? []).map((value) => String(value).trim()).filter(Boolean))];
  const guard: Lesson = held.length
    ? {
        ...bare,
        steps: [
          ...bare.steps,
          {
            id: SERVER_HELD_GUARD_STEP_ID,
            stage: "practice",
            kind: "mcq",
            prompt: "",
            hints: [],
            choices: held.map((t) => ({ t, correct: true })),
          },
        ],
      }
    : bare;

  const rerun = attachTeachingSegmentsWithOutcome(guard, ctx);
  const rerunStep = rerun.outcome.status === "attached" && rerun.outcome.stepId
    ? rerun.lesson.steps.find((step) => step.id === rerun.outcome.stepId)
    : undefined;
  if (!rerunStep?.teaching || rerunStep.id !== prior.stepId) {
    return {
      lesson: bare,
      outcome: rerun.outcome.status === "attached"
        ? { ...rerun.outcome, status: "not_attached", reason: "generator_refused", path: null, stepId: null, domain: null, kind: null, modelSkillId: null, modelSource: null }
        : rerun.outcome,
      changed: true,
    };
  }
  // Compare and serve in the wire shape: composition stores the segment as
  // the lesson schema parsed it, so a raw generator result is parsed the
  // same way before it is compared or put on the lesson.
  const wire = teachingSegmentSchema.safeParse(rerunStep.teaching);
  const composedWire = teachingSegmentSchema.safeParse(composedSegment);
  if (!wire.success) {
    return {
      lesson: bare,
      outcome: { ...rerun.outcome, status: "not_attached", reason: "generator_refused", path: null, stepId: null, domain: null, kind: null, modelSkillId: null, modelSource: null },
      changed: true,
    };
  }
  if (prior.copyVariant) {
    // The composed studio carries a lower-reading-load copy variant: the
    // generator's model with plainer words, kept because the lesson with the
    // generator's own words read above this learner's reading demand. The
    // re-run produces the generator's words again, so the same variant is
    // laid over it before the two are compared. Only an exact reproduction
    // is served. If the final scored work moved the generator to another
    // example, the variant no longer restates it, and the other example's
    // own words were never measured for this learner: the studio is
    // withheld for its reading demand, not served unmeasured.
    const variant = studioCopyVariantByRef(prior.copyVariant);
    const applied = variant ? applyStudioCopyVariant(wire.data, variant) : null;
    const served = variant && applied?.ok && checkStudioCopy(wire.data, applied.segment, variant.requiredTerms).ok
      ? teachingSegmentSchema.safeParse(applied.segment)
      : null;
    if (served?.success && composedWire.success && JSON.stringify(served.data) === JSON.stringify(composedWire.data)) {
      return { lesson, outcome: prior, changed: false };
    }
    return {
      lesson: bare,
      outcome: { ...rerun.outcome, status: "not_attached", reason: "reading_demand_exceeded", path: null, stepId: null, domain: null, kind: null, modelSkillId: null, modelSource: null, copyVariant: null },
      changed: true,
    };
  }
  const changed = !composedWire.success || JSON.stringify(wire.data) !== JSON.stringify(composedWire.data);
  if (!changed) return { lesson, outcome: prior, changed: false };
  return {
    lesson: { ...lesson, steps: lesson.steps.map((step, i) => (i === index ? { ...step, teaching: wire.data } : step)) },
    outcome: rerun.outcome,
    changed: true,
  };
}

export function attachNovaTeachingSegments(lesson: Lesson, ctx: TeachingAttachContext): Lesson {
  if (ctx.tutorSlug !== "nova") return lesson;
  const index = lesson.steps.findIndex((s) =>
    s.stage === "learn" &&
    s.kind === "teach" &&
    !s.teaching &&
    !s.teachingModel &&
    !s.id.includes("~reteach") &&
    !/~a\d+(?:-|$)/.test(s.id),
  );
  if (index < 0) return lesson;
  try {
    const spec = deriveTeachingSpec(lesson) ?? (() => {
      const topic = resolveMathTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])]);
      return topic ? topicTeachingSpec(topic) : null;
    })();
    if (!spec) return lesson;
    const step = lesson.steps[index]!;
    const segment = generateTeachingSegment(spec, {
      segmentId: `${ctx.templateId}#${step.id}/auto`.slice(0, 80),
      avoid: scoredAnswerTokens(lesson),
    });
    if (!segment) return lesson;
    const steps = lesson.steps.slice();
    steps[index] = { ...step, teaching: segment };
    return { ...lesson, steps };
  } catch {
    return lesson;
  }
}
