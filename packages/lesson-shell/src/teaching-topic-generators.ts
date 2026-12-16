import { formatCoefficientTerm, formatExactRatio, formatMathExpression, formatMathTextExpression, formatRatioCoefficientTerm, formatSignedTerm as signedTerm } from "./teaching-math-format.js";
import {
  arrayAnswer,
  areaModelClaimHolds,
  areaModelResult,
  angleCombinedMeasure,
  balanceX,
  bondLabel,
  batchTwoClaimHolds,
  batchTwoResult,
  countCompareClaimHolds,
  countCompareCount,
  countCompareLeftover,
  countComparePairs,
  dataDisplayAnswer,
  dataDisplayClaimHolds,
  dataDisplayStats,
  financeLedgerAnswer,
  financeLedgerPaymentCents,
  financeLedgerResult,
  financeLedgerTimeline,
  fractionOperationResult,
  fractionOpsClaimHolds,
  measurementClaimHolds,
  measurementValue,
  lineEquationLabel,
  logicGraphResult,
  numberLineLabel,
  openLineClaimHolds,
  openLineLanding,
  openLineRound,
  patternClaimHolds,
  patternTerms,
  placeValueClaimHolds,
  placeValueNumber,
  placeValueRepeatingDecimal,
  placeValueScientificNotation,
  shapeClaimHolds,
  shapeFacts,
  tapeDiagramClaimHolds,
  tapeDiagramResult,
  teachingSegmentSchema,
  type BatchTwoState,
  type TeachingSegment,
} from "./teaching-segment.js";
import type { TeachingSpec } from "./teaching-generators.js";

type TopicKind = Extract<TeachingSpec, {
  kind:
    | "count_compare"
    | "shape_attributes"
    | "measurement"
    | "data_display"
    | "pattern"
    | "open_line"
    | "place_value"
    | "tape_diagram"
    | "fraction_ops"
    | "area_model"
    | "ratio_table"
    | "expression"
    | "function_family"
    | "probability"
    | "transformation"
    | "solid_figure"
    | "circle_measure"
    | "right_triangle"
    | "proof_steps"
    | "unit_circle"
    | "vector_plane"
    | "matrix_grid"
    | "rate_of_change"
    | "logic_graph"
    | "finance_ledger";
}>["kind"];
type TopicSpec = Extract<TeachingSpec, { kind: TopicKind }>;
type Choice = { label: string; state?: Record<string, unknown> };

const HINTS: Record<TopicKind, [string, string]> = {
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
  ratio_table: ["Keep the same multiplier in both columns.", "Check that the line starts at zero."],
  expression: ["Follow the operation order.", "Write one equal step at a time."],
  function_family: ["Match each input to its output.", "Check the rule and its graph together."],
  probability: ["Count the outcomes that fit.", "Use the whole sample space."],
  transformation: ["Apply the same move to every vertex.", "Check both coordinates of each image point."],
  solid_figure: ["Use the solid's dimensions.", "A cone has one third of a cylinder's volume."],
  circle_measure: ["Use the radius in the circle formula.", "An inscribed angle is half its intercepted arc."],
  right_triangle: ["Name the sides before choosing a rule.", "Keep opposite, adjacent, and hypotenuse straight."],
  proof_steps: ["Match the reason to the statement.", "A theorem must prove this exact step."],
  unit_circle: ["Start at the positive x-axis.", "Cosine is x; sine is y."],
  vector_plane: ["Combine matching coordinates.", "Magnitude uses squares and a square root."],
  matrix_grid: ["Track rows and columns.", "Multiply rows by columns, not matching spots."],
  rate_of_change: ["Compare output change with input change.", "Check whether the function rises or falls."],
  logic_graph: ["Test the claim against the stated cases.", "A counterexample disproves a universal claim."],
  finance_ledger: ["Track each amount in cents.", "Apply each percentage to the stated amount."],
};

function stableHash(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function task(segmentId: string, kind: TopicKind, id: string, prompt: string, choices: Choice[], correct: number, right: string, state?: Record<string, unknown>, hints: [string, string] = HINTS[kind]) {
  const offset = choices.length ? stableHash(`${segmentId}:${id}`) % choices.length : 0;
  const rotated = choices.map((_, index) => choices[(index - offset + choices.length) % choices.length]!);
  return {
    id,
    prompt,
    choices: rotated,
    correct: (correct + offset) % choices.length,
    right,
    hints,
    ...(state ? { state } : {}),
  };
}

function beat(id: string, caption: string, state: Record<string, unknown>, why?: string) {
  return { id, caption, state, ...(why ? { why } : {}) };
}

function segment(segmentId: string, model: Record<string, unknown>): TeachingSegment {
  return teachingSegmentSchema.parse({ version: "teaching-segment/v1", domain: "math", segmentId, model });
}

function nlabel(value: number): string {
  return String(Number(value.toFixed(2)));
}

function amountPhrase(value: number, unit: string): string {
  const singular = Math.abs(value) === 1;
  const noun = unit === "cent" ? (singular ? "cent" : "cents")
    : unit === "centimeter" ? (singular ? "centimeter" : "centimeters")
      : unit === "inch" ? (singular ? "inch" : "inches")
        : unit === "cup" ? (singular ? "cup" : "cups")
          : unit === "block" ? (singular ? "block" : "blocks")
            : `${unit}${singular ? "" : "s"}`;
  return `${nlabel(value)} ${noun}`;
}

function coinPhrase(coins: { denomination: number; count: number }[]): string {
  const names: Record<number, [string, string]> = {
    1: ["penny", "pennies"],
    5: ["nickel", "nickels"],
    10: ["dime", "dimes"],
    25: ["quarter", "quarters"],
  };
  const parts = coins.map(({ denomination, count }) => {
    const [singular, plural] = names[denomination] ?? ["coin", "coins"];
    return `${count} ${count === 1 ? singular : plural}`;
  });
  if (parts.length < 2) return parts[0] ?? "no coins";
  return parts.length === 2 ? `${parts[0]} and ${parts[1]}` : `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}`;
}

function topicValues(values: readonly number[]): string {
  return values.map((value) => {
    if (Math.abs(Number(value.toFixed(2)) - value) < 1e-9) return nlabel(value);
    for (let denominator = 2; denominator <= 16; denominator += 1) {
      const numerator = Math.round(value * denominator);
      if (Math.abs(numerator / denominator - value) < 1e-9) return topicFraction(numerator, denominator);
    }
    return nlabel(value);
  }).join(", ");
}

function scatterPairs(values: readonly number[]): string {
  return Array.from({ length: Math.floor(values.length / 2) }, (_, index) =>
    `(${nlabel(values[index * 2] ?? 0)}, ${nlabel(values[index * 2 + 1] ?? 0)})`,
  ).join(", ");
}

function countPhrase(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function displayMatrix(value: unknown): string {
  return Array.isArray(value) ? JSON.stringify(value) : String(value ?? "[]");
}

function topicFraction(numerator: number, denominator: number): string {
  const divisor = (left: number, right: number): number => right ? divisor(right, left % right) : Math.abs(left);
  const common = divisor(numerator, denominator) || 1;
  return `${numerator / common}/${denominator / common}`;
}

const BATCH_TWO_KINDS = [
  "ratio_table", "expression", "function_family", "probability", "transformation", "solid_figure",
  "circle_measure", "right_triangle", "proof_steps", "unit_circle", "vector_plane", "matrix_grid",
  "rate_of_change", "logic_graph", "finance_ledger",
] as const;
type BatchTwoKind = (typeof BATCH_TWO_KINDS)[number];

function isBatchTwoKind(kind: TopicKind): kind is BatchTwoKind {
  return (BATCH_TWO_KINDS as readonly string[]).includes(kind);
}

const SHORTEST_PATH_TASK_GRAPHS = [
  {
    nodes: ["A", "B", "C", "D", "E"],
    edges: [["A", "B", 1], ["B", "E", 11], ["A", "C", 4], ["C", "D", 2], ["D", "E", 2], ["C", "E", 9]],
  },
  {
    nodes: ["A", "B", "C", "D", "E"],
    edges: [["A", "B", 1], ["B", "E", 12], ["A", "C", 4], ["C", "D", 1], ["D", "E", 1], ["C", "E", 8]],
  },
] as const;

function specialDetail(kind: "logic_graph" | "finance_ledger", focus: string, raw: Record<string, unknown>, variant: number) {
  const values: number[] = [];
  const text: string[] = [];
  const nodes: string[] = [];
  let edges: [string, string, number][] = [];
  if (kind === "logic_graph") {
    if (focus === "venn_sets") values.push((Array.isArray(raw.universe) ? Number(raw.universe[1]) : 12) - variant * 2);
    else if (focus === "conditional") {
      values.push(Number(raw.counterexample ?? 6) + variant * 4);
      text.push(String(raw.p ?? "a number is a multiple of 4"), String(raw.q ?? "it is even"));
    } else if (focus === "truth_table") values.push(variant ? 1 : 0, variant === 0 ? 0 : variant === 1 ? 0 : 1);
    else if (focus === "recursion_trace") values.push(Number(raw.a1 ?? 3) + variant, Number(raw.add ?? 4) + (variant ? -1 : 0), Number(raw.n ?? 5) - variant);
    else if (focus === "shortest_path") {
      const graph = variant === 0
        ? {
          nodes: Array.isArray(raw.nodes) ? raw.nodes.map(String) : ["A", "B", "C", "D", "E"],
          edges: Array.isArray(raw.edges) ? raw.edges : [["A", "B", 2], ["B", "E", 10], ["A", "C", 5], ["C", "D", 1], ["D", "E", 1]],
        }
        : SHORTEST_PATH_TASK_GRAPHS[variant - 1]!;
      nodes.push(...graph.nodes);
      edges = graph.edges.map((edge) => [String(edge[0]), String(edge[1]), Number(edge[2])]);
    } else values.push(Number(raw.testedStart ?? 0), Number(raw.testedThrough ?? 39) - variant, Number(raw.counterexample ?? 40));
  } else if (focus === "make_change") values.push(variant === 0 ? Number(raw.priceCents) : variant === 1 ? 425 : 278, Number(raw.paidCents ?? 500));
  else if (focus === "budget") values.push(variant === 0 ? Number(raw.incomeCents) : variant === 1 ? 8000 : 7500, variant === 0 ? Number(raw.savingsGoalCents) : variant === 1 ? 2500 : 2000, ...(variant === 0 ? raw.expensesCents as number[] : variant === 1 ? [2000, 1150, 1225] : [1800, 1000, 950]));
  else if (focus === "discount_tax") values.push(variant === 0 ? Number(raw.priceCents) : variant === 1 ? 6000 : 8000, variant === 0 ? Number(raw.discountBasisPoints) : variant === 1 ? 1000 : 1500, variant === 0 ? Number(raw.taxBasisPoints) : 500);
  else if (focus === "simple_interest") values.push(variant === 0 ? Number(raw.principalCents) : 80000 + variant * 40000, variant === 0 ? Number(raw.rateBasisPoints) : variant === 1 ? 400 : 300, variant === 0 ? Number(raw.years) : variant === 1 ? 2 : 5);
  else if (focus === "compound_interest") values.push(variant === 0 ? Number(raw.principalCents) : variant === 1 ? 50000 : 80000, variant === 0 ? Number(raw.rateBasisPoints) : variant === 1 ? 400 : 300, variant === 0 ? Number(raw.years) : 2);
  else if (focus === "loan_total") values.push(variant === 0 ? Number(raw.principalCents) : variant === 1 ? 100000 : 250000, variant === 0 ? Number(raw.monthlyRateBasisPoints) : 100, variant === 0 ? Number(raw.payments) : variant === 1 ? 6 : 8);
  else if (focus === "inflation") values.push(variant === 0 ? Number(raw.principalCents) : variant === 1 ? 10000 : 12000, variant === 0 ? Number(raw.rateBasisPoints) : variant === 1 ? 300 : 200, variant === 0 ? Number(raw.years) : variant === 1 ? 2 : 3);
  else {
    values.push(variant === 0 ? Number(raw.lossCents) : variant === 1 ? 100000 : 30000, variant === 0 ? Number(raw.probabilityBasisPoints) : variant === 1 ? 100 : 200, variant === 0 ? Number(raw.premiumCents) : variant === 1 ? 1200 : 700);
    text.push(String(raw.riskPreference ?? "risk_neutral"));
  }
  return { focus, values, text, nodes, edges, flags: [] as boolean[] };
}

function specialAnswer(kind: "logic_graph" | "finance_ledger", details: ReturnType<typeof specialDetail>): string {
  if (kind === "finance_ledger") return moneyCents(financeLedgerResult(details));
  if (details.focus === "conditional") return "No";
  if (details.focus === "truth_table") return logicGraphResult(details) === "true" ? "True" : "False";
  if (details.focus === "pattern_vs_proof") return logicGraphResult(details);
  return logicGraphResult(details);
}

function specialPrompt(kind: "logic_graph" | "finance_ledger", s: ReturnType<typeof specialDetail>): string {
  const [a = 0, b = 0, c = 0] = s.values;
  if (kind === "logic_graph") {
    if (s.focus === "venn_sets") return `From 1 to ${a}, find numbers that are both even and multiples of 3.`;
    if (s.focus === "conditional") return `Is every even number a multiple of 4? Check ${a}.`;
    if (s.focus === "truth_table") return `When p is ${a ? "true" : "false"} and q is ${b ? "true" : "false"}, is p → q true or false?`;
    if (s.focus === "recursion_trace") return `If a₁ = ${a} and each term adds ${b}, what is a${c}?`;
    if (s.focus === "shortest_path") return "Which route from A to E has the lowest total weight?";
    return `Do prime values for n = ${a} through ${b} prove n² + n + 41 is always prime?`;
  }
  if (s.focus === "make_change") return `A purchase costs ${moneyCents(a)} and you pay ${moneyCents(b)}. How much change?`;
  if (s.focus === "budget") return `After ${s.values.slice(2).map(moneyCents).join(", ")} in expenses and saving ${moneyCents(b)}, how much remains from ${moneyCents(a)}?`;
  if (s.focus === "discount_tax") return `What is the total after ${s.values[1]! / 100}% off ${moneyCents(a)}, then ${s.values[2]! / 100}% tax?`;
  if (s.focus === "simple_interest") return `Find simple interest on ${moneyCents(a)} at ${b / 100}% for ${c} years.`;
  if (s.focus === "compound_interest") return `Find the balance on ${moneyCents(a)} at ${b / 100}% compounded yearly for ${c} years.`;
  if (s.focus === "loan_total") return `For ${moneyCents(a)} at ${b / 100}% monthly over ${c} equal payments, what is the total paid?`;
  if (s.focus === "inflation") return `What will ${moneyCents(a)} cost after ${c} years at ${b / 100}% yearly inflation?`;
  return `With ${s.text[0] === "risk_neutral" ? "risk-neutral preferences" : "the stated risk preference"}, compare the expected loss of ${moneyCents(financeLedgerResult(s))} with the ${moneyCents(s.values[2]!)} premium.`;
}

type SpecialState = ReturnType<typeof specialDetail>;
type Route = { path: string[]; cost: number };

function enumerateRoutes(s: SpecialState): Route[] {
  const start = s.nodes[0] ?? "A";
  const goal = s.nodes.at(-1) ?? "E";
  const routes: Route[] = [];
  const visit = (node: string, path: string[], cost: number) => {
    if (node === goal) {
      routes.push({ path, cost });
      return;
    }
    for (const [from, to, weight] of s.edges) {
      const next = from === node ? to : to === node ? from : "";
      if (next && !path.includes(next)) visit(next, [...path, next], cost + weight);
    }
  };
  visit(start, [start], 0);
  return routes.sort((left, right) => left.cost - right.cost || left.path.join("").localeCompare(right.path.join("")));
}

function routeLabel(route: Route): string {
  return `${route.path.join(" → ")} (${route.cost})`;
}

function shortestPathChoices(s: SpecialState): string[] {
  const routes = enumerateRoutes(s);
  const shortest = routes[0];
  const start = s.nodes[0] ?? "A";
  const greedyEdge = s.edges
    .filter(([from, to]) => from === start || to === start)
    .sort((left, right) => left[2] - right[2])[0];
  const greedyNext = greedyEdge ? (greedyEdge[0] === start ? greedyEdge[1] : greedyEdge[0]) : undefined;
  const greedy = routes.find((route) => route !== shortest && route.path[1] === greedyNext);
  const alternative = routes.find((route) => route !== shortest && route !== greedy);
  if (!shortest || !greedy || !alternative) {
    throw new Error("Shortest-path task graph must provide an optimal route, a greedy distractor, and another route");
  }
  return [shortest, greedy, alternative].map(routeLabel);
}

function setValues(through: number, predicate: (value: number) => boolean): number[] {
  return Array.from({ length: through }, (_, index) => index + 1).filter(predicate);
}

function setLabel(values: number[]): string {
  return `{${values.join(", ")}}`;
}

function specialWorkedExplanation(kind: "logic_graph" | "finance_ledger", s: SpecialState): string {
  const [a = 0, b = 0, c = 0] = s.values;
  if (kind === "logic_graph") {
    if (s.focus === "venn_sets") {
      const even = setValues(a, (value) => value % 2 === 0);
      const multiples = setValues(a, (value) => value % 3 === 0);
      const common = even.filter((value) => multiples.includes(value));
      return `A = ${setLabel(even)} and B = ${setLabel(multiples)}; A ∩ B = ${logicGraphResult(s)}, so |A ∪ B| = ${even.length} + ${multiples.length} − ${common.length} = ${even.length + multiples.length - common.length}.`;
    }
    if (s.focus === "conditional") return `${a} is even, but ${a} is not divisible by 4, so the converse is false.`;
    if (s.focus === "truth_table") {
      const result = logicGraphResult(s) === "true" ? "true" : "false";
      return `With p ${a ? "true" : "false"} and q ${b ? "true" : "false"}, p → q is ${result}; implication is false only for true → false.`;
    }
    if (s.focus === "recursion_trace") return `a${c} = ${a} + (${c} − 1) × ${b} = ${logicGraphResult(s)}.`;
    if (s.focus === "shortest_path") return `${enumerateRoutes(s).map(routeLabel).join("; ")}. The least total is ${logicGraphResult(s)}.`;
    const counterexample = s.values[2] ?? 40;
    return `At n = ${counterexample}, n² + n + 41 = ${counterexample * counterexample + counterexample + 41} = 41², so it is composite.`;
  }
  if (s.focus === "make_change") {
    const nextDollar = Math.floor(a / 100) * 100 + 100;
    return `Count up from ${moneyCents(a)}: ${moneyCents(nextDollar - a)} to ${moneyCents(nextDollar)}, then ${moneyCents(b - nextDollar)} to ${moneyCents(b)}; the change is ${moneyCents(financeLedgerResult(s))}.`;
  }
  if (s.focus === "budget") {
    const expenses = s.values.slice(2);
    const sum = expenses.reduce((total, value) => total + value, 0);
    return `Expenses total ${expenses.map(moneyCents).join(" + ")} = ${moneyCents(sum)}; ${moneyCents(a)} − ${moneyCents(sum)} − ${moneyCents(b)} savings = ${moneyCents(financeLedgerResult(s))} left.`;
  }
  if (s.focus === "discount_tax") {
    const discount = Math.round(a * b / 10000);
    const discounted = a - discount;
    const tax = Math.round(discounted * c / 10000);
    return `${b / 100}% of ${moneyCents(a)} is ${moneyCents(discount)}; the reduced price is ${moneyCents(discounted)}. Tax is ${moneyCents(tax)}, so the total is ${moneyCents(financeLedgerResult(s))}.`;
  }
  if (s.focus === "simple_interest") return `I = P × r × t = ${moneyCents(a)} × ${b / 100}% × ${c} = ${moneyCents(financeLedgerResult(s))} simple interest.`;
  if (s.focus === "compound_interest") {
    const balances = financeLedgerTimeline(s).map((point) => `year ${point.period}: ${moneyCents(point.balanceCents)}`);
    return `Compound each year's balance at ${b / 100}%: ${balances.join("; ")}.`;
  }
  if (s.focus === "loan_total") {
    const payment = financeLedgerPaymentCents(a, b, c);
    return `${moneyCents(a)} at ${b / 100}% monthly gives a payment of ${moneyCents(payment)}; ${moneyCents(payment)} × ${c} = ${moneyCents(financeLedgerResult(s))}.`;
  }
  if (s.focus === "inflation") {
    return `Apply ${b / 100}% each year: ${financeLedgerTimeline(s).map((point) => `year ${point.period} ${moneyCents(point.balanceCents)}`).join(" → ")}.`;
  }
  return `${moneyCents(a)} × ${b / 100}% = ${moneyCents(financeLedgerResult(s))} expected loss, compared with the ${moneyCents(s.values[2] ?? 0)} premium.`;
}

function specialRight(kind: "logic_graph" | "finance_ledger", s: SpecialState): string {
  if (kind === "finance_ledger") return financeLedgerAnswer(s);
  if (s.focus === "venn_sets") return `A ∩ B = ${logicGraphResult(s)}.`;
  if (s.focus === "conditional") return `No. ${logicGraphResult(s)}`;
  if (s.focus === "truth_table") return `p → q is ${logicGraphResult(s)}.`;
  if (s.focus === "recursion_trace") return `a${s.values[2]} = ${logicGraphResult(s)}.`;
  if (s.focus === "shortest_path") return `Shortest route: ${logicGraphResult(s)}.`;
  return logicGraphResult(s);
}

function specialStrategy(kind: "logic_graph" | "finance_ledger", s: SpecialState): string {
  if (kind === "logic_graph") {
    if (s.focus === "venn_sets") return "An even number is divisible by 2; a multiple of 3 is divisible by 3; the overlap must pass both tests.";
    if (s.focus === "conditional") return "A conditional and its converse are different statements; test the converse with an even number not divisible by 4.";
    if (s.focus === "truth_table") return "For implication, only true → false makes the statement false.";
    if (s.focus === "recursion_trace") return "From a₁ to aₙ there are n − 1 additions, not n.";
    if (s.focus === "shortest_path") return "Compare complete route totals; the smallest first edge does not guarantee the least total.";
    return "A finite list of prime values cannot prove a claim for every integer; one counterexample disproves it.";
  }
  if (s.focus === "make_change") return "Regroup one dollar as 100 cents, or count up from the price to the amount paid.";
  if (s.focus === "budget") return "Add every expense first, then subtract that total and the savings goal from income.";
  if (s.focus === "discount_tax") return "Take the discount first, then calculate tax on the reduced price.";
  if (s.focus === "simple_interest") return "Simple interest uses the original principal for every year: I = P × r × t.";
  if (s.focus === "compound_interest") return "Compound interest applies the rate to each new balance, including earlier interest.";
  if (s.focus === "loan_total") return "Find the fixed monthly payment from the amortized balance, then multiply by the number of payments.";
  if (s.focus === "inflation") return "Inflation compounds: each year's percentage applies to that year's current price.";
  return "Compare expected loss with the premium; risk preference determines whether certainty is worth the extra cost.";
}

function specialHints(kind: "logic_graph" | "finance_ledger", s: SpecialState): [string, string] {
  const [a = 0, b = 0, c = 0] = s.values;
  if (kind === "logic_graph") {
    if (s.focus === "venn_sets") return ["List the even values and the multiples of 3 separately.", "Keep only values that pass both divisibility tests."];
    if (s.focus === "conditional") return [`Check whether ${a} is divisible by 4.`, "A counterexample to the converse must be even but not a multiple of 4."];
    if (s.focus === "truth_table") return ["Find the one implication row that is false.", "A false premise makes the implication true."];
    if (s.focus === "recursion_trace") return [`Count the additions from a₁ to a${c}.`, `There are ${c - 1} additions after the first term.`];
    if (s.focus === "shortest_path") return ["Add all edge weights along each complete route.", "Compare the greedy route total with the other route totals."];
    return ["Check the stated values n = 0 through 39.", `Test n = ${s.values[2] ?? 40} in the expression.`];
  }
  if (s.focus === "make_change") return [`Regroup ${moneyCents(Math.floor(a / 100) * 100 + 100)} as 100 cents before subtracting.`, `Count up from ${moneyCents(a)} to ${moneyCents(b)}.`];
  if (s.focus === "budget") return [`Add the expenses ${s.values.slice(2).map(moneyCents).join(", ")}.`, `Subtract the ${moneyCents(b)} savings goal after expenses.`];
  if (s.focus === "discount_tax") return [`Find ${b / 100}% of ${moneyCents(a)}, then subtract it.`, `Apply ${c / 100}% tax to the reduced price.`];
  if (s.focus === "simple_interest") return [`Convert ${b / 100}% to ${b / 10000}.`, `Multiply the principal by the rate for all ${c} years.`];
  if (s.focus === "compound_interest") return [`Find the balance after year 1.`, `Apply ${b / 100}% again to each new balance for ${c} years.`];
  if (s.focus === "loan_total") return [`Calculate one fixed payment for ${c} months.`, `Multiply that monthly payment by all ${c} payments.`];
  if (s.focus === "inflation") return [`Increase ${moneyCents(a)} by ${b / 100}% for year 1.`, `Apply ${b / 100}% to the new price for ${c} years.`];
  return [`Multiply the ${moneyCents(a)} loss by the ${b / 100}% chance.`, `Compare the ${moneyCents(financeLedgerResult(s))} expected loss with the ${moneyCents(s.values[2] ?? 0)} premium.`];
}

function specialMisconception(kind: "logic_graph" | "finance_ledger", s: SpecialState): { prompt: string; feedbackYes: string; feedbackNo: string } {
  const [a = 0, b = 0, c = 0] = s.values;
  let prompt: string;
  if (kind === "logic_graph") {
    if (s.focus === "venn_sets") prompt = `Sam says |A ∪ B| = 6 + 4 = 10 for the 6 even numbers and 4 multiples of 3 from 1 to ${a}. Is he right?`;
    else if (s.focus === "conditional") prompt = `Mia says every even number is a multiple of 4. Is she right? Test ${a}.`;
    else if (s.focus === "truth_table") prompt = "Sam says p → q is false when p = F and q = F. Is he right?";
    else if (s.focus === "recursion_trace") prompt = `Sam says a${c} = ${a} + ${c} × ${b} = ${a + c * b}. Is he right?`;
    else if (s.focus === "shortest_path") {
      const routes = enumerateRoutes(s);
      const greedy = routes.find((route) => route.path[1] === "B");
      const shortest = routes[0];
      prompt = `Sam says ${greedy ? routeLabel(greedy) : "the route starting with the smallest edge"} is shortest because its first edge is smallest. Is he right?`;
      if (shortest) prompt += ` Compare it with ${routeLabel(shortest)}.`;
    } else {
      const counterexample = s.values[2] ?? 40;
      const result = counterexample * counterexample + counterexample + 41;
      prompt = `Checking n = 0 through 39 proves n² + n + 41 is always prime. Is that enough? At n = ${counterexample}, the value is ${result}.`;
    }
  } else if (s.focus === "make_change") {
    prompt = `Sam pays ${moneyCents(b)} for an item costing ${moneyCents(a)} and says that subtracting without regrouping gives $2.40 change. Is he right?`;
  } else if (s.focus === "budget") {
    const expenses = s.values.slice(2);
    const total = expenses.reduce((sum, value) => sum + value, 0);
    prompt = `Maya spends ${expenses.map(moneyCents).join(" + ")} = ${moneyCents(total)} from ${moneyCents(a)} and says ${moneyCents(a - total)} is left after saving ${moneyCents(b)}. Is she right?`;
  } else if (s.focus === "discount_tax") {
    const price = moneyCents(a);
    const discount = Math.round(a * b / 10000);
    const reduced = a - discount;
    const tax = Math.round(reduced * c / 10000);
    const combinedRate = 10000 - b + c;
    const mistaken = Math.round(a * combinedRate / 10000);
    prompt = `Sam says ${b / 100}% off ${price}, then ${c / 100}% tax, is just ${b / 100 - c / 100}% off, for ${moneyCents(mistaken)}. Is he right?`;
    prompt += ` The steps give ${moneyCents(reduced)} + ${moneyCents(tax)} tax.`;
  } else if (s.focus === "simple_interest") {
    const compoundTotal = financeLedgerResult({ ...s, focus: "compound_interest" });
    prompt = `Sam says simple interest on ${moneyCents(a)} at ${b / 100}% for ${c} years is ${moneyCents(compoundTotal - a)} because interest earns interest. Is he right?`;
  } else if (s.focus === "compound_interest") {
    const simpleTotal = a + financeLedgerResult({ ...s, focus: "simple_interest" });
    prompt = `Sam says the balance on ${moneyCents(a)} at ${b / 100}% compounded for ${c} years equals the simple-interest balance ${moneyCents(simpleTotal)}. Is he right?`;
  } else if (s.focus === "loan_total") {
    prompt = `Sam says ${c} monthly payments on ${moneyCents(a)} at ${b / 100}% monthly total only ${moneyCents(a)}. Is he right?`;
  } else if (s.focus === "inflation") {
    const oneYear = Math.round(a * (10000 + b) / 10000);
    prompt = `After ${c} years of ${b / 100}% inflation, Sam says ${moneyCents(a)} costs only ${moneyCents(oneYear)} because he added one year's inflation once. Is he right?`;
  } else {
    const expectedLoss = financeLedgerResult(s);
    prompt = `With risk-neutral preferences, Sam says the ${moneyCents(s.values[2] ?? 0)} premium is always a good deal even though the expected loss is ${moneyCents(expectedLoss)}. Is he right?`;
  }
  const explanation = specialWorkedExplanation(kind, s);
  const feedback = kind === "finance_ledger" && s.focus === "discount_tax"
    ? `25% off ${moneyCents(a)} is ${moneyCents(a - Math.round(a * b / 10000))}; 8% tax adds ${moneyCents(Math.round((a - Math.round(a * b / 10000)) * c / 10000))}, so the total is ${moneyCents(financeLedgerResult(s))}, not 17% off (${moneyCents(Math.round(a * (10000 - b + c) / 10000))}). Reversing the order gives the same total.`
    : kind === "finance_ledger" && s.focus === "insurance_ev"
      ? `Expected loss is ${moneyCents(financeLedgerResult(s))} versus the ${moneyCents(s.values[2] ?? 0)} premium. A risk-neutral buyer declines; a risk-averse buyer may pay for certainty.`
      : explanation;
  return {
    prompt,
    feedbackYes: `No. ${feedback}`,
    feedbackNo: `Correct. ${feedback}`,
  };
}

function moneyCents(cents: number): string {
  const amount = Math.abs(Math.trunc(cents));
  return `${cents < 0 ? "−" : ""}$${Math.floor(amount / 100).toLocaleString("en-US")}.${String(amount % 100).padStart(2, "0")}`;
}

function generateSpecialMathScene(spec: TopicSpec, segmentId: string): TeachingSegment {
  const kind = spec.kind as "logic_graph" | "finance_ledger";
  const raw = spec as Record<string, unknown>;
  const focus = String(raw.focus);
  const details = (variant: number, claim?: string) => ({ ...specialDetail(kind, focus, raw, variant), ...(claim ? { claim } : {}) });
  const modelState = (variant: number, showAnswer: boolean, claim?: string) => ({
    focus, showAnswer, claim: claim ?? "model",
    ...(showAnswer ? { answer: specialAnswer(kind, details(variant)) } : {}),
    ...(kind === "logic_graph" ? { logic: details(variant, claim) } : { finance: details(variant, claim) }),
  });
  const demo = details(0);
  const guided = details(1);
  const fresh = details(2);
  const choices = (d: ReturnType<typeof specialDetail>, correct: string) => {
    let distractors: string[];
    if (kind === "finance_ledger") {
      const [a = 0, b = 0, c = 0] = d.values;
      const round = (numerator: number, denominator: number) => Math.floor((numerator * 2 + denominator) / (denominator * 2));
      let wrong: number[];
      if (d.focus === "make_change") wrong = [b - Math.floor(a / 100) * 100, b - Math.ceil(a / 100) * 100];
      else if (d.focus === "budget") {
        const expenses = d.values.slice(2);
        const remaining = financeLedgerResult(d);
        wrong = [remaining + b, remaining + Math.max(...expenses)];
      } else if (d.focus === "discount_tax") {
        const discount = round(a * b, 10000);
        const discounted = a - discount;
        const noNetting = round(a * (10000 - b + c), 10000);
        const taxOnDiscount = discounted - round(discount * c, 10000);
        wrong = [noNetting, taxOnDiscount];
      } else if (d.focus === "simple_interest") {
        const oneYear = round(a * b, 10000);
        wrong = [oneYear, oneYear * (c + 1)];
      } else if (d.focus === "compound_interest") {
        wrong = [a + financeLedgerResult({ ...d, focus: "simple_interest" }), a];
      } else if (d.focus === "loan_total") {
        const payment = financeLedgerPaymentCents(a, b, c);
        const simpleTotal = a + round(a * b * c, 10000);
        wrong = [a, simpleTotal, payment * Math.max(0, c - 1)];
      } else if (d.focus === "inflation") {
        wrong = [a, a + round(a * b, 10000)];
      } else {
        wrong = [d.values[2] ?? 0, a];
      }
      distractors = [...new Set(wrong.filter((value) => value !== financeLedgerResult(d)).map(moneyCents))];
    } else if (d.focus === "shortest_path") {
      distractors = shortestPathChoices(d).slice(1);
    } else if (d.focus === "venn_sets") {
      const [limit = 0] = d.values;
      distractors = [
        setLabel(setValues(limit, (value) => value % 2 === 0 && value % 3 !== 0)),
        setLabel(setValues(limit, (value) => value % 3 === 0)),
      ];
    } else if (d.focus === "conditional") distractors = ["Yes", "Cannot tell"];
    else if (d.focus === "truth_table") distractors = correct === "True" ? ["False", "Not enough information"] : ["True", "Not enough information"];
    else if (d.focus === "recursion_trace") distractors = [String(Number(correct) + d.values[1]!), String(Number(correct) - d.values[1]!)];
    else distractors = ["Yes; the checked cases prove it.", "No; every value is composite."];
    distractors = distractors.filter((label) => label !== correct);
    return [correct, ...distractors].map((label) => ({
      label,
      state: { focus, showAnswer: false, ...(kind === "logic_graph" ? { logic: d } : { finance: d }) },
    }));
  };
  const taskFor = (id: string, variant: number, d: ReturnType<typeof specialDetail>) => {
    const correct = specialAnswer(kind, d);
    return task(segmentId, kind, id, specialPrompt(kind, d), choices(d, correct), 0,
      specialRight(kind, d),
      { ...modelState(variant, false) },
      specialHints(kind, d));
  };
  const misconceptionCopy = specialMisconception(kind, demo);
  const claimState = modelState(0, false, `${focus.replaceAll("_", "-")}-claim`);
  const claimCheck = batchTwoClaimHolds(kind, claimState as BatchTwoState);
  const strategy = specialStrategy(kind, demo);
  const worked = specialWorkedExplanation(kind, demo);
  const principle = kind === "logic_graph"
    ? "A valid conclusion follows from the rule and all relevant cases, not from a convenient example."
    : "Track each amount in cents and apply each rate to the balance named by the situation.";
  const generalisation = kind === "logic_graph"
    ? "For a new logic problem, state the rule, test its cases, and distinguish evidence from proof."
    : "For any money decision, identify the starting amount, each change, and the order in which changes apply.";
  return segment(segmentId, {
    kind, construct: focus,
    beats: [
      beat("model", specialPrompt(kind, demo), modelState(0, false), strategy),
      beat("result", worked, modelState(0, true), principle),
      beat("generalisation", generalisation, modelState(0, false)),
    ],
    guided: taskFor("guided", 1, guided),
    misconception: {
      id: "check-the-claim", prompt: misconceptionCopy.prompt, claimHolds: claimCheck,
      state: claimState,
      feedbackYes: misconceptionCopy.feedbackYes,
      feedbackNo: misconceptionCopy.feedbackNo,
      reteach: [beat("reteach", worked, modelState(0, true), strategy)],
      fresh: taskFor("fresh", 2, fresh),
    },
  });
}

function generateBatchTwoMathScene(spec: TopicSpec, segmentId: string): TeachingSegment | null {
  if (spec.kind === "logic_graph" || spec.kind === "finance_ledger") return generateSpecialMathScene(spec, segmentId);
  if (!isBatchTwoKind(spec.kind)) return null;
  const raw = spec as Record<string, unknown>;
  const hasNegativeInput = /:\s*-\d/.test(JSON.stringify(raw));
  const kind = spec.kind;
  const focus = kind === "proof_steps"
    ? String(raw.theorem ?? "proof")
    : String(raw.focus ?? raw.op ?? raw.view ?? "read");
  const num = (name: string, fallback: number) => typeof raw[name] === "number" ? raw[name] as number : fallback;
  const text = (name: string, fallback = "") => typeof raw[name] === "string" ? raw[name] as string : fallback;
  const tuple = (name: string): number[][] => Array.isArray(raw[name]) ? (raw[name] as unknown[]).flatMap((v) => Array.isArray(v) && v.length >= 2 && v.slice(0, 2).every((n) => typeof n === "number") ? [[v[0] as number, v[1] as number]] : []) : [];
  const dims = Array.isArray(raw.dims) ? raw.dims as number[] : [];
  const sourcePoints = tuple("vertices");
  const transformPoints = (points: number[][], delta: number) => points.map(([x, y]) => {
    const op = text("op");
    if (op === "reflect") return text("axis") === "y" ? [-x - delta, y + delta] : [x + delta, -y - delta];
    if (op === "rotate") {
      const turns = (num("turns", 1) + Math.round(delta)) % 4;
      const rotations = [[x, y], [-y, x], [-x, -y], [y, -x]];
      return rotations[(turns + 4) % 4]!;
    }
    if (op === "dilate") {
      const scaleFactor = num("scale", 1) + delta;
      return [x * scaleFactor, y * scaleFactor];
    }
    return [x + num("dx", 1) + delta, y + num("dy", 1) - delta];
  });
  const stateFor = (delta: number, showAnswer = false, claim?: string): BatchTwoState => {
    let a: BatchTwoState["a"];
    let b: BatchTwoState["b"];
    let c = num("c", 2) + delta;
    let values = Array.isArray(raw.coeffs) ? (raw.coeffs as number[]).slice() : undefined;
    let points: number[][] | undefined;
    let imagePoints: number[][] | undefined;
    let scale: number | undefined;
    let second: number | undefined;
    let xEnd: number | undefined;
    let angleA: number | undefined;
    let angleB: number | undefined;
    let target: number | undefined;
    let pieces: [number, number, number, number][] | undefined;
    let variable: string | undefined;
    let outer: number | undefined;
    let inner: number[] | undefined;
    let rule: "power" | "chain" | undefined;
    let n: number | undefined;
    let r: number | undefined;
    let degree = 1 + delta;
    if (kind === "ratio_table") {
      a = Math.max(1, num("a", 3) + delta);
      b = focus === "convert" ? Math.max(1, num("b", 1)) : Math.max(1, num("b", 5) + delta);
      if (focus === "table") second = 2;
      if (focus === "proportional_graph") points = [[0, 0], [b, a]];
    } else if (kind === "expression") {
      a = num("a", 3) + delta;
      b = Math.max(1, num("b", focus === "difference_squares" ? 3 : 4) +
        (focus === "difference_squares" ? Math.min(delta, 2) : delta));
      variable = text("var") || undefined;
      c = variable ? 0 : num("c", 2) + delta;
    } else if (kind === "function_family") {
      a = num("a", 1) + delta;
      if (Number(a) === 0) a = 1;
      b = focus === "table" || focus === "inequality_region" ? 0 : num("h", 0) + delta;
      c = num("k", 0) + delta;
      second = num("other", num("b", 2)) + delta;
      if (focus === "combine") {
        b = num("b", 2) + delta;
        c = num("k", 2) + delta;
      }
      if (focus === "inequality_region") {
        degree = Math.max(0, delta);
        second = Number(a) * degree + c + 1;
      }
      if (focus === "key_features" && text("family") === "piecewise") {
        second = num("b", 2) + delta;
        if (Array.isArray(raw.pieces)) pieces = (raw.pieces as number[][]).map(([x1, y1, x2, y2]) => [x1 + delta, y1 + delta, x2 + delta, y2 + delta]);
      }
      if (focus === "table") second = 1 + delta;
      if (focus === "growth" && Number(second) <= 1) second = 2;
      if (focus === "growth") {
        b = 0;
        c = 0;
        second = num("b", 2);
        degree = 3 + (delta > 0 ? 1 : 0);
      }
      if (focus === "stretch" && Number(second) === 0) second = 1;
      if (focus === "intersection" && text("family") === "exponential") {
        second = Math.max(1.1, num("b", 2) + delta * 0.1);
      }
      if (focus === "system") {
        b = num("b", -1) + delta;
        second = num("other", 5) + delta;
      }
    } else if (kind === "probability") {
      if (text("view") === "counting") {
        n = num("n", 5) + delta;
        r = num("r", 2);
        a = n;
        b = r;
      } else {
        a = Math.max(2, num("outcomes", 6) + delta);
        b = Math.max(1, Math.min(Number(a), num("favourable", 2) + delta));
      }
      second = Math.max(1, num("second", 2) + delta);
      if (text("view") === "venn") c = num("overlap", 2) + delta;
      if (text("view") === "expected_value") {
        a = Math.max(2, num("outcomes", 6));
        values = Array.from({ length: Number(a) }, (_, index) => index + 1 + delta);
      } else if (text("view") === "simulation") {
        const trials = 8 + delta * 2;
        const seed = num("outcomes", 6) + delta;
        n = trials;
        values = Array.from({ length: trials }, (_, i) => ((i * 7 + seed * 3) % Number(a) < Number(b) ? 1 : 0));
      }
    } else if (kind === "transformation") {
      points = sourcePoints.map(([x, y]) => [x + delta, y + delta]);
      imagePoints = transformPoints(points, delta);
      a = num("scale", 1) + delta;
      b = num("dx", 0) + delta;
      c = num("dy", 0) - delta;
      scale = num("scale", 1) + delta;
    } else if (kind === "solid_figure") {
      values = dims.length ? dims.map((value) => Math.max(1, value + delta)) : [3 + delta, 2 + delta, 4 + delta];
      [a, b] = values;
      c = values[2] ?? 1;
    } else if (kind === "circle_measure") {
      a = Math.max(1, num("radius", 3) + delta);
      b = focus === "equation" ? num("centerX", 0) + delta : focus === "similar" ? num("other", 3) + delta : num("degrees", 90) + delta;
      c = focus === "equation" ? num("centerY", 0) - delta : num("center", 0) + delta;
      if (focus === "similar") second = num("other", 3) + delta;
    } else if (kind === "right_triangle") {
      if (focus === "trig_ratio") {
        const triples: [number, number][] = [[3, 4], [5, 12], [8, 15]];
        [a, b] = triples[Math.min(2, Math.max(0, delta))]!;
      } else {
        a = Math.max(1, num("a", 3) + delta);
        b = Math.max(1, num("b", 4) + delta);
      }
    } else if (kind === "unit_circle") {
      c = 0;
      const specialAngles = [30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
      const sourceAngle = num("degrees", 45);
      const sourceIndex = specialAngles.indexOf(sourceAngle);
      a = focus === "sum_angles" ? delta > 1 ? 120 : 90 : specialAngles[(Math.max(0, sourceIndex) + delta) % specialAngles.length]!;
      if (focus === "sum_angles") {
        angleA = delta > 1 ? 60 : 45;
        angleB = angleA;
      }
    } else if (kind === "vector_plane") {
      const first = Array.isArray(raw.a) ? raw.a as number[] : [3, 4];
      const other = Array.isArray(raw.b) ? raw.b as number[] : [1, 2];
      a = first.map((v, i) => v + (delta && i === 0 ? delta : 0));
      b = other.map((v, i) => v + (delta && i === 1 ? delta : 0));
      scale = num("scalar", 2) + delta;
    } else if (kind === "matrix_grid") {
      const first = Array.isArray(raw.a) ? raw.a as number[][] : [[1, 2], [3, 4]];
      const other = Array.isArray(raw.b) ? raw.b as number[][] : [[2, 0], [1, 2]];
      a = first.map((row, i) => row.map((v, j) => v + (delta && i === 0 && j === 0 ? delta : 0)));
      b = other;
      scale = num("scalar", 2) + delta;
    } else if (kind === "proof_steps") {
      const theorem = text("theorem");
      a = theorem === "triangle_sum" ? 50 + delta * 2
        : theorem === "vertical_angles" ? 60 + delta
          : theorem === "construct_perpendicular_bisector" ? 3 + delta
            : theorem === "isosceles_base" ? 50 + delta
              : theorem === "parallelogram_diagonals" ? 4 + delta
                : theorem === "polynomial_identity" ? 2 + delta
                  : theorem === "linear_equation_steps" ? 3 + delta
                    : 3 + delta;
      b = theorem === "triangle_sum" ? 60 + delta
        : theorem === "linear_equation_steps" ? 4 + delta
          : theorem === "pythagorean_area" ? 4 + delta
            : theorem === "polynomial_identity" ? 2 * a
              : 2 + delta;
      if (theorem === "triangle_sum") c = 180 - Number(a) - Number(b);
      if (theorem === "polynomial_identity") second = Number(a) ** 2;
      if (theorem === "linear_equation_steps") values = [Number(a) * 5, Number(a) * 5 + Number(b)];
    } else if (kind === "rate_of_change") {
      values = (Array.isArray(raw.coeffs) ? raw.coeffs as number[] : [1, 0, 0]).slice();
      if (text("view") === "antiderivative" && delta) values[0] = (values[0] ?? 0) + delta;
      if (text("view") === "extrema" && delta) values[1] = (values[1] ?? 0) + delta;
      a = (text("view") === "definite" ? num("a", 0) : num("x0", 1)) + delta;
      b = num("h", num("n", 2)) + delta;
      if (text("view") === "definite") b = num("b", 2) + delta;
      if (text("view") === "secant" || text("view") === "riemann") xEnd = Number(a) + Number(b);
      second = num("n", 4);
      rule = text("rule") === "chain" ? "chain" : "power";
      outer = num("outer", 2);
      inner = Array.isArray(raw.inner) ? (raw.inner as number[]).map((value) => value + (delta ? delta : 0)) : undefined;
    } else {
      a = num("a", 1) + delta;
      b = num("b", 2) + delta;
    }
    if (kind === "function_family" && focus === "compare") {
      if (text("family") === "quadratic") {
        a = num("a", 1) + delta;
        b = num("h", 0) + delta;
        c = num("k", -1) + delta;
        second = num("b", 2) + delta;
        degree = 1;
      } else {
        a = num("a", 2) + delta;
        b = num("k", 1) + delta;
        c = num("b", 3) + delta;
        second = num("h", 0) + delta;
        degree = 2;
      }
    }
    if (kind === "function_family" && focus === "intersection" && text("family") === "quadratic" && Number(a) === 0) {
      a = num("a", 1);
    }
    if (kind === "function_family" && focus === "complex_roots") target = 0;
    if (kind === "expression" && focus === "difference_squares") second = Number(b) ** 2;
    const state: BatchTwoState = {
      focus, a, b, c,
      ...(text("view") ? { view: text("view") } : {}),
      ...(text("op") ? { op: text("op") } : {}),
      ...(text("family") ? { family: text("family") } : {}),
      ...(text("shape") ? { shape: text("shape") } : {}),
      ...(text("theorem") ? { theorem: text("theorem") } : {}),
      ...(text("axis") === "x" || text("axis") === "y" ? { axis: text("axis") as "x" | "y" } : {}),
      ...(text("unit") ? { unit: text("unit") } : {}),
      ...(kind === "ratio_table" && focus === "unit_rate"
        ? { quantityLabels: ["miles", "hours"] as [string, string] }
        : {}),
      ...(kind === "probability" && focus === "two_way"
        ? { tableCounts: [Number(b), Math.max(0, Number(second) - Number(b)), null, null] as [number, number, null, null] }
        : {}),
      ...(kind === "proof_steps" ? {
        proofSteps: (() => {
          const theorem = text("theorem");
          if (theorem === "triangle_sum") return [
            { statement: `∠A = ${a}°`, reason: "Given" },
            { statement: `∠B = ${b}°`, reason: "Given" },
            { statement: `∠C = ${c}°`, reason: `180° − ${a}° − ${b}° (triangle angle-sum theorem)` },
          ];
          if (theorem === "vertical_angles") return [
            { statement: `∠1 = ${a}°`, reason: "Given" },
            { statement: "∠1 = ∠3", reason: "Vertical angles are congruent" },
            { statement: `∠3 = ${a}°`, reason: "Substitution" },
          ];
          if (theorem === "linear_equation_steps") return [
            { statement: `${values?.[0] ?? a} + ${b} = ${values?.[1] ?? 0}`, reason: "Given equation after multiplying by the coefficient" },
            { statement: `${values?.[0] ?? a} = ${(values?.[1] ?? 0) - Number(b)}`, reason: `Subtract ${b} from both sides` },
            { statement: `x = ${a}`, reason: "Divide both sides by the coefficient" },
          ];
          if (theorem === "polynomial_identity") return [
            { statement: `(x + ${a})²`, reason: "Given expression" },
            { statement: formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: 2 * Number(a), variable: "x" }, { coefficient: Number(a) * Number(a) }]), reason: "Multiply each term in the binomial" },
            { statement: `a² + 2ax + x²`, reason: "Commutative property of addition" },
          ];
          if (theorem === "isosceles_base") return [
            { statement: `∠B = ${a}°`, reason: "Given base angle" },
            { statement: "AB = AC", reason: "Definition of an isosceles triangle" },
            { statement: `∠C = ${a}°`, reason: "Base angles of an isosceles triangle are congruent" },
          ];
          if (theorem === "parallelogram_diagonals") return [
            { statement: `AO = ${a}`, reason: "Given diagonal segment" },
            { statement: "AO = OC", reason: "Diagonals of a parallelogram bisect each other" },
            { statement: `AC = ${2 * Number(a)}`, reason: "Segment addition" },
          ];
          if (theorem === "construct_perpendicular_bisector") return [
            { statement: `PA = ${a}`, reason: "Compass arcs use the same radius" },
            { statement: "PB = PA", reason: "Equal-radius arcs" },
            { statement: `PB = ${a}`, reason: "Substitution" },
          ];
          return [
            { statement: `a² + b² = ${Number(a) ** 2 + Number(b) ** 2}`, reason: "Areas of the two leg squares add" },
            { statement: `c² = ${Number(a) ** 2 + Number(b) ** 2}`, reason: "The large square has the same area" },
            { statement: "a² + b² = c²", reason: "Pythagorean theorem" },
          ];
        })().slice(0, showAnswer ? 3 : 1),
      } : {}),
      ...(values ? { values } : {}),
      ...(pieces ? { pieces } : {}),
      ...(variable ? { variable } : {}),
      ...(rule ? { rule } : {}),
      ...(outer !== undefined ? { outer } : {}),
      ...(inner ? { inner } : {}),
      ...(n !== undefined ? { n } : {}),
      ...(r !== undefined ? { r } : {}),
      ...(points ? { points: points as [[number, number], ...[number, number][]] } : {}),
      ...(imagePoints ? { imagePoints: imagePoints as [[number, number], ...[number, number][]] } : {}),
      ...(scale !== undefined ? { scale } : {}),
      ...(second !== undefined ? { second } : {}),
      ...(xEnd !== undefined ? { xEnd } : {}),
      ...(angleA !== undefined ? { angleA } : {}),
      ...(angleB !== undefined ? { angleB } : {}),
      ...(target !== undefined ? { target } : {}),
      ...(kind === "unit_circle" ? { degree: a as number } : {}),
      ...(kind === "function_family" ? { degree } : {}),
      ...(kind === "right_triangle" ? { degree: focus === "law_of_cosines" ? num("degrees", 60) : focus === "area_sine" ? num("degrees", 90) : 90 } : {}),
      ...(kind === "expression" ? { ledger: expressionLedger({ focus, a, b, c } as BatchTwoState) } : {}),
      ...(claim ? { claim } : {}),
      showAnswer,
    };
    if (showAnswer) state.answer = batchTwoResult(kind, state);
    return state;
  };
  const demo = stateFor(0, false);
  const guided = stateFor(1, false);
  const fresh = stateFor(4, false);
  const result = (s: BatchTwoState) => batchTwoResult(kind, s);
  const numeric = (s: BatchTwoState, key: "a" | "b" | "c" | "second") => s[key] as number;
  function superscript(value: number) {
    return String(value).replace(/\d/g, (digit) =>
      ({ "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" })[digit] ?? digit);
  }
  const shiftedX = (value: number) => value < 0 ? `x + ${Math.abs(value)}` : `x − ${value}`;
  const shiftedPolynomial = (a: number, b: number, c: number, power = 2, input = "x") => {
    const inside = b < 0 ? `${input} + ${Math.abs(b)}` : `${input} − ${b}`;
    return formatMathExpression([
      { coefficient: a, variable: `(${inside})`, exponent: power },
      { coefficient: c },
    ]);
  };
  const shiftedLinear = (a: number, b: number, c: number, input = "x") => {
    const inside = b < 0 ? `${input} + ${Math.abs(b)}` : `${input} − ${b}`;
    return formatMathExpression([
      { coefficient: a, variable: `(${inside})` },
      { coefficient: c },
    ]);
  };
  function evaluateQuadraticAt(x: number, b: number, c: number) {
    return formatMathExpression([
      { coefficient: 1, variable: `(${x})`, exponent: 2 },
      { coefficient: b, variable: `(${x})` },
      { coefficient: c },
    ]);
  }
  const polynomialText = (s: BatchTwoState) => {
    const coefficients = s.values ?? [1, 0, 0];
    if (kind === "rate_of_change" && s.view === "derivative_rule" && s.rule === "chain") {
      return `(${formatMathExpression([{ coefficient: Number(s.inner?.[0] ?? 1), variable: "x" }, { coefficient: Number(s.inner?.[1] ?? 0) }])})${superscript(s.outer ?? 2)}`;
    }
    if (kind === "rate_of_change" && ["derivative_rule", "definite", "antiderivative"].includes(String(s.view))) {
      return formatMathExpression([
        { coefficient: coefficients[0] ?? 0, variable: "x", exponent: 2 },
        { coefficient: coefficients[1] ?? 0, variable: "x" },
        { coefficient: coefficients[2] ?? 0 },
      ]);
    }
    return `f(x) = ${formatMathExpression([
      { coefficient: coefficients[0] ?? 0, variable: "x", exponent: 3 },
      { coefficient: coefficients[1] ?? 0, variable: "x", exponent: 2 },
      { coefficient: coefficients[2] ?? 0, variable: "x" },
    ])}`;
  };
  const promptFor = (s: BatchTwoState) => {
    if (kind === "ratio_table") {
      if (focus === "percent") return `What is ${s.a}% of ${s.b}?`;
      if (focus === "convert") return `How many ${text("unit").split("→")[1] || "units"} are in ${s.a} ${text("unit").split("→")[0] || "units"}?`;
      if (focus === "density") return `${s.a} units weigh ${s.b} grams. How many grams does each unit weigh?`;
      if (focus === "unit_rate") return `${s.a} miles take ${s.b} hours. How many miles per hour?`;
      if (focus === "proportional_graph") {
        const [origin = [0, 0], point = [Number(s.b), Number(s.a)]] = s.points ?? [];
        return `A proportional line goes through (${origin[0]}, ${origin[1]}) and (${point[0]}, ${point[1]}). What is its rule?`;
      }
      return `The ratio is ${s.a}:${s.b}. What is the matching ratio after multiplying both parts by ${s.second ?? 2}?`;
    }
    if (kind === "expression") {
      if (focus === "order_ops") return `What is ${s.a} + ${s.b} × ${s.c}?`;
      if (focus === "distribute") return s.variable
        ? `What is ${s.a}(${s.variable} + ${s.b})?`
        : `What is ${s.a}(${s.b} + ${s.c})?`;
      if (focus === "exponent") return `What is ${s.a}^${s.b}?`;
      if (focus === "evaluate") return `If x = ${s.c}, what is ${formatMathExpression([{ coefficient: Number(s.a), variable: "x" }, { coefficient: Number(s.b) }])}?`;
      if (focus === "factor") return `Factor ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(s.b), variable: "x" }, { coefficient: Number(s.c) }])}.`;
      if (focus === "complete_square") return `Rewrite ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(s.b), variable: "x" }, { coefficient: Number(s.c) }])} by completing the square.`;
      if (focus === "difference_squares") return `Factor x² − ${s.second}.`;
      if (focus === "exponent_rules") return `Simplify x^${s.b} × x^${s.c}.`;
      if (focus === "rational_exponent") return `What is ${s.a}^(${s.b}/${s.c})?`;
      if (focus === "rational_divide") return `What is ${s.a}/${s.b} divided by ${s.c}?`;
      if (focus === "remainder") return `What is the remainder when ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(s.b), variable: "x" }, { coefficient: Number(s.c) }])} is divided by x − ${s.a}?`;
      if (focus === "polynomial_multiply") return `What is (x + ${s.a})(x + ${s.b})?`;
      if (focus === "binomial") return `What is (x + ${s.a})(x + ${s.c})?`;
      if (focus === "combine_like") return `Simplify ${formatMathExpression([{ coefficient: Number(s.a), variable: "x" }, { coefficient: Number(s.b), variable: "x" }, { coefficient: Number(s.c) }])}.`;
      if (focus === "structure") return `Rewrite ${formatMathExpression([{ coefficient: Number(s.a), variable: "x" }, { coefficient: Number(s.b) }, { coefficient: Number(s.c) }])} as one expression.`;
      if (focus === "write") return `Write an expression for ${s.a} groups of x and ${s.b} more.`;
      return `What is ${s.a} × ${s.b}?`;
    }
    if (kind === "function_family") {
      if (focus === "compare" && s.family === "quadratic") return `At x = ${s.degree}, which output is greater: y = ${shiftedPolynomial(Number(s.a), Number(s.b), Number(s.c))} or y = ${formatCoefficientTerm(Number(s.second), "x")}?`;
      if (focus === "compare") return `At x = 2, which output is greater: y = ${formatCoefficientTerm(Number(s.a), "x")} ${signedTerm(Number(s.b))} or y = ${formatCoefficientTerm(Number(s.c), "x")} ${signedTerm(Number(s.second))}?`;
      if (focus === "combine") return `If f(x) = ${formatCoefficientTerm(Number(s.a), "x")} + ${s.b} and g(x) = x + ${s.c}, what is f(g(${s.degree}))?`;
      if (focus === "inequality_region") return `For this example, shade y ≥ ${formatMathExpression([{ coefficient: Number(s.a), variable: "x" }, { coefficient: Number(s.c) }])}. Is point (${s.degree}, ${s.second}) in the shaded region?`;
      if (focus === "system") return `Where do y = ${formatCoefficientTerm(Number(s.a), "x")} ${signedTerm(Number(s.c))} and y = ${formatCoefficientTerm(Number(s.b), "x")} ${signedTerm(Number(s.second))} meet?`;
      if (focus === "table") return `For y = ${formatMathExpression([{ coefficient: Number(s.a), variable: "x" }, { coefficient: Number(s.c) }])}, what is y when x = ${s.degree}?`;
      if (focus === "growth") return `A quantity starts at ${s.a} and is multiplied by ${s.second} each step. What is it after ${s.degree} steps?`;
      if (focus === "shift") return `Where is the vertex of y = ${shiftedPolynomial(Number(s.a), Number(s.b), Number(s.c))}?`;
      if (focus === "inverse" && s.family === "logarithmic") return `What is the inverse of y = log_${s.second}(x)?`;
      if (focus === "inverse") return `What is the rule for the inverse of y = ${formatMathExpression([{ coefficient: Number(s.a), variable: "x" }, { coefficient: Number(s.c) }])}?`;
      if (focus === "asymptote") return `What vertical line is an asymptote when the denominator is x − ${s.b}?`;
      if (focus === "intersection" && s.family === "exponential") return `At what x-values do y = ${s.second}ˣ and y = ${formatCoefficientTerm(Number(s.second), "x")} meet?`;
      if (focus === "intersection" && s.family === "sqrt") return `Where do y = √x and y = ${s.second} meet?`;
      if (focus === "intersection" && s.family === "quadratic") return `Where do y = ${shiftedPolynomial(1, Number(s.b), Number(s.c))} and y = ${formatCoefficientTerm(Number(s.second), "x")} meet?`;
      if (focus === "zeros") return s.family === "cubic"
        ? `Where does y = ${shiftedPolynomial(Number(s.a), Number(s.b), Number(s.c), 3)} cross the x-axis?`
        : `Which x-values make y = ${shiftedPolynomial(Number(s.a), Number(s.b), Number(s.c))} equal zero?`;
      if (focus === "linear_vs_nonlinear") return `Is y = ${shiftedLinear(Number(s.a), Number(s.b), Number(s.c))} linear or nonlinear?`;
      if (focus === "key_features" && ["quadratic", "absolute"].includes(String(s.family))) return `Where is the vertex of y = ${shiftedPolynomial(Number(s.a), Number(s.b), Number(s.c))}?`;
      if (focus === "key_features" && ["exponential", "logarithmic"].includes(String(s.family))) return `What is the horizontal asymptote of the ${s.family} rule shifted by ${s.c}?`;
      if (focus === "key_features" && s.family === "linear") return `What are the slope and y-intercept of y = ${formatMathExpression([{ coefficient: Number(s.a), variable: shiftedX(Number(s.b)) }, { coefficient: Number(s.c) }])}?`;
      if (focus === "key_features" && s.family === "piecewise") {
        const points = (s.pieces ?? []).flatMap(([x1, y1, x2, y2], index) => index === 0 ? [[x1, y1], [x2, y2]] : [[x2, y2]]);
        return `The graph passes through ${points.map(([x, y]) => `(${x}, ${y})`).join(", ")}. Where does it increase, stay constant, and decrease?`;
      }
      if (focus === "stretch") return `For y = ${s.a} sin(${formatCoefficientTerm(Number(s.second), "x")}) + ${s.c}, what are its amplitude and period?`;
      if (focus === "perpendicular") return `What is the slope of a line perpendicular to a line with slope ${s.a}?`;
      if (focus === "focus_directrix") return `For y = ${shiftedPolynomial(Number(s.a), Number(s.b), Number(s.c))}, find the focus and directrix.`;
      if (focus === "complex_roots") return `Solve ${shiftedPolynomial(Number(s.a), Number(s.b), Number(s.c))} = ${s.target}.`;
      return `For the ${s.family ?? "function"} rule, what output matches input ${s.degree}?`;
    }
    if (kind === "probability") {
      if (s.view === "counting") return `How many different ${s.r}-student committees can be chosen from ${s.n} students?`;
      if (s.view === "expected_value") return `A fair spinner has equal sectors labeled ${s.values?.join(", ")}. What is the expected value?`;
      if (s.view === "tree") return `An event has chance ${s.b}/${s.a}; a second independent event has chance 1/${s.second}. What is the chance both happen?`;
      if (s.view === "two_way") return `In a table, ${s.b} people in a group of ${s.second} have the trait. What is the conditional chance?`;
      if (s.view === "venn") return `In ${s.a} outcomes, ${s.b} are in A, ${s.second} are in B, and ${s.c} are in both. What is P(A or B)?`;
      if (s.view === "sample_space") return `Two independent spinners have ${s.a} and ${s.second} equal outcomes. ${s.b} first-spinner outcomes and 1 second-spinner outcome win. What is the chance both win?`;
      if (s.view === "simulation") return `In ${s.n ?? s.values?.length ?? 12} trials, how often did the event happen?`;
      return `There are ${s.a} possible outcomes and ${s.b} favorable outcomes. What is the chance of a favorable outcome?`;
    }
    if (kind === "transformation") {
      const move = text("op") === "reflect" ? `a reflection over the ${text("axis", "y")}-axis`
        : text("op") === "dilate" ? `a dilation by ${s.scale}`
          : text("op") === "rotate" ? `a quarter-turn rotation`
            : `a translation by (${s.b}, ${s.c})`;
      return `Where do the vertices ${s.points?.map((p) => `(${p[0]}, ${p[1]})`).join(", ")} move after ${move}?`;
    }
    if (kind === "solid_figure") {
      if (focus === "net") return `A ${text("shape", "solid")} has a face ${s.values?.[0]} by ${s.values?.[1]} units. What is that face's area on the net?`;
      if (focus === "cross_section") return `A cross-section is ${s.values?.[0]} by ${s.values?.[1]} units. What is its area?`;
      if (focus === "rotation") return `A ${s.values?.[0]} by ${s.values?.[1]} rectangle rotates around its ${s.values?.[1]}-unit side. What is the cylinder's volume?`;
      return `What is the ${focus === "surface" ? "surface area" : "volume"} of a ${text("shape", "prism")} with dimensions ${s.values?.join(" by ")}?`;
    }
    if (kind === "circle_measure") {
      if (focus === "similar") return `One circle has radius ${s.a}; a similar circle has radius ${s.second}. How do circumference and area scale?`;
      if (focus === "area") return `What is the area of a circle with radius ${s.a}?`;
      if (focus === "circumference") return `What is the circumference of a circle with radius ${s.a}?`;
      if (focus === "sector") return `A circle has radius ${s.a} and central angle ${s.b}°. What is the sector area?`;
      if (focus === "inscribed") return `A central angle is ${s.b}°. What is the inscribed angle intercepting the same arc?`;
      if (focus === "tangent") return `A tangent touches a circle of radius ${s.a} at one point. What angle does it make with the radius?`;
      if (focus === "equation") return `What is the equation of a circle with radius ${s.a} and center (${s.b}, ${s.c})?`;
      return `What circle fact follows from radius ${s.a}?`;
    }
    if (kind === "right_triangle") {
      if (focus === "trig_ratio") return `In a right triangle, the opposite side is ${s.a} and the adjacent side is ${s.b}. What is sin θ?`;
      if (focus === "law_of_cosines") return `Two sides are ${s.a} and ${s.b} with a 60° included angle. What is the third side?`;
      if (focus === "cofunction") return `What is the complement of a ${s.a}° angle?`;
      if (focus === "area_sine") return `Two sides are ${s.a} and ${s.b} with a ${s.degree}° included angle. What is the triangle's area?`;
      if (focus === "trig_ratio") return `A right triangle has opposite side ${s.a} and adjacent side ${s.b}. What is sin θ?`;
      if (focus === "similar") return `A side grows from ${s.a} to ${s.b}. What is the scale factor?`;
      return `A right triangle has legs ${s.a} and ${s.b}. What is its hypotenuse length?`;
    }
    if (kind === "proof_steps") {
      switch (s.theorem) {
        case "triangle_sum": return `A triangle has angles ${s.a}°, ${s.b}°, and ${s.c}°. Which theorem explains their sum?`;
        case "pythagorean_area": return `A right triangle has legs ${s.a} and ${s.b}. Which theorem relates the legs to the hypotenuse?`;
        case "polynomial_identity": return `Which identity justifies (x + ${s.a})² = ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(s.b), variable: "x" }, { coefficient: Number(s.second) }])}?`;
        case "linear_equation_steps": return `From ${formatMathExpression([{ coefficient: Number(s.a), variable: "x" }, { coefficient: Number(s.b) }])} = ${Number(s.a) * 5 + Number(s.b)}, subtract ${s.b} to get ${formatCoefficientTerm(Number(s.a) * 5, "x")}. Which property justifies this step?`;
        case "isosceles_base": return `In triangle ABC, AB = AC and angle B is ${s.a}°. What is angle C?`;
        case "parallelogram_diagonals": return `The diagonals of parallelogram ABCD meet at O. If AO = ${s.a} cm, what is OC?`;
        case "vertical_angles": return `Two lines cross. If one angle is ${s.a}°, what is its opposite vertical angle?`;
        case "construct_perpendicular_bisector": return `P lies on the perpendicular bisector of AB. If PA = ${s.a} cm, what is PB?`;
        default: return `Which reason justifies this geometry step with ${s.a} and ${s.b}?`;
      }
    }
    if (kind === "unit_circle") {
      if (focus === "radian") return `What is ${s.degree}° in radians?`;
      if (focus === "coordinates") return `What are the coordinates (cos θ, sin θ) at θ = ${s.degree}°?`;
      if (focus === "symmetry") return `Reflect the point at ${s.degree}° across the x-axis. What is the new angle?`;
      if (focus === "identity") return `What is sin²(${s.degree}°) + cos²(${s.degree}°)?`;
      if (focus === "sum_angles") return `Use an angle-sum identity to find sin(${s.degree}°), where ${s.degree}° = ${s.angleA}° + ${s.angleB}°.`;
      return `What is the unit-circle point at ${s.degree}°?`;
    }
    if (kind === "vector_plane") {
      const complexText = (values: number[]) => {
        const [real = 0, imaginary = 0] = values;
        const imaginaryTerm = `${Math.abs(imaginary) === 1 ? "" : Math.abs(imaginary)}i`;
        return `${real} ${imaginary < 0 ? "−" : "+"} ${imaginaryTerm}`;
      };
      const left = Array.isArray(s.a) ? s.a as number[] : [];
      const right = Array.isArray(s.b) ? s.b as number[] : [];
      const names: Record<string, string> = { add: "sum", subtract: "difference", scale: "scaled vector", magnitude: "magnitude", conjugate: "complex conjugate", multiply_i: "product after multiplying by i" };
      return s.view === "vector"
        ? s.op === "scale"
          ? `What is ${s.scale} times vector <${Array.isArray(s.a) ? s.a.join(", ") : ""}>?`
          : s.op === "magnitude"
            ? `What is the magnitude of vector <${Array.isArray(s.a) ? s.a.join(", ") : ""}>?`
            : `What is the ${names[String(s.op)] ?? "result"} of vectors ${Array.isArray(s.a) ? `<${s.a.join(", ")}>` : ""}${Array.isArray(s.b) ? ` and <${s.b.join(", ")}>` : ""}?`
        : s.op === "add" || s.op === "multiply"
          ? `What is (${complexText(left)}) ${s.op === "add" ? "+" : "×"} (${complexText(right)})?`
          : `What is the ${names[String(s.op)] ?? "result"} of ${Array.isArray(s.a) ? `${left[0] ?? 0} + ${left[1] ?? 0}i` : "the complex number"}?`;
    }
    if (kind === "matrix_grid") {
      if (s.op === "table") return `In matrix ${displayMatrix(s.a)}, what is the entry in row 1, column 2?`;
      if (s.op === "system" && Array.isArray(s.a) && Array.isArray(s.b)) {
        const coefficients = s.a as number[][];
        const constants = s.b as number[][];
        const equation = (row: number, constant: number) => {
          const x = coefficients[row]?.[0] ?? 0;
          const y = coefficients[row]?.[1] ?? 0;
          return `${formatMathExpression([{ coefficient: x, variable: "x" }, { coefficient: y, variable: "y" }])} = ${constant}`;
        };
        return `Solve the system ${equation(0, constants[0]?.[0] ?? 0)} and ${equation(1, constants[1]?.[0] ?? 0)}.`;
      }
      if (s.op === "determinant") return `What is the determinant of matrix ${displayMatrix(s.a)}?`;
      if (s.op === "multiply") return `What is the product of matrices ${displayMatrix(s.a)} and ${displayMatrix(s.b)}?`;
      if (s.op === "scale") return `What is ${s.scale} times matrix ${displayMatrix(s.a)}?`;
      return `What transformation does matrix ${displayMatrix(s.a)} apply to ${displayMatrix(s.b)}?`;
    }
    if (kind === "rate_of_change") {
      const polynomial = polynomialText(s);
      if (s.view === "derivative_rule" && s.rule === "chain") return `For f(x) = (${formatMathExpression([{ coefficient: Number(s.inner?.[0] ?? 1), variable: "x" }, { coefficient: Number(s.inner?.[1] ?? 0) }])})², what is f′(x)?`;
      if (s.view === "derivative_rule") return `For f(x) = ${polynomial}, what is f′(${s.a})?`;
      if (s.view === "definite") return `What is the area under f(x) = ${polynomial} from x = ${s.a} to x = ${s.b}?`;
      if (s.view === "antiderivative") return `What is an antiderivative of f(x) = ${polynomial}?`;
      if (s.view === "continuity") return `Is ${polynomial} continuous at x = ${s.a}?`;
      if (s.view === "limit") return `Use a limit to find f′(${s.a}) for ${polynomial}.`;
      if (s.view === "tangent") return `What is the tangent line to ${polynomial} at x = ${s.a}?`;
      if (s.view === "extrema") return `At what x-value is f′(x) = 0 for ${polynomial}?`;
      if (s.view === "secant") return `For ${polynomial}, what is the average rate of change from x = ${s.a} to x = ${s.xEnd}?`;
      if (s.view === "riemann") return `For ${polynomial}, what left Riemann sum approximates the area from x = ${s.a} to x = ${s.xEnd ?? Number(s.a) + Number(s.b)} using ${s.second} rectangles?`;
      return `For ${polynomial}, what is f(${Number(s.a) + Number(s.b)})?`;
    }
    return `What is ${result(s)}?`;
  };
  function expressionLedger(s: BatchTwoState) {
    const x = String(s.a);
    const y = String(s.b);
    const z = String(s.c);
    if (focus === "order_ops") return [
      { expression: `${x} + ${y} × ${z}`, reason: "Start with the multiplication." },
      { expression: `${x} + ${Number(y) * Number(z)}`, reason: "Multiply before adding." },
      { expression: batchTwoResult(kind, s), reason: "Add the remaining numbers." },
    ];
    if (focus === "distribute" && s.variable) return [
      { expression: `${x}(${s.variable} + ${y})`, reason: "Multiply each term by the outside number." },
      { expression: batchTwoResult(kind, s), reason: "Keep both products in the equivalent expression." },
    ];
    if (focus === "distribute") return [
      { expression: `${x}(${y} + ${z})`, reason: "Multiply each term by the outside number." },
      { expression: `${x}×${y} + ${x}×${z}`, reason: "Keep both products." },
      { expression: batchTwoResult(kind, s), reason: "Simplify the expression." },
    ];
    if (focus === "exponent_rules") return [
      { expression: `x${superscript(Number(y))} · x${superscript(Number(z))}`, reason: "The bases match." },
      { expression: `x${superscript(Number(y) + Number(z))}`, reason: "Add exponents when multiplying like bases." },
      { expression: batchTwoResult(kind, s), reason: "Add the exponents." },
    ];
    if (focus === "difference_squares") return [
      { expression: `x² − ${Number(y) ** 2}`, reason: "Square the number being subtracted." },
      { expression: `(x − ${y})(x + ${y})`, reason: "A difference of squares factors into a difference and a sum." },
    ];
    if (focus === "write") return [
      { expression: `${x} groups of x`, reason: "Each group contributes x." },
      { expression: `${formatMathExpression([{ coefficient: Number(x), variable: "x" }, { coefficient: Number(y) }])}`, reason: "Add the extra amount after the groups." },
      { expression: batchTwoResult(kind, s), reason: "Write the groups and extra amount as one expression." },
    ];
    if (focus === "structure") return [
      { expression: `${formatMathExpression([{ coefficient: Number(x), variable: "x" }, { coefficient: Number(y) }, { coefficient: Number(z) }])}`, reason: "Keep the x-term separate from the constants." },
      { expression: `${formatMathExpression([{ coefficient: Number(x), variable: "x" }, { coefficient: Number(y) + Number(z) }])}`, reason: "Combine the two constant terms." },
      { expression: batchTwoResult(kind, s), reason: "Simplify the constants." },
    ];
    if (focus === "evaluate") return [
      { expression: `${x}(${z}) + ${y}`, reason: "Replace x with the given value." },
      { expression: `${Number(x) * Number(z)} + ${y}`, reason: "Multiply before adding." },
      { expression: batchTwoResult(kind, s), reason: "Add the remaining terms." },
    ];
    if (focus === "exponent") return [
      { expression: `${x}^${y}`, reason: `Use ${x} as a factor ${y} times.` },
      { expression: Array.from({ length: Math.min(Number(y), 8) }, () => x).join(" × "), reason: "Multiply the repeated factors." },
      { expression: batchTwoResult(kind, s), reason: "Multiply to get the power." },
    ];
    if (focus === "combine_like") return [
      { expression: `${formatMathExpression([{ coefficient: Number(x), variable: "x" }, { coefficient: Number(y), variable: "x" }, { coefficient: Number(z) }])}`, reason: "The x-terms are like terms." },
      { expression: `${formatMathExpression([{ coefficient: Number(x) + Number(y), variable: "x" }, { coefficient: Number(z) }])}`, reason: "Add the coefficients and keep x." },
      { expression: batchTwoResult(kind, s), reason: "Keep the constant separate." },
    ];
    if (focus === "polynomial_multiply" || focus === "binomial") {
      const other = focus === "binomial" ? z : y;
      return [
        { expression: `(x + ${x})(x + ${other})`, reason: "Multiply every term in one factor by every term in the other." },
        { expression: formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(x) + Number(other), variable: "x" }, { coefficient: Number(x) * Number(other) }]), reason: "Combine the x-terms and the constant product." },
        { expression: batchTwoResult(kind, s), reason: "Write the expanded polynomial." },
      ];
    }
    if (focus === "remainder") return [
      { expression: `p(x) = ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(s.b), variable: "x" }, { coefficient: Number(s.c) }])}`, reason: "Use the polynomial in the question." },
      { expression: `p(${x}) = ${evaluateQuadraticAt(Number(x), Number(s.b), Number(s.c))}`, reason: "Evaluate at the zero of the divisor." },
      { expression: batchTwoResult(kind, s), reason: "This value is the remainder." },
    ];
    if (focus === "rational_divide") return [
      { expression: `${x}/${y} ÷ ${z}`, reason: "Keep the first fraction and the divisor." },
      { expression: `${x}/${y} × 1/${z}`, reason: "Divide by multiplying by the reciprocal." },
      { expression: batchTwoResult(kind, s), reason: "Multiply and reduce the fraction." },
    ];
    if (focus === "difference_squares") return [
      { expression: `x² − ${y}²`, reason: "Recognize a difference of two squares." },
      { expression: `(x − ${y})(x + ${y})`, reason: "Use opposite binomial factors." },
      { expression: batchTwoResult(kind, s), reason: "Check by multiplying the factors." },
    ];
    if (focus === "complete_square") return [
      { expression: formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(y), variable: "x" }, { coefficient: Number(z) }]), reason: "Take half of the x-coefficient." },
      { expression: `(x + ${Number(y) / 2})² − ${Number(y) ** 2 / 4 - Number(z)}`, reason: "Add and subtract the square of half the coefficient." },
      { expression: batchTwoResult(kind, s), reason: "Write the equivalent completed square." },
    ];
    if (focus === "rational_exponent") {
      const rootName = Number(z) === 2 ? "square root" : Number(z) === 3 ? "cube root" : `${z}th root`;
      return [
        { expression: `${x}^(${y}/${z})`, reason: "A fractional exponent means a root and a power." },
        { expression: `the ${rootName} of ${x}^${y}`, reason: "Rewrite the denominator as a root." },
        { expression: batchTwoResult(kind, s), reason: "Evaluate the root and power." },
      ];
    }
    if (focus === "factor") return [
      { expression: formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(y), variable: "x" }, { coefficient: Number(z) }]), reason: "Find two numbers whose product is the constant and sum is the x-coefficient." },
      { expression: batchTwoResult(kind, s), reason: "Use those numbers as the binomial constants." },
    ];
    return [
      { expression: focus === "factor" ? formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(y), variable: "x" }, { coefficient: Number(z) }]) : `${x} and ${y}`, reason: "Keep the original quantities in view." },
      { expression: batchTwoResult(kind, s), reason: "Use an equivalent expression at each step." },
    ];
  }
  const batchTwoWork = (s: BatchTwoState) => {
    const answer = result(s);
    if (kind === "ratio_table") {
      if (focus === "percent") return `${s.a}% of ${s.b} is ${s.b} × ${s.a}/100 = ${answer}.`;
      if (focus === "convert") return `${s.a} ${text("unit").split("→")[0] || "units"} × ${s.b} = ${answer}.`;
      if (focus === "density" || focus === "unit_rate") return `${s.a} ÷ ${s.b} = ${answer} for one ${focus === "density" ? "unit" : "hour"}.`;
      if (focus === "proportional_graph") return `At x = ${s.b}, y = ${s.a}; divide ${s.a} by ${s.b} to get ${answer}.`;
      if (focus === "table") return `Multiply both parts of ${s.a}:${s.b} by ${s.second ?? 2}: ${Number(s.a) * Number(s.second ?? 2)}:${Number(s.b) * Number(s.second ?? 2)}.`;
      return `Divide ${s.b} by ${s.a} to find the unit rate: ${answer}.`;
    }
    if (kind === "expression") return (s.ledger ?? []).map((line) => `${line.expression} — ${line.reason}`).join("  ");
    if (kind === "function_family") {
      if (focus === "compare") {
        const x = s.degree ?? 2;
        const first = s.family === "quadratic"
          ? Number(s.a) * (x - Number(s.b)) ** 2 + Number(s.c)
          : Number(s.a) * x + Number(s.b);
        const secondValue = s.family === "quadratic" ? Number(s.second) * x : Number(s.c) * x + Number(s.second);
        const firstWork = s.family === "quadratic"
          ? shiftedPolynomial(Number(s.a), Number(s.b), Number(s.c), 2, String(x))
          : `${s.a} × ${x} ${signedTerm(Number(s.b))}`;
        const secondWork = s.family === "quadratic" ? `${s.second} × ${x}` : `${s.c} × ${x} ${signedTerm(Number(s.second))}`;
        return `At x = ${x}, the rules give ${firstWork} = ${first} and ${secondWork} = ${secondValue}.`;
      }
      if (focus === "combine") {
        const inner = Number(s.degree) + Number(s.c);
        return `First g(${s.degree}) = ${s.degree} + ${s.c} = ${inner}; then f(${inner}) = ${s.a} × ${inner} + ${s.b} = ${answer}.`;
      }
      if (focus === "inequality_region") {
        const boundary = Number(s.a) * Number(s.degree) + Number(s.c);
        return `At x = ${s.degree}, the boundary is y = ${s.a} × ${s.degree} + ${s.c} = ${boundary}. Since the point's y-value is ${s.second}, it is ${Number(s.second) >= boundary ? "above" : "below"} the boundary: ${answer}.`;
      }
      if (focus === "linear_vs_nonlinear") return `The rule has x to the first power, so it is ${answer}.`;
      if (focus === "key_features" && ["quadratic", "absolute"].includes(String(s.family))) return `In vertex form, y = ${shiftedPolynomial(Number(s.a), Number(s.b), Number(s.c))} has vertex (${s.b}, ${s.c}).`;
      if (focus === "key_features" && ["exponential", "logarithmic"].includes(String(s.family))) return `The graph approaches the horizontal line y = ${s.c}, so its asymptote is ${answer}.`;
      if (focus === "key_features" && s.family === "linear") return `The coefficient of x gives slope ${s.a}; at x = 0, y = ${s.c}.`;
      if (focus === "intersection" && s.family === "exponential") {
        const base = Number(s.second);
        return `At x = 1, ${base}¹ = ${base} and ${base} × 1 = ${base}. Solve ${base}ˣ = ${formatCoefficientTerm(base, "x")} for the other meeting point: ${answer}.`;
      }
      if (focus === "intersection" && s.family === "sqrt") return `At y = ${s.second}, √x = ${s.second}; square both sides to get x = ${Number(s.second) ** 2}.`;
      if (focus === "intersection" && s.family === "quadratic") return `Set ${shiftedPolynomial(1, Number(s.b), Number(s.c))} equal to ${formatCoefficientTerm(Number(s.second), "x")} and solve the resulting quadratic: ${answer}.`;
      if (focus === "key_features" && s.family === "piecewise") return `Read each segment from left to right: ${answer}.`;
      if (focus === "system") return `Set ${formatCoefficientTerm(Number(s.a), "x")} ${signedTerm(Number(s.c))} equal to ${formatCoefficientTerm(Number(s.b), "x")} ${signedTerm(Number(s.second))}; the intersection is ${answer}.`;
      if (focus === "table") return `Substitute x = ${s.degree} into y = ${formatMathExpression([{ coefficient: Number(s.a), variable: "x" }, { coefficient: Number(s.c) }])}: y = ${answer}.`;
      if (focus === "shift") return `The vertex of y = ${shiftedPolynomial(Number(s.a), Number(s.b), Number(s.c))} is (${s.b}, ${s.c}).`;
      if (focus === "growth") return `Start at ${s.a}; multiply by ${s.second} for each of ${s.degree} steps.`;
      if (focus === "inverse" && s.family === "logarithmic") return `Rewrite y = log_${s.second}(x) as x = ${s.second}ʸ, then switch x and y: ${answer}.`;
      if (focus === "inverse") return `Swap x and y in y = ${formatCoefficientTerm(Number(s.a), "x")} ${signedTerm(Number(s.c))}, then solve for y: ${answer}.`;
      if (focus === "asymptote") return `Set x − ${s.b} = 0; the vertical asymptote is x = ${answer}.`;
      if (focus === "zeros") return `Set the rule equal to zero; its zeros are ${answer}.`;
      if (focus === "stretch") return `The amplitude is |${s.a}| = ${Math.abs(Number(s.a))}; the period is 360° ÷ ${s.second} = ${360 / Number(s.second)}°.`;
      if (focus === "perpendicular") return `Perpendicular slopes multiply to −1, so 1/${s.a} changes to ${answer}.`;
      if (focus === "focus_directrix") {
        const p = 1 / (4 * Number(s.a));
        return `For y = a(x − h)² + k, p = 1/(4a) = ${p}; move ${p} from the vertex to get the focus and directrix: ${answer}.`;
      }
      if (focus === "complex_roots") return `Set the quadratic to zero and isolate the squared term; the negative value gives imaginary roots: ${answer}.`;
      return `Use the ${s.family ?? "function"} rule with the input shown: ${answer}.`;
    }
    if (kind === "probability") {
      if (s.view === "counting") {
        const n = s.n ?? Number(s.a);
        const r = s.r ?? Number(s.b);
        let permutations = 1;
        for (let value = n - r + 1; value <= n; value += 1) permutations *= value;
        return `${n}P${r} = ${permutations} ordered arrangements; ${n}C${r} = ${answer} committees because order does not matter.`;
      }
      if (s.view === "expected_value") return `Add the equally likely outcomes (${s.values?.join(" + ")}) and divide by ${s.values?.length}: ${answer}.`;
      if (s.view === "simulation") return `Count ${s.values?.filter((value) => value === 1).length ?? 0} successes in ${s.values?.length ?? 0} trials: ${answer}.`;
      if (s.view === "tree") return `Multiply the branch chances: ${s.b}/${s.a} × 1/${s.second} = ${answer}.`;
      if (s.view === "two_way") return `${s.b} people in the selected group of ${s.second} have the trait: ${answer}.`;
      if (s.view === "venn") return `Add the counts in A and B, then subtract the ${s.c} outcomes counted in both: (${s.b} + ${s.second} − ${s.c})/${s.a} = ${answer}.`;
      if (s.view === "sample_space") return `Multiply the independent chances: ${s.b}/${s.a} × 1/${s.second} = ${answer}.`;
      return `${s.b} favorable outcomes out of ${s.a} possible outcomes gives ${answer}.`;
    }
    if (kind === "transformation") {
      const original = (s.points ?? []).map(([x, y]) => `(${x}, ${y})`).join(", ");
      const image = (s.imagePoints ?? []).map(([x, y]) => `(${x}, ${y})`).join(", ");
      const action = text("op") === "dilate" ? "Apply a dilation to" : text("op") === "reflect" ? "Reflect" : text("op") === "rotate" ? "Rotate" : "Translate";
      return `${action} ${original}; the image points are ${image}.`;
    }
    if (kind === "solid_figure") {
      const [x = 0, y = 0, z = 0] = s.values ?? [];
      if (focus === "surface") return `Add the face areas for ${text("shape")}; the surface area is ${answer}.`;
      if (focus === "net") return `The ${x} by ${y} face on the net has area ${answer} square units.`;
      if (focus === "cross_section") return `Count the ${x} by ${y} unit squares in the slice: ${answer}.`;
      if (text("shape") === "cone") return `One third of the matching cylinder is (1/3)π × ${x}² × ${y} = ${answer}.`;
      if (text("shape") === "cylinder") return `Use πr²h: π × ${x}² × ${y} = ${answer}.`;
      return `Multiply the ${x} by ${y} base by ${z} layers: ${answer} cubic units.`;
    }
    if (kind === "circle_measure") {
      if (focus === "similar") return `The radius changes from ${s.a} to ${s.second}, a scale factor of ${Number(s.second)}/${s.a}; lengths scale once and area scales by the factor squared: ${answer}.`;
      if (focus === "area") return `Square the radius and multiply by π: π × ${s.a}² = ${answer}.`;
      if (focus === "circumference") return `Multiply the radius by 2π: 2π × ${s.a} = ${answer}.`;
      if (focus === "sector") return `Take ${s.b}/360 of the circle's area: ${answer}.`;
      if (focus === "inscribed") return `Half of the ${s.b}° central angle is ${answer}.`;
      if (focus === "tangent") return `A radius and tangent meet at a right angle: ${answer}.`;
      if (focus === "equation") return `Use (x − h)² + (y − k)² = r² with center (${s.b}, ${s.c}) and radius ${s.a}: ${answer}.`;
      return `Use the circle's radius ${s.a} in the stated relationship: ${answer}.`;
    }
    if (kind === "right_triangle") {
      if (focus === "pythagorean" || focus === "distance") return `Square ${s.a} and ${s.b}, add, then take √(${s.a}² + ${s.b}²) = ${answer}.`;
      if (focus === "trig_ratio") return `The hypotenuse is ${Math.hypot(Number(s.a), Number(s.b))}; sin θ = opposite ÷ hypotenuse = ${s.a}/${Math.hypot(Number(s.a), Number(s.b))} = ${answer}.`;
      if (focus === "cofunction") return `Subtract the angle from 90°: 90° − ${s.a}° = ${answer}.`;
      if (focus === "area_sine") return `${s.a} × ${s.b} × sin ${s.degree}° ÷ 2 = ${answer}.`;
      if (focus === "similar") return `Divide the new side by the original: ${s.b} ÷ ${s.a} = ${answer}.`;
      return `Use c² = a² + b² for sides ${s.a} and ${s.b}: c = ${answer}.`;
    }
    if (kind === "proof_steps") {
      if (s.theorem === "triangle_sum") return `The angles are ${s.a}°, ${s.b}°, and ${s.c}°; together they make 180°, so use the triangle angle-sum theorem.`;
      if (s.theorem === "pythagorean_area") return `For a right triangle, the squares on the legs add to the square on the hypotenuse; use the Pythagorean theorem.`;
      if (s.theorem === "polynomial_identity") return `Multiply (x + ${s.a})(x + ${s.a}) to get ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(s.b), variable: "x" }, { coefficient: Number(s.second) }])}; the binomial-square identity justifies the step.`;
      if (s.theorem === "linear_equation_steps") return `Subtract ${s.b} from both sides of the equation; the subtraction property of equality keeps the two sides equal.`;
      if (s.theorem === "isosceles_base") return `AB = AC, so the base angles opposite those equal sides match: angle B = angle C = ${s.a}°.`;
      if (s.theorem === "parallelogram_diagonals") return `The diagonals bisect each other, so AO = OC = ${s.a} cm.`;
      if (s.theorem === "vertical_angles") return `Opposite angles formed by two crossing lines are equal: both measure ${s.a}°.`;
      if (s.theorem === "construct_perpendicular_bisector") return `P lies on AB's perpendicular bisector, so PA = PB = ${s.a} cm.`;
      return `Use ${answer} to justify the geometry step.`;
    }
    if (kind === "unit_circle") {
      if (focus === "radian") return `${s.degree}° × π/180° = ${answer}.`;
      if (focus === "coordinates") return `Read (cos θ, sin θ) at θ = ${s.degree}°: ${answer}.`;
      if (focus === "symmetry") return `Reflecting across the x-axis keeps x and reverses y: ${s.degree}° maps to ${360 - Number(s.degree)}°.`;
      if (focus === "identity") return `For every angle, sin²θ + cos²θ = 1; at ${s.degree}°, the value is ${answer}.`;
      if (focus === "sum_angles") return `sin(${s.angleA}° + ${s.angleB}°) = sin ${s.angleA}° cos ${s.angleB}° + cos ${s.angleA}° sin ${s.angleB}° = ${answer}.`;
      return `Use the ${s.degree}° angle on the unit circle: ${answer}.`;
    }
    if (kind === "vector_plane") {
      if (s.op === "magnitude") return `Square the components and take the square root: ${answer}.`;
      if (s.op === "scale") return `Multiply each component by ${s.scale}: ${answer}.`;
      if (s.op === "conjugate") return `Keep the real part and reverse the imaginary sign: ${answer}.`;
      if (s.op === "multiply_i") return `Multiply each term by i and use i² = −1: ${answer}.`;
      if (s.view === "vector") {
        const left = s.a as number[];
        const right = (s.b as number[] | undefined) ?? [];
        const sign = s.op === "subtract" ? "−" : "+";
        return `Work component by component: ⟨${left[0]}, ${left[1]}⟩ ${sign} ⟨${right[0]}, ${right[1]}⟩ = ${answer}.`;
      }
      const left = s.a as number[];
      const right = (s.b as number[] | undefined) ?? [];
      const complexText = ([real = 0, imaginary = 0]: number[]) =>
        `${real} ${imaginary < 0 ? "−" : "+"} ${Math.abs(imaginary) === 1 ? "" : Math.abs(imaginary)}i`;
      if (s.op === "multiply") return `Multiply (${complexText(left)}) by (${complexText(right)}): ${answer}.`;
      return `Combine real and imaginary parts separately: (${complexText(left)}) + (${complexText(right)}) = ${answer}.`;
    }
    if (kind === "matrix_grid") {
      if (s.op === "table") return `Read row 1, column 2 of ${displayMatrix(s.a)}: ${answer}.`;
      if (s.op === "determinant") return `Multiply the main diagonal, subtract the other diagonal: ${answer}.`;
      if (s.op === "multiply") return `Take each row of the first matrix dotted with each column of the second: ${answer}.`;
      if (s.op === "scale") return `Multiply every entry by ${s.scale}: ${answer}.`;
      if (s.op === "system") {
        const a = s.a as number[][];
        const b = s.b as number[][];
        return `Solve ${formatMathExpression([{ coefficient: a[0][0] ?? 0, variable: "x" }, { coefficient: a[0][1] ?? 0, variable: "y" }])} = ${b[0][0]} and ${formatMathExpression([{ coefficient: a[1][0] ?? 0, variable: "x" }, { coefficient: a[1][1] ?? 0, variable: "y" }])} = ${b[1][0]}; the solution is ${answer}.`;
      }
      const b = (s.b as number[][])[0]?.[0] ?? 0;
      const c = (s.b as number[][])[1]?.[0] ?? 0;
      return `Multiply ${displayMatrix(s.a)} by ⟨${b}, ${c}⟩ using row-by-column products: ${answer}.`;
    }
    if (kind === "rate_of_change") {
      const polynomial = polynomialText(s);
      const [x3 = 0, x2 = 0, x1 = 0] = s.values ?? [];
      const f = (x: number) => x3 * x ** 3 + x2 * x ** 2 + x1 * x;
      if (s.view === "derivative_rule" && s.rule === "chain") {
        const [multiplier = 3, offset = 1] = s.inner ?? [];
        return `Use the chain rule: 2(${formatMathExpression([{ coefficient: multiplier, variable: "x" }, { coefficient: offset }])}) · ${multiplier} = ${answer}.`;
      }
      if (s.view === "derivative_rule") return `Use the power rule on each term of ${polynomial}: ${answer}.`;
      if (s.view === "secant") return `Compute [f(${s.xEnd}) − f(${s.a})] ÷ (${s.xEnd} − ${s.a}): ${answer}.`;
      if (s.view === "riemann") {
        const count = Math.max(1, Math.round(Number(s.second ?? 4)));
        const width = Number(s.b) / count;
        const areas = Array.from({ length: count }, (_, index) => f(Number(s.a) + index * width) * width);
        return `Each width is ${nlabel(width)}. Use left endpoints: ${areas.map((area) => nlabel(area)).join(" + ")} = ${answer}.`;
      }
      if (s.view === "continuity") return `Every polynomial is continuous, so ${polynomial} has no break at x = ${s.a}.`;
      if (s.view === "limit") return `The limit of the difference quotient is the derivative at x = ${s.a}: ${answer}.`;
      if (s.view === "tangent") return `At x = ${s.a}, use the derivative for slope and f(${s.a}) for the point: ${answer}.`;
      if (s.view === "extrema") return `Set f′(x) = 0 and solve the derivative equation for ${polynomial}: ${answer}.`;
      return `Evaluate ${polynomial} at the input shown: ${answer}.`;
    }
    return `${promptFor(s)} ${answer}.`;
  };
  const batchTwoWhy = () => {
    if (kind === "ratio_table") return focus === "percent"
      ? "A percent is a number of hundredths of the whole."
      : focus === "proportional_graph" ? "A proportional relationship passes through the origin and keeps one multiplier."
        : focus === "convert" ? "A conversion factor names equal amounts in different units."
          : focus === "unit_rate" || focus === "density" ? "A unit rate compares an amount with one unit."
            : "Equivalent ratios keep the same multiplicative relationship.";
    if (kind === "expression") return (demo.ledger?.[0]?.reason ?? "Keep each algebra step equivalent.");
    if (kind === "function_family") return focus === "compare"
      ? "Use the same input in both rules before comparing outputs."
      : focus === "shift" ? "The sign inside the parentheses moves the graph in the opposite direction."
        : focus === "growth" ? "Exponential growth repeats a multiplier at each step."
          : focus === "linear_vs_nonlinear" ? "A linear rule has the input to the first power."
            : focus === "inverse" ? "An inverse rule undoes the original input-output steps."
              : focus === "zeros" ? "A zero is an input where the function value is zero."
                : focus === "asymptote" ? "A denominator cannot be zero, so its zero marks a vertical asymptote."
                  : focus === "stretch" ? "The outside sine coefficient sets amplitude; the inside coefficient sets period."
                    : focus === "perpendicular" ? "Perpendicular slopes are negative reciprocals."
                      : focus === "focus_directrix" ? "The focus and directrix sit p units from the vertex on opposite sides."
                        : focus === "intersection" ? "At an intersection, both rules give the same output for the same input."
                          : focus === "combine" ? "Evaluate the inside function first, then use that output in the outside function."
                            : focus === "inequality_region" ? "Substitute the point's x-value and compare its y-value with the boundary."
                              : focus === "key_features" && text("family") === "piecewise" ? "A rising segment increases, a flat segment stays constant, and a falling segment decreases."
                                : focus === "key_features" ? "Read the feature from the rule that matches each part of the graph."
                                  : "Use the rule's structure to identify its feature.";
    if (kind === "probability") return focus === "simulation"
      ? "A simulation estimates probability from repeated trials."
      : focus === "venn" ? "A Venn diagram places outcomes inside the events they belong to."
        : focus === "sample_space" ? "List outcome pairs and count how many pairs satisfy both events."
        : sProbabilityWhy();
    if (kind === "transformation") return "Apply the same coordinate rule to every vertex.";
    if (kind === "solid_figure") return focus === "volume" || focus === "rotation" ? "Volume counts the units that fill the three-dimensional figure."
      : focus === "surface" ? "Surface area adds the areas of all outside faces."
        : "Use the cross-section or net to count the represented faces.";
    if (kind === "circle_measure") return focus === "circumference" ? "Circumference measures around the circle; area measures the inside."
      : focus === "similar" ? "Circumference scales with radius; area scales with the square of the radius factor."
        : focus === "inscribed" ? "An inscribed angle is half the central angle on the same arc."
          : focus === "tangent" ? "A radius is perpendicular to the tangent at the point of contact."
            : "Use the radius, angle, or center specified in the question.";
    if (kind === "right_triangle") return focus === "trig_ratio"
      ? "Sine is opposite divided by hypotenuse."
      : focus === "cofunction" ? "Sine and cosine pair at complementary angles."
        : focus === "law_of_cosines" ? "The included angle contributes the term −2ab cos C."
          : focus === "area_sine" ? "Triangle area is one half of two sides times the sine of their included angle."
            : focus === "similar" ? "Corresponding sides have the same scale factor."
              : "Use the relationship that matches the triangle question.";
    if (kind === "proof_steps") return "A proof reason must justify the exact statement above it.";
    if (kind === "unit_circle") return focus === "radian"
      ? "A half-turn is 180°, which equals π radians."
      : focus === "symmetry" ? "Reflecting across the x-axis keeps x and reverses y."
        : focus === "identity" ? "The unit-circle point satisfies x² + y² = 1."
          : focus === "sum_angles" ? "The sine sum formula uses both sine and cosine."
            : "The unit-circle coordinates are (cos θ, sin θ).";
    if (kind === "vector_plane") return text("view") === "complex"
      ? "Add real parts to real parts and imaginary parts to imaginary parts."
      : "Use the matching component rule for the vector operation.";
    if (kind === "matrix_grid") return text("op") === "determinant"
      ? "A 2×2 determinant is the main diagonal product minus the other diagonal product."
      : text("op") === "system" ? "A system solution makes every row equation true."
        : text("op") === "scale" ? "A scalar multiplies every matrix entry."
          : text("op") === "table" ? "A matrix entry is selected by its row and column."
            : "Matrix products use row-by-column dot products.";
    if (kind === "rate_of_change" && focus === "definite") return "A definite integral adds signed area; evaluate an antiderivative at the upper bound and subtract its value at the lower bound.";
    if (kind === "rate_of_change" && focus === "antiderivative") return "An antiderivative reverses differentiation, and the family of answers includes + C.";
    if (kind === "rate_of_change") return focus === "riemann"
      ? "A Riemann sum adds rectangle areas, using the selected endpoint of each interval."
      : focus === "derivative_rule" && demo.rule === "chain" ? "The chain rule multiplies by the derivative of the inside expression."
        : focus === "derivative_rule" ? "The power rule brings down the exponent and lowers it by one."
        : focus === "continuity" ? "Polynomials have no breaks, holes, or jumps."
          : focus === "limit" ? "The derivative is the limit of the difference quotient."
            : focus === "tangent" ? "The derivative gives the tangent line's slope at the point."
              : focus === "extrema" ? "Critical inputs occur where the derivative is zero or not defined."
                : "Average rate of change is output change divided by input change.";
    return "Use the values and relationship stated in the problem.";
  };
  const sProbabilityWhy = () => focus === "expected_value"
    ? "Expected value is the probability-weighted mean of the outcomes."
    : focus === "conditional" || focus === "two_way"
      ? "The condition determines which group belongs in the denominator."
      : focus === "tree" ? "Multiply branch probabilities when both events must occur."
        : focus === "counting" ? "Permutations count ordered arrangements; combinations count committees where order does not matter."
        : "Probability is favorable outcomes divided by all possible outcomes.";
  const batchTwoHints = (() => {
    if (kind === "ratio_table") {
      if (focus === "percent") return ["Write the percent as hundredths.", "Multiply the whole by that fraction."];
      if (focus === "convert") return ["Find the number of output units in one input unit.", "Multiply by the conversion factor."];
      if (focus === "unit_rate" || focus === "density") return ["Name the amount and the number of units.", "Divide to find the amount for one unit."];
      if (focus === "proportional_graph") return ["Check whether the graph passes through the origin.", "Divide y by x to find the constant multiplier."];
      return ["Write the two parts of the ratio.", "Multiply both parts by the same factor."];
    }
    if (kind === "expression") {
      if (focus === "order_ops") return ["Do multiplication before addition.", "Then add the remaining amount."];
      if (focus === "exponent" || focus === "exponent_rules" || focus === "rational_exponent") return ["Read what the exponent tells you to do.", "Apply the power or root rule."];
      if (focus === "write") return ["Count the equal groups.", "Add the extra amount after the groups."];
      if (focus === "evaluate") return ["Replace x with the given value.", "Multiply before adding."];
      if (focus === "distribute" || focus === "polynomial_multiply" || focus === "binomial") return ["Multiply each term by each needed term.", "Combine like terms after multiplying."];
      if (focus === "combine_like" || focus === "structure") return ["Group terms with the same variable part.", "Keep constants separate from variable terms."];
      if (focus === "rational_divide") return ["Keep the first fraction.", "Multiply by the reciprocal of the divisor."];
      if (focus === "difference_squares") return ["Look for two square terms being subtracted.", "Use one sum factor and one difference factor."];
      if (focus === "complete_square") return ["Take half of the x-coefficient.", "Add and subtract its square."];
      if (focus === "factor") return ["Find two numbers with the needed sum and product.", "Check by multiplying the factors."];
      if (focus === "remainder") return ["Find the zero of the divisor.", "Evaluate the polynomial at that input."];
    }
    if (kind === "function_family") {
      if (focus === "compare") return ["Use the same input in both rules.", "Compare the two outputs."];
      if (focus === "system" || focus === "intersection") return ["Set the outputs equal.", "Solve for the shared input and output."];
      if (focus === "table") return ["Substitute the input in the rule.", "Follow the operations in order."];
      if (focus === "growth") return ["Start with the initial amount.", "Multiply by the same factor at each step."];
      if (focus === "key_features" && text("family") === "piecewise") return ["Read each segment from left to right.", "Compare the y-values at its two endpoints."];
      if (focus === "shift") return ["Read the vertex from the rule.", "Remember the sign inside parentheses reverses the horizontal move."];
      if (focus === "inverse") return ["Swap the input and output.", "Solve the new equation for y."];
      if (focus === "asymptote") return ["Find where the denominator is zero.", "Use that input for the vertical line."];
      if (focus === "zeros") return ["Set the rule equal to zero.", "Solve for every input that works."];
      if (focus === "linear_vs_nonlinear") return ["Look at the power of x.", "A first-power rule has a constant rate of change."];
      if (focus === "stretch") return ["Find the amplitude from the outside factor.", "Use the inside factor to find the period."];
      if (focus === "perpendicular") return ["Start with the given slope.", "Take its negative reciprocal."];
      if (focus === "focus_directrix") return ["Find p = 1/(4a).", "Move p above and below the vertex."];
      if (focus === "complex_roots") return ["Isolate the squared expression.", "Use i when taking a square root of a negative number."];
      if (focus === "key_features" && ["quadratic", "absolute"].includes(text("family"))) return ["Read the vertex from the shifted form.", "The vertex is (h, k) in y = a(x − h)² + k."];
    }
    if (kind === "probability") {
      if (focus === "counting") return ["Ask whether switching the students makes a new committee.", "If order does not matter, count combinations."];
      if (focus === "expected_value") return ["Multiply each outcome by its chance.", "Add the weighted outcomes."];
      if (focus === "tree" || focus === "sample_space") return ["Trace the outcomes for both independent events.", "Multiply the chance for each event."];
      if (focus === "two_way") return ["Circle the group named after 'given'.", "Use that group's total as the denominator."];
      if (focus === "simulation") return ["Count the successes in the trials.", "Use the observed fraction as an estimate."];
      if (focus === "venn") return ["Locate the event in the circles.", "Compare its outcomes with the whole sample space."];
      if (focus === "sample_space") return ["List the possible outcomes.", "Count favorable outcomes and divide by the total."];
      return ["Count the favorable sectors.", "Divide by all equal sectors."];
    }
    if (kind === "transformation") return text("op") === "dilate"
      ? ["Mark the scale factor.", "Multiply both coordinates by it."]
      : text("op") === "reflect" ? ["Find the mirror line.", "Change only the coordinate across that line."]
        : text("op") === "rotate" ? ["Use the turn around the origin.", "Swap coordinates and use the correct sign."]
          : ["Find the translation amounts.", "Add them to every point."];
    if (kind === "solid_figure") {
      if (focus === "net") return ["Mark the side lengths of the face.", "Multiply length by width for its area."];
      if (focus === "cross_section") return ["Read the slice's two dimensions.", "Multiply them to find the slice area."];
      if (focus === "surface") return ["Find each outside face area.", "Add all outside faces."];
      if (focus === "rotation") return ["Identify the radius and height of the new cylinder.", "Use circular base area times height."];
      return ["Identify the base shape and dimensions.", "Multiply base area by height or apply the matching formula."];
    }
    if (kind === "circle_measure") {
      if (focus === "area") return ["Use the radius, not the diameter.", "Square the radius and multiply by π."];
      if (focus === "circumference") return ["Circumference measures around the edge.", "Multiply the radius by 2π."];
      if (focus === "sector") return ["Find what fraction of 360° the angle is.", "Take that fraction of the circle's area."];
      if (focus === "inscribed") return ["Use the central angle on the same arc.", "Take half of that angle."];
      if (focus === "tangent") return ["Mark the point where the tangent touches.", "The radius makes a right angle there."];
      if (focus === "equation") return ["Use the center as (h, k).", "Square the radius for the right side."];
      return ["Compare the radii.", "Lengths scale once; areas scale by the factor squared."];
    }
    if (kind === "right_triangle") {
      if (focus === "trig_ratio") return ["Find the hypotenuse.", "Use opposite divided by hypotenuse for sine."];
      if (focus === "cofunction") return ["Find the angle's complement to 90°.", "Switch sine and cosine for complementary angles."];
      if (focus === "law_of_cosines") return ["Mark the included angle.", "Use c² = a² + b² − 2ab cos C."];
      if (focus === "area_sine") return ["Use the two sides and included angle.", "Find ½ab sin C."];
      if (focus === "similar") return ["Compare a new side with its original.", "Divide new length by original length."];
      return ["Name the two legs.", "Square, add, and take the square root."];
    }
    if (kind === "proof_steps") return ["Read the exact statement to justify.", "Choose a theorem or property that makes it true."];
    if (kind === "unit_circle") {
      if (focus === "radian") return ["Use 180° = π radians.", "Multiply degrees by π/180°."];
      if (focus === "coordinates") return ["Locate the angle's quadrant.", "Read (cos θ, sin θ) with the correct signs."];
      if (focus === "symmetry") return ["Reflect the point across the x-axis.", "Keep x and reverse the sign of y."];
      if (focus === "identity") return ["Use the unit-circle equation x² + y² = 1.", "Replace x and y with cosine and sine."];
      return ["Split the angle into known angles.", "Use the sine sum formula."];
    }
    if (kind === "vector_plane") {
      if (text("view") === "complex") return ["Add the real parts.", "Add the coefficients of i."];
      if (focus === "magnitude") return ["Square each component.", "Add and take the square root."];
      if (focus === "conjugate") return ["Keep the real part.", "Reverse the imaginary sign."];
      if (focus === "multiply_i") return ["Multiply each term by i.", "Replace i² with −1."];
      if (focus === "scale") return ["Read the scalar.", "Multiply every component by it."];
      return ["Line up real and imaginary parts or matching components.", "Apply the same operation to each pair."];
    }
    if (kind === "matrix_grid") {
      if (text("op") === "determinant") return ["Multiply the main diagonal.", "Subtract the other diagonal product."];
      if (text("op") === "scale") return ["Read the scalar.", "Multiply every entry by it."];
      if (text("op") === "system") return ["Write both equations from the rows.", "Find values that satisfy both equations."];
      if (text("op") === "table") return ["Find the requested row.", "Read the entry in the requested column."];
      if (text("op") === "transform") return ["Pair each matrix row with the vector.", "Compute each row-by-column product."];
      return ["Pair each row of the first matrix with a column of the second.", "Add the products in each entry."];
    }
    if (kind === "rate_of_change") {
      if (focus === "secant") return ["Find both function values.", "Divide the output change by the input change."];
      if (focus === "definite") return ["Find an antiderivative.", "Subtract its value at the lower bound from its value at the upper bound."];
      if (focus === "antiderivative") return ["Raise each power by one.", "Divide by the new power and add + C."];
      if (focus === "derivative_rule") return ["Bring each exponent down as a factor.", "Lower each exponent by one."];
      if (focus === "limit") return ["Write the difference quotient.", "Simplify, then take the limit."];
      if (focus === "riemann") return ["Find the width of each interval.", "Use the left endpoint for each rectangle."];
      if (focus === "tangent") return ["Find the point on the curve.", "Use the derivative there as the slope."];
      if (focus === "extrema") return ["Find the derivative.", "Set it equal to zero and solve."];
      return ["Identify the function and input.", "Use the continuity or derivative rule asked."];
    }
    return HINTS[kind];
  })() as [string, string];
  const makeTask = (id: string, s: BatchTwoState) => {
    const answer = result(s);
    let labels: string[];
    let correct = 0;
    let right = `${promptFor(s)} The answer is ${answer}.`;
    if (focus === "compare" && kind === "function_family") {
      const x = s.degree ?? 2;
      const first = s.family === "quadratic"
        ? numeric(s, "a") * (x - numeric(s, "b")) ** 2 + numeric(s, "c")
        : numeric(s, "a") * x + numeric(s, "b");
      const secondValue = s.family === "quadratic" ? numeric(s, "second") * x : numeric(s, "c") * x + numeric(s, "second");
      labels = first === secondValue ? [String(first), String(first + 1), "They are equal"] : [String(first), String(secondValue), "They are equal"];
      correct = first === secondValue ? 2 : first > secondValue ? 0 : 1;
      right = first === secondValue ? `Both rules give ${first}, so they are equal.` : `${Math.max(first, secondValue)} is greater than ${Math.min(first, secondValue)}.`;
    } else if (kind === "function_family" && focus === "system") {
      const runDifference = Number(s.a) - Number(s.b);
      if (runDifference === 0) {
        labels = [answer, "x = 0, y = 0", "x = 1, y = 1"];
      } else {
        const x = (Number(s.second) - Number(s.c)) / runDifference;
        const y = Number(s.a) * x + Number(s.c);
        labels = [
          answer,
          `x = ${nlabel(x + 1)}, y = ${nlabel(y)}`,
          `x = ${nlabel(x)}, y = ${nlabel(y + 1)}`,
        ];
        right = `The lines meet at x = ${nlabel(x)} and y = ${nlabel(y)}.`;
      }
      correct = 0;
    } else if (kind === "function_family" && focus === "combine") {
      const input = Number(s.degree);
      const first = Number(s.a) * input + Number(s.b);
      const second = input + Number(s.c);
      labels = [answer, String(first + second), String(first + Number(s.c))];
      correct = 0;
    } else if (kind === "function_family" && focus === "inequality_region") {
      labels = [answer, answer === "yes" ? "no" : "yes", "on the boundary"];
      correct = 0;
      right = `${answer === "yes" ? "Yes" : "No"}, the point (${s.degree}, ${s.second}) is ${answer === "yes" ? "in" : "not in"} the shaded region.`;
    } else if (kind === "function_family" && focus === "table") {
      const slopeOnly = Number(s.a) * Number(s.degree);
      const addWithoutInput = Number(s.a) + Number(s.c);
      labels = [answer, String(slopeOnly), String(addWithoutInput)]
        .filter((label, index, all) => all.indexOf(label) === index)
        .slice(0, 3);
      correct = 0;
    } else if (kind === "ratio_table" && focus === "proportional_graph") {
      labels = [answer, result({ ...s, a: s.b, b: s.a }), `${answer} ${signedTerm(Number(s.c))}`.trim()]
        .filter((label, index, all) => all.indexOf(label) === index)
        .slice(0, 3);
      correct = 0;
    } else if (kind === "solid_figure" && focus === "net") {
      const [length = 0, width = 0, otherFace = 0] = s.values ?? [];
      labels = [answer, String(length + width), String(length * otherFace)]
        .filter((label, index, all) => all.indexOf(label) === index)
        .slice(0, 3);
      correct = 0;
    } else if (kind === "solid_figure" && focus === "surface") {
      const [x = 0, y = 0, z = 0] = s.values ?? [];
      labels = [answer, String(x * y * z), String(2 * (x * y + x * z))]
        .filter((label, index, all) => all.indexOf(label) === index)
        .slice(0, 3);
      correct = 0;
    } else if (kind === "ratio_table" && focus === "table") {
      const factor = Number(s.second ?? 2);
      const scaledA = Number(s.a) * factor;
      const scaledB = Number(s.b) * factor;
      labels = [`${scaledA}:${scaledB}`, `${Number(s.a) + 3}:${Number(s.b) + 3}`, `${s.a}:${s.b}`];
      correct = 0;
      right = `Multiply both parts by ${factor}: ${s.a}:${s.b} becomes ${scaledA}:${scaledB}.`;
    } else if (kind === "expression" && focus === "evaluate") {
      const a = Number(s.a);
      const b = Number(s.b);
      const c = Number(s.c);
      labels = [answer, String(a + b * c), String(a * b + c)]
        .filter((label, index, all) => all.indexOf(label) === index)
        .slice(0, 3);
      correct = 0;
    } else if (kind === "expression" && focus === "rational_divide") {
      const numerator = Number(s.a);
      const denominator = Number(s.b);
      const divisor = Number(s.c);
      labels = [answer, topicFraction(numerator, denominator), topicFraction(2 * numerator, denominator * divisor)];
      correct = 0;
    } else if (kind === "expression" && focus === "exponent") {
      const base = Number(s.a);
      const power = Number(s.b);
      labels = [answer, String(base ** (power - 1)), String(base ** (power + 1))];
      correct = 0;
    } else if (kind === "expression" && focus === "order_ops") {
      const a = Number(s.a);
      const b = Number(s.b);
      const c = Number(s.c);
      labels = [answer, String((a + b) * c), String(a * b + c)]
        .filter((label, index, all) => all.indexOf(label) === index)
        .slice(0, 3);
      correct = 0;
    } else if (kind === "circle_measure" && focus === "similar") {
      const lengthScale = topicFraction(Number(s.second), Number(s.a));
      const areaScale = topicFraction(Number(s.second) ** 2, Number(s.a) ** 2);
      labels = [`circumference × ${lengthScale}; area × ${areaScale}`, `circumference × ${areaScale}; area × ${lengthScale}`, `both × ${lengthScale}`];
      correct = 0;
      right = `The radius changes from ${s.a} to ${s.second}, so the scale factor is ${lengthScale}; circumference scales by ${lengthScale} and area by ${areaScale}.`;
    } else if (kind === "unit_circle" && focus === "identity") {
      labels = ["1", "0.5", "2"];
      correct = 0;
    } else if (kind === "matrix_grid" && text("op") === "table") {
      const matrix = s.a as number[][];
      labels = [String(matrix[0][1]), String(matrix[1][0]), String(matrix[1][1])];
      correct = 0;
      right = `The first row is [${matrix[0][0]}, ${matrix[0][1]}], so row 1, column 2 is ${matrix[0][1]}.`;
    } else if (focus === "linear_vs_nonlinear" && kind === "function_family") {
      labels = [answer, answer === "linear" ? "nonlinear" : "linear", "both"];
      right = `The rule is ${answer} because its input is ${answer === "linear" ? "to the first power" : "not to the first power"}.`;
      correct = 0;
    } else if (kind === "circle_measure" && focus === "tangent") {
      labels = ["90°", "45°", "180°"];
      correct = 0;
    } else if (kind === "proof_steps") {
      const distractors: Record<string, string[]> = {
        triangle_sum: ["Vertical angles are congruent", "Pythagorean theorem"],
        pythagorean_area: ["Triangle angle-sum theorem", "Isosceles triangle base-angle theorem"],
        polynomial_identity: ["Difference of squares identity", "Distributive property"],
        linear_equation_steps: ["Multiplication property of equality", "Vertical angles are congruent"],
        isosceles_base: ["Triangle angle-sum theorem", "Exterior angle theorem"],
        parallelogram_diagonals: ["Opposite angles are congruent", "Adjacent angles are supplementary"],
        vertical_angles: ["Adjacent angles form a straight line", "Triangle angle-sum theorem"],
        construct_perpendicular_bisector: [`PB = ${Number(s.a) + 1} cm`, `PB = ${Math.max(1, Number(s.a) - 1)} cm`],
      };
      labels = [answer, ...(distractors[String(s.theorem)] ?? ["A definition", "A different theorem"])];
      correct = 0;
    } else if (kind === "probability" && (s.view === "tree" || s.view === "sample_space")) {
      const outcomes = Number(s.a);
      const secondOutcomes = Number(s.second ?? 1);
      labels = [
        answer,
        topicFraction(Number(s.b) * secondOutcomes + outcomes, outcomes * secondOutcomes),
        topicFraction(Number(s.b), outcomes),
      ].filter((label, index, all) => all.indexOf(label) === index);
      correct = 0;
    } else if (kind === "function_family" && focus === "growth") {
      const start = Number(s.a);
      const factor = Number(s.second);
      const steps = Number(s.degree);
      const additive = start + (factor - 1) * steps;
      const nearbyMultiplier = start * (factor + 1) ** steps;
      labels = [answer, nlabel(additive), nlabel(nearbyMultiplier)];
      correct = 0;
    } else if (kind === "function_family" && focus === "key_features" && s.family === "piecewise") {
      const [increasing = [0, 0, 0, 0], constant = [0, 0, 0, 0], decreasing = [0, 0, 0, 0]] = s.pieces ?? [];
      labels = [answer, "up on every interval", "down, flat, up"];
      right = `It rises from x = ${increasing[0]} to ${increasing[2]}, stays flat from x = ${constant[0]} to ${constant[2]}, then falls from x = ${decreasing[0]} to ${decreasing[2]} (${answer}).`;
      correct = 0;
    } else if (kind === "probability" && s.view === "counting") {
      const n = s.n ?? Number(s.a);
      const r = s.r ?? Number(s.b);
      let permutations = 1;
      for (let value = n - r + 1; value <= n; value += 1) permutations *= value;
      labels = [answer, String(permutations), String(n)];
      correct = 0;
    } else if (kind === "probability" && s.view === "venn") {
      const overlap = Number(s.c ?? 0);
      labels = [
        answer,
        topicFraction(Number(s.b) + Number(s.second ?? 0), Number(s.a)),
        topicFraction(Number(s.b) + Number(s.second ?? 0) - 2 * overlap, Number(s.a)),
      ].filter((label, index, all) => all.indexOf(label) === index);
      correct = 0;
    } else if (kind === "rate_of_change" && s.view === "continuity") {
      labels = [answer, "No, it has a break", "There is not enough information"];
      correct = 0;
    } else if (kind === "rate_of_change" && s.view === "derivative_rule" && s.rule !== "chain") {
      const [quadratic = 0, linear = 0, constant = 0] = s.values ?? [];
      labels = [answer, nlabel(quadratic * Number(s.a) + linear), nlabel(Number(answer) + constant)];
      correct = 0;
    } else if (kind === "rate_of_change" && s.view === "limit") {
      const [cubic = 0, quadratic = 0, linear = 0] = s.values ?? [];
      const x = Number(s.a);
      const functionValue = cubic * x ** 3 + quadratic * x ** 2 + linear * x;
      labels = [answer, nlabel(functionValue), nlabel(3 * cubic * x ** 3)];
      correct = 0;
    } else if (kind === "rate_of_change" && s.view === "riemann") {
      const [cubic = 0, quadratic = 0, linear = 0] = s.values ?? [];
      const count = Math.max(1, Math.round(Number(s.second ?? 4)));
      const start = Number(s.a);
      const width = Number(s.b) / count;
      const f = (x: number) => cubic * x ** 3 + quadratic * x ** 2 + linear * x;
      const leftAreas = Array.from({ length: count }, (_, index) => f(start + index * width) * width);
      const rightSum = Array.from({ length: count }, (_, index) => f(start + (index + 1) * width) * width)
        .reduce((sum, area) => sum + area, 0);
      const withoutLastRectangle = leftAreas.slice(0, -1).reduce((sum, area) => sum + area, 0);
      labels = [answer, nlabel(rightSum), nlabel(withoutLastRectangle)];
      correct = 0;
    } else if (kind === "rate_of_change" && s.view === "definite") {
      const [quadratic = 0, linear = 0, constant = 0] = s.values ?? [];
      const lower = Number(s.a);
      const upper = Number(s.b);
      const f = (x: number) => quadratic * x ** 2 + linear * x + constant;
      const primitive = (x: number) => quadratic * x ** 3 / 3 + linear * x ** 2 / 2 + constant * x;
      labels = [answer, nlabel(f(upper) - f(lower)), nlabel(primitive(upper) + primitive(lower))];
      correct = 0;
    } else if (kind === "rate_of_change" && s.view === "secant") {
      const [x3 = 0, x2 = 0, x1 = 0] = s.values ?? [];
      const f = (x: number) => x3 * x ** 3 + x2 * x ** 2 + x1 * x;
      const firstOutput = f(Number(s.a));
      const secondOutput = f(Number(s.xEnd));
      labels = [answer, nlabel((firstOutput + secondOutput) / 2), nlabel(secondOutput - firstOutput)];
      correct = 0;
      right = `The average rate of change is [${secondOutput} − ${firstOutput}] ÷ (${s.xEnd} − ${s.a}) = ${answer}.`;
    } else {
      const candidates = [1, -1, 2, -2, 3, -3, 4, -4].map((delta) => result(stateFor(delta)))
        .filter((value) => !/\b(?:NaN|Infinity|undefined)\b/i.test(value))
        .filter((value) => hasNegativeInput || !/^[-−]\d/.test(value));
      labels = [answer, ...candidates.filter((value) => value !== answer && ![answer].includes(value))].filter((value, index, all) => all.indexOf(value) === index).slice(0, 3);
      if (labels.length < 3) {
        for (const fallback of ["The other value", "No change"]) {
          if (!labels.includes(fallback)) labels.push(fallback);
          if (labels.length === 3) break;
        }
      }
      correct = labels.indexOf(answer);
    }
    if (kind === "probability" && s.view === "counting") {
      const n = s.n ?? Number(s.a);
      const r = s.r ?? Number(s.b);
      right = `${n}C${r} = ${answer} different committees because order does not matter.`;
    } else if (kind === "probability" && s.view === "venn") {
      right = `P(A or B) = (${s.b} + ${s.second} − ${s.c})/${s.a} = ${answer}.`;
    } else if (kind === "transformation") {
      right = `The image points are ${(s.imagePoints ?? []).map(([x, y]) => `(${x}, ${y})`).join(", ")}.`;
    } else if (kind === "right_triangle" && focus === "trig_ratio") {
      right = `sin θ = ${answer}.`;
    } else if (kind === "rate_of_change" && s.view === "definite") {
      right = `The definite integral from ${s.a} to ${s.b} is ${answer}.`;
    } else if (kind === "rate_of_change" && s.view === "antiderivative") {
      right = `An antiderivative is ${answer}.`;
    } else if (kind === "rate_of_change" && s.view === "derivative_rule") {
      right = `The derivative is ${answer}.`;
    } else if (kind === "function_family" && focus === "growth") {
      right = `After ${s.degree} steps, the amount is ${answer}.`;
    }
    return task(segmentId, kind, id, promptFor(s), labels.map((label) => ({ label, state: { ...s, showAnswer: false, answer: undefined } })), correct, right, { ...s, showAnswer: false }, batchTwoHints);
  };
  const misconceptionCopy: Record<BatchTwoKind, [string, string, string, string]> = {
    ratio_table: ["A ratio of 3:5 becomes 6:8 if we add 3 to each part.", "Adding the same number does not keep the ratio equal; both parts must be multiplied by the same factor.", "The two quantities keep the same multiplier.", "Multiply both parts of 3:5 by 2 to get 6:10."],
    expression: ["When expanding 3(x + 2), the result is 3x + 2.", "The 3 multiplies both terms, so the constant term is 6.", "Distribute to every term inside the parentheses.", "3(x + 2) = 3x + 6."],
    function_family: ["The graph of y = (x − 3)² shifts left 3.", "The subtraction inside the input moves the graph right, not left.", "Read the sign inside the parentheses in the opposite direction.", "The vertex moves to (3, 0), so the graph shifts right 3."],
    probability: ["After five heads, tails is more likely on the next fair toss.", "Each fair toss is independent, so the next toss still has a one-half chance.", "Past tosses do not change the next toss.", "The next toss has equal chances of heads and tails."],
    transformation: ["Reflecting a point over the y-axis changes its y-coordinate.", "A y-axis reflection changes x to its opposite and leaves y unchanged.", "Only the coordinate across the mirror line changes sign.", "Reflect (x, y) to (−x, y)."],
    solid_figure: ["A cone's volume is πr²h.", "A cone is one third of a cylinder with the same base and height.", "Use one third of the matching cylinder's volume.", "V = ⅓πr²h."],
    circle_measure: ["A circle's area is 2πr.", "2πr measures the distance around; area uses πr².", "Area counts the inside of the circle.", "Use A = πr²."],
    right_triangle: ["The hypotenuse length is c = a + b.", "The hypotenuse is found with the square root of a² + b².", "Square the legs, add, then take the square root.", "For legs 3 and 4, c = √(9 + 16) = 5."],
    proof_steps: ["SSA proves every pair of triangles congruent.", "Two sides and a non-included angle do not guarantee one triangle.", "Use a valid congruence rule such as SSS, SAS, ASA, or AAS.", "SSA is not a general triangle-congruence rule."],
    unit_circle: ["Cosine is the y-coordinate on the unit circle.", "Cosine is x and sine is y for a point on the unit circle.", "Read the horizontal coordinate for cosine.", "The unit-circle point is (cos θ, sin θ)."],
    vector_plane: ["The magnitude of ⟨3, 4⟩ is 7.", "Magnitude is √(3² + 4²), which is 5.", "Square each component before adding.", "|⟨3, 4⟩| = √25 = 5."],
    matrix_grid: ["Multiply matrices entry by entry.", "Matrix multiplication uses row-by-column dot products.", "Take one row and one column at a time.", "The top-left product entry is the first row dotted with the first column."],
    rate_of_change: ["The derivative of x³ is 3x³.", "The power rule lowers the exponent by one: 3x².", "Multiply by the exponent, then lower the exponent.", "d/dx(x³) = 3x²."],
    logic_graph: ["F → F is false.", "An implication is true when its premise is false.", "Check the claim against every stated case.", "F → F is true."],
    finance_ledger: ["Subtract digits without regrouping.", "Keep each amount in cents and regroup across place values.", "Track each rate and amount separately.", "Use exact cents and apply each rate to its stated amount."],
  };
  let [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = misconceptionCopy[kind];
  if (kind === "expression" && focus === "order_ops") {
    const correctValue = Number(demo.a) + Number(demo.b) * Number(demo.c);
    const wrongValue = (Number(demo.a) + Number(demo.b)) * Number(demo.c);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Does ${demo.a} + ${demo.b} × ${demo.c} equal ${wrongValue} when we add first?`,
      `Multiply first: ${demo.a} + ${Number(demo.b) * Number(demo.c)} = ${correctValue}, not ${wrongValue}.`,
      "Right. Multiply before adding.",
      `${demo.a} + ${demo.b} × ${demo.c} = ${demo.a} + ${Number(demo.b) * Number(demo.c)} = ${correctValue}.`,
    ];
  } else if (kind === "expression" && focus === "exponent_rules") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is x^${demo.b} × x^${demo.c} equal to x^${Number(demo.b) * Number(demo.c)}?`,
      `For matching bases, add exponents: x^${demo.b} × x^${demo.c} = x^${Number(demo.b) + Number(demo.c)}, not x^${Number(demo.b) * Number(demo.c)}.`,
      "Right. Keep the base and add the exponents.",
      `x^${demo.b} × x^${demo.c} = x^(${demo.b} + ${demo.c}) = x^${Number(demo.b) + Number(demo.c)}.`,
    ];
  } else if (kind === "expression" && (focus === "binomial" || focus === "polynomial_multiply")) {
    const other = focus === "binomial" ? Number(demo.c) : Number(demo.b);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Does (x + ${demo.a})(x + ${other}) equal x² + ${Number(demo.a) * other}?`,
      `Multiply every term: ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(demo.a) + other, variable: "x" }, { coefficient: Number(demo.a) * other }])}; the middle term is needed.`,
      "Right. Multiply each term in the first factor by each term in the second.",
      `(x + ${demo.a})(x + ${other}) = ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(demo.a) + other, variable: "x" }, { coefficient: Number(demo.a) * other }])}.`,
    ];
  } else if (kind === "expression" && focus === "exponent") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is ${demo.a}^${demo.b} equal to ${Number(demo.a) * Number(demo.b)} because we multiply the base and exponent?`,
      `${demo.a}^${demo.b} means multiply ${demo.a} by itself ${demo.b} times: ${result(demo)}, not ${Number(demo.a) * Number(demo.b)}.`,
      "Right. The exponent tells how many equal factors to multiply.",
      `${Array.from({ length: Math.min(Number(demo.b), 8) }, () => String(demo.a)).join(" × ")} = ${result(demo)}.`,
    ];
  } else if (kind === "expression" && focus === "distribute" && demo.variable) {
    const expanded = result(demo);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is ${demo.a}(${demo.variable} + ${demo.b}) equal to ${demo.a}${demo.variable} + ${demo.b}?`,
      `No. Multiply both terms by ${demo.a}: ${demo.a}${demo.variable} + ${Number(demo.a) * Number(demo.b)}. The constant is ${Number(demo.a) * Number(demo.b)}, not ${demo.b}.`,
      "Right. Multiply the outside number by every term inside the parentheses.",
      `${demo.a}(${demo.variable} + ${demo.b}) = ${demo.a}${demo.variable} + ${Number(demo.a) * Number(demo.b)} = ${expanded}.`,
    ];
  } else if (kind === "expression" && focus === "distribute") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is ${demo.a}(${demo.b} + ${demo.c}) equal to ${demo.a} × ${demo.b} + ${demo.c}?`,
      `Multiply ${demo.a} by both terms: ${demo.a} × ${demo.b} + ${demo.a} × ${demo.c} = ${result(demo)}.`,
      "Right. The outside factor multiplies every term inside the parentheses.",
      `${demo.a}(${demo.b} + ${demo.c}) = ${Number(demo.a) * Number(demo.b)} + ${Number(demo.a) * Number(demo.c)} = ${result(demo)}.`,
    ];
  } else if (kind === "expression" && focus === "exponent_rules") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is x^${demo.b} × x^${demo.c} equal to x^${Number(demo.b) * Number(demo.c)}?`,
      `Keep the base and add the exponents: x^${demo.b} × x^${demo.c} = x^${Number(demo.b) + Number(demo.c)}.`,
      "Right. When powers have the same base, add the exponents.",
      `x^${demo.b} × x^${demo.c} = x^(${demo.b} + ${demo.c}) = x^${Number(demo.b) + Number(demo.c)}.`,
    ];
  } else if (kind === "expression" && focus === "write") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Does ${demo.a} groups of x and ${demo.b} more make ${formatMathExpression([{ coefficient: Number(demo.a), variable: "x" }, { coefficient: Number(demo.b), variable: "x" }])}?`,
      `The extra ${demo.b} is a constant, not more groups of x; the expression is ${result(demo)}.`,
      "Right. Keep the groups of x separate from the extra amount.",
      `${demo.a} groups of x give ${formatCoefficientTerm(Number(demo.a), "x")}; add ${demo.b} to get ${result(demo)}.`,
    ];
  } else if (kind === "expression" && focus === "evaluate") {
    const correctValue = Number(demo.a) * Number(demo.c) + Number(demo.b);
    const wrongValue = Number(demo.a) * Number(demo.b) + Number(demo.c);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `If x = ${demo.c}, is ${formatMathExpression([{ coefficient: Number(demo.a), variable: "x" }, { coefficient: Number(demo.b) }])} equal to ${wrongValue}?`,
      `Substitute ${demo.c} for x: ${demo.a} × ${demo.c} + ${demo.b} = ${correctValue}, not ${wrongValue}.`,
      "Right. Replace x with its value, then multiply and add.",
      `${demo.a}(${demo.c}) + ${demo.b} = ${correctValue}.`,
    ];
  } else if (kind === "expression" && (focus === "structure" || focus === "combine_like")) {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Can ${formatMathExpression([{ coefficient: Number(demo.a), variable: "x" }, { coefficient: Number(demo.b) }, { coefficient: Number(demo.c) }])} be combined into ${formatCoefficientTerm(Number(demo.a) + Number(demo.b) + Number(demo.c), "x")}?`,
      "Only terms with the same variable part can combine; the constants stay separate from the x-term.",
      "Right. Combine like terms, and keep constants and x-terms in their own groups.",
      `${formatMathExpression([{ coefficient: Number(demo.a), variable: "x" }, { coefficient: Number(demo.b) }, { coefficient: Number(demo.c) }])} = ${formatMathExpression([{ coefficient: Number(demo.a), variable: "x" }, { coefficient: Number(demo.b) + Number(demo.c) }])}.`,
    ];
  } else if (kind === "expression" && focus === "rational_divide") {
    const answer = result(demo);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For ${demo.a}/${demo.b} ÷ ${demo.c}, should we multiply by ${demo.c} instead of its reciprocal?`,
      `Divide by ${demo.c} by multiplying by 1/${demo.c}; the reduced answer is ${answer}.`,
      "Right. Keep the first fraction and multiply by the reciprocal of the divisor.",
      `${demo.a}/${demo.b} ÷ ${demo.c} = ${demo.a}/${demo.b} × 1/${demo.c} = ${answer}.`,
    ];
  } else if (kind === "expression" && focus === "complete_square") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(demo.b), variable: "x" }, { coefficient: Number(demo.c) }])} equal to (x + ${Number(demo.b) / 2})²?`,
      `The square adds ${Number(demo.b) ** 2 / 4}; balance it with the constant term. The equivalent form is ${result(demo)}.`,
      "Right. Add and subtract the same amount to keep the expression equal.",
      `Half of ${demo.b} is ${Number(demo.b) / 2}; complete the square to get ${result(demo)}.`,
    ];
  } else if (kind === "expression" && focus === "rational_exponent") {
    const rootName = Number(demo.c) === 2 ? "square root" : Number(demo.c) === 3 ? "cube root" : `${demo.c}th root`;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is ${demo.a}^(${demo.b}/${demo.c}) equal to ${demo.a} × ${demo.b}/${demo.c}?`,
      `A fractional exponent means take a root and then a power: ${demo.a}^(${demo.b}/${demo.c}) = ${result(demo)}, not ${demo.a} × ${demo.b}/${demo.c}.`,
      "Right. Use the denominator as a root and the numerator as a power.",
      `Rewrite ${demo.a}^(${demo.b}/${demo.c}) as the ${rootName} of ${demo.a}^${demo.b}; the value is ${result(demo)}.`,
    ];
  } else if (kind === "expression" && focus === "remainder") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is the remainder of ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(demo.b), variable: "x" }, { coefficient: Number(demo.c) }])} divided by x − ${demo.a} always zero?`,
      `Evaluate p(${demo.a}): ${evaluateQuadraticAt(Number(demo.a), Number(demo.b), Number(demo.c))} = ${result(demo)}, so the remainder is not zero.`,
      "Right. The remainder theorem says the remainder is p(a), not always zero.",
      `Substitute x = ${demo.a}: p(${demo.a}) = ${evaluateQuadraticAt(Number(demo.a), Number(demo.b), Number(demo.c))} = ${result(demo)}.`,
    ];
  } else if (kind === "expression" && focus === "difference_squares") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is x² − ${Number(demo.b) ** 2} equal to (x − ${demo.b})²?`,
      `A difference of squares factors as (x − ${demo.b})(x + ${demo.b}), not a squared difference.`,
      "Right. Use opposite signs in the two factors.",
      `x² − ${Number(demo.b) ** 2} = (x − ${demo.b})(x + ${demo.b}).`,
    ];
  } else if (kind === "expression" && focus === "factor") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Does ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(demo.b), variable: "x" }, { coefficient: Number(demo.c) }])} factor as (x + ${demo.b})(x + ${demo.c})?`,
      `The factor constants must add to ${demo.b} and multiply to ${demo.c}; the correct factors are ${result(demo)}.`,
      "Right. Check the factors by adding and multiplying their constants.",
      `${result(demo)} gives constants whose sum is ${demo.b} and product is ${demo.c}.`,
    ];
  } else if (kind === "function_family" && focus === "shift") {
    const shift = Number(demo.b);
    const verticalShift = Number(demo.c);
    const direction = shift < 0 ? "left" : "right";
    const oppositeDirection = shift < 0 ? "right" : "left";
    const verticalDirection = verticalShift < 0 ? "down" : "up";
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Does y = ${shiftedPolynomial(1, shift, verticalShift)} shift ${oppositeDirection} ${Math.abs(shift)}?`,
      `The vertex is (${demo.b}, ${demo.c}); ${shiftedX(shift)} shifts the graph ${direction} ${Math.abs(shift)}.`,
      "Right. The sign inside the parentheses points the shift in the opposite direction.",
      `Read the vertex (${demo.b}, ${demo.c}); the graph shifts ${direction} ${Math.abs(shift)} and ${verticalDirection} ${Math.abs(verticalShift)}.`,
    ];
  } else if (kind === "function_family" && focus === "linear_vs_nonlinear") {
    const rule = shiftedLinear(Number(demo.a), Number(demo.b), Number(demo.c));
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is y = ${rule} nonlinear because it has a coefficient?`,
      "A coefficient does not make a rule nonlinear; the input is only to the first power.",
      "Right. A linear rule has a constant rate of change.",
      `The rule y = ${rule} is linear because x is not squared.`,
    ];
  } else if (kind === "function_family" && focus === "compare") {
    const x = Number(demo.degree);
    const first = demo.family === "quadratic"
      ? Number(demo.a) * (x - Number(demo.b)) ** 2 + Number(demo.c)
      : Number(demo.a) * x + Number(demo.b);
    const secondValue = demo.family === "quadratic" ? Number(demo.second) * x : Number(demo.c) * x + Number(demo.second);
    const firstWork = demo.family === "quadratic"
      ? shiftedPolynomial(Number(demo.a), Number(demo.b), Number(demo.c), 2, "1")
      : `${demo.a} × 2 ${signedTerm(Number(demo.b))}`;
    const secondWork = demo.family === "quadratic" ? `${demo.second} × 1` : `${demo.c} × 2 ${signedTerm(Number(demo.second))}`;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `At x = ${x}, is the output ${Math.min(first, secondValue)} greater than ${Math.max(first, secondValue)}?`,
      `At x = ${x}, the rules give ${first} and ${secondValue}; ${Math.max(first, secondValue)} is greater.`,
      "Right. Substitute the same x-value in both rules, then compare.",
      `At x = ${x}, ${firstWork} = ${first} and ${secondWork} = ${secondValue}.`,
    ];
  } else if (kind === "function_family" && focus === "combine") {
    const input = Number(demo.degree);
    const inner = input + Number(demo.c);
    const output = Number(demo.a) * inner + Number(demo.b);
    const wrong = Number(demo.a) * input + Number(demo.b) + input + Number(demo.c);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For f(x) = ${formatMathExpression([{ coefficient: Number(demo.a), variable: "x" }, { coefficient: Number(demo.b) }])} and g(x) = x + ${demo.c}, is f(g(${input})) equal to f(${input}) + g(${input}) = ${wrong}?`,
      `First g(${input}) = ${inner}; then f(${inner}) = ${output}. Composition means one function's output becomes the next input.`,
      "Right. Evaluate the inside function first, then substitute its output into the outside function.",
      `g(${input}) = ${input} + ${demo.c} = ${inner}; f(${inner}) = ${demo.a} × ${inner} + ${demo.b} = ${result(demo)}.`,
    ];
  } else if (kind === "function_family" && focus === "inequality_region") {
    const x = Number(demo.degree);
    const boundary = Number(demo.a) * x + Number(demo.c);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For y ≥ ${formatMathExpression([{ coefficient: Number(demo.a), variable: "x" }, { coefficient: Number(demo.c) }])}, is the point (${x}, ${demo.second}) below the boundary line?`,
      `At x = ${x}, the boundary y-value is ${boundary}; the point's y-value is ${demo.second}, so it is above the line.`,
      "Right. Substitute the point's x-value, then compare its y-value with the boundary.",
      `At x = ${x}, the boundary is ${demo.a} × ${x} + ${demo.c} = ${boundary}; ${demo.second} is above it.`,
    ];
  } else if (kind === "function_family" && focus === "key_features" && demo.family === "piecewise") {
    const pieces = demo.pieces ?? [];
    const [[x1 = 0, y1 = 0, x2 = 0, y2 = 0] = [], [x3 = 0, y3 = 0, x4 = 0, y4 = 0] = [], [x5 = 0, y5 = 0, x6 = 0, y6 = 0] = []] = pieces;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `From (${x1}, ${y1}) to (${x2}, ${y2}), then to (${x4}, ${y4}) and (${x6}, ${y6}), does the graph increase on every interval?`,
      `No. It rises from ${y1} to ${y2}, stays at ${y3} from x = ${x3} to x = ${x4}, then falls from ${y5} to ${y6}.`,
      "Right. A rising segment increases, a flat segment stays constant, and a falling segment decreases.",
      `From x = ${x1} to ${x2}, y goes ${y1} to ${y2}: it increases. From ${x3} to ${x4}, y stays ${y3}: it is constant. From ${x5} to ${x6}, y goes ${y5} to ${y6}: it decreases.`,
    ];
  } else if (kind === "function_family" && focus === "growth") {
    const start = Number(demo.a);
    const factor = Number(demo.second);
    const first = start * factor;
    const next = first * factor;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `If a quantity starts at ${start} and is multiplied by ${factor} each step, does it grow by the same amount ${first - start} each time?`,
      `It multiplies by ${factor}: ${start}, ${first}, ${next}. The increases are not the same.`,
      "Right. Exponential growth multiplies by the same factor, not adds the same amount.",
      `${start} × ${factor} = ${first}; then ${first} × ${factor} = ${next}.`,
    ];
  } else if (kind === "function_family" && focus === "table") {
    const answer = Number(demo.a) * (Number(demo.degree) - Number(demo.b)) + Number(demo.c);
    const rule = shiftedLinear(Number(demo.a), Number(demo.b), Number(demo.c));
    const calculation = shiftedLinear(
      Number(demo.a),
      Number(demo.b),
      Number(demo.c),
      String(Number(demo.degree)),
    );
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For y = ${rule}, is y just ${demo.a} when x = ${demo.degree}?`,
      `Substitute x = ${demo.degree}: ${calculation} = ${answer}.`,
      "Right. Use the input in the rule, then follow the operations.",
      `Put ${demo.degree} in for x and calculate ${calculation} = ${answer}.`,
    ];
  } else if (kind === "function_family" && focus === "system") {
    const first = Number(demo.a) + Number(demo.c);
    const second = Number(demo.b) + Number(demo.second);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `At x = 1, do y = ${formatCoefficientTerm(Number(demo.a), "x")} ${signedTerm(Number(demo.c))} and y = ${formatCoefficientTerm(Number(demo.b), "x")} ${signedTerm(Number(demo.second))} meet at (${first}, ${second})?`,
      `They meet when both coordinates match. Set the rules equal: ${formatCoefficientTerm(Number(demo.a), "x")} ${signedTerm(Number(demo.c))} = ${formatCoefficientTerm(Number(demo.b), "x")} ${signedTerm(Number(demo.second))}; the intersection is ${result(demo)}.`,
      "Right. At an intersection, both rules have the same x and y.",
      `Set ${formatCoefficientTerm(Number(demo.a), "x")} ${signedTerm(Number(demo.c))} equal to ${formatCoefficientTerm(Number(demo.b), "x")} ${signedTerm(Number(demo.second))}, solve for x, then find y: ${result(demo)}.`,
    ];
  } else if (kind === "function_family" && focus === "zeros") {
    const polynomial = shiftedPolynomial(
      Number(demo.a),
      Number(demo.b),
      Number(demo.c),
      demo.family === "cubic" ? 3 : 2,
    );
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Does x = ${demo.b} always make y = ${polynomial} equal zero?`,
      `At x = ${demo.b}, y = ${polynomial} equals ${demo.c}; solve the full equation; the zeros are ${result(demo)}.`,
      "Right. A zero is an input where the whole rule equals zero.",
      `Set y = ${polynomial} equal to zero and solve: ${result(demo)}.`,
    ];
  } else if (kind === "function_family" && focus === "intersection") {
    if (demo.family === "exponential") {
      const base = Number(demo.second);
      const roots = result(demo).match(/x = ([\d.]+) or ([\d.]+)/);
      const secondX = Number(roots?.[2] ?? 1);
      const sharedOutput = base * secondX;
      [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
        `Do y = ${base}ˣ and y = ${formatCoefficientTerm(base, "x")} meet only at x = 2?`,
        `At x = 1 both outputs are ${base}; they meet again at x = ${secondX}, where both outputs are ${sharedOutput}.`,
        "Right. Check every input where the two rules give the same output.",
        `Set ${base}ˣ equal to ${formatCoefficientTerm(base, "x")}. The solutions are ${result(demo)}.`,
      ];
    } else if (demo.family === "sqrt") {
      [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
        `Does y = √x meet y = ${demo.second} at x = ${demo.second}?`,
        `Square ${demo.second} to get x = ${Number(demo.second) ** 2}; the intersection is ${result(demo)}.`,
        "Right. Squaring the y-value gives the matching x-value.",
        `Set √x = ${demo.second} and square both sides: ${result(demo)}.`,
      ];
    } else {
      [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
        `Do y = (x − ${demo.b})² + ${demo.c} and y = ${formatCoefficientTerm(Number(demo.second), "x")} meet only at x = ${demo.second}?`,
        `Set the outputs equal and solve; the intersections are ${result(demo)}.`,
        "Right. Intersections happen where the two rules have equal outputs.",
        `Set (x − ${demo.b})² + ${demo.c} equal to ${formatCoefficientTerm(Number(demo.second), "x")} and solve: ${result(demo)}.`,
      ];
    }
  } else if (kind === "function_family" && focus === "inverse") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is the inverse of y = ${formatCoefficientTerm(Number(demo.a), "x")} ${signedTerm(Number(demo.c))} the same rule?`,
      `Swap x and y, then solve for y; the inverse is ${result(demo)}, not the original rule.`,
      "Right. An inverse undoes the original rule.",
      `Start with y = ${formatCoefficientTerm(Number(demo.a), "x")} ${signedTerm(Number(demo.c))}; swap x and y and isolate y to get ${result(demo)}.`,
    ];
  } else if (kind === "function_family" && focus === "asymptote") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For a denominator x − ${demo.b}, is the vertical asymptote x = 0?`,
      `Set the denominator to zero: x − ${demo.b} = 0, so the asymptote is x = ${demo.b}.`,
      "Right. A vertical asymptote occurs where the denominator is zero.",
      `Solve x − ${demo.b} = 0 to find x = ${demo.b}.`,
    ];
  } else if (kind === "function_family" && focus === "stretch") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For y = ${demo.a} sin(${formatCoefficientTerm(Number(demo.second), "x")}) + ${demo.c}, does ${demo.a} move the graph left by ${demo.a}?`,
      `${demo.a} changes the amplitude to ${Math.abs(Number(demo.a))}; the period is ${360 / Number(demo.second)}°, so it does not move the graph left.`,
      "Right. The number outside sine changes the amplitude.",
      `The amplitude is |${demo.a}| = ${Math.abs(Number(demo.a))}; the period is 360° ÷ ${demo.second} = ${360 / Number(demo.second)}°.`,
    ];
  } else if (kind === "function_family" && focus === "perpendicular") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `If a line has slope ${demo.a}, does a perpendicular line also have slope ${demo.a}?`,
      `Perpendicular slopes are negative reciprocals: ${demo.a} becomes ${result(demo)}.`,
      "Right. Flip the slope and change its sign.",
      `${demo.a} × ${result(demo)} = −1, so the perpendicular slope is ${result(demo)}.`,
    ];
  } else if (kind === "function_family" && focus === "focus_directrix") {
    const p = 1 / (4 * Number(demo.a));
    const polynomial = shiftedPolynomial(Number(demo.a), Number(demo.b), Number(demo.c));
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For y = ${polynomial}, is the focus at the vertex (${demo.b}, ${demo.c})?`,
      `The focus is p = 1/(4a) = ${p} above the vertex; the directrix is ${p} below it: ${result(demo)}.`,
      "Right. The focus and directrix lie the same distance from the vertex on opposite sides.",
      `Use p = 1/(4 × ${demo.a}) = ${p}; move p from (${demo.b}, ${demo.c}) to locate both: ${result(demo)}.`,
    ];
  } else if (kind === "function_family" && focus === "complex_roots") {
    const root = Math.sqrt(Math.abs(Number(demo.c) / Number(demo.a)));
    const polynomial = shiftedPolynomial(Number(demo.a), Number(demo.b), Number(demo.c));
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Does solving ${polynomial} = 0 give the real roots ${Number(demo.b) - root} and ${Number(demo.b) + root}?`,
      `The squared term equals a negative number, so the roots are imaginary: ${result(demo)}.`,
      "Right. A negative square has no real solution, so use i for the roots.",
      `Isolate the square in ${polynomial} = 0, then take the square root using i: ${result(demo)}.`,
    ];
  } else if (kind === "probability" && demo.view === "tree") {
    const p = Number(demo.b) / Number(demo.a);
    const q = 1 / Number(demo.second);
    const sum = topicFraction(Number(demo.b) * Number(demo.second) + Number(demo.a), Number(demo.a) * Number(demo.second));
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `If P(A) = ${demo.b}/${demo.a} and P(B) = 1/${demo.second}, is P(A and B) their sum?`,
      `For both events, multiply: ${demo.b}/${demo.a} × 1/${demo.second} = ${result(demo)}, not ${sum}.`,
      "Right. Multiply branch chances when both events must happen.",
      `Follow both branches: ${demo.b}/${demo.a} × 1/${demo.second} = ${result(demo)}.`,
    ];
    void p;
    void q;
  } else if (kind === "probability" && demo.view === "sample_space") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `If ${demo.b} of ${demo.a} first-spinner outcomes win and 1 of ${demo.second} second-spinner outcomes win, should we add the chances?`,
      `The spins are independent, so multiply: ${demo.b}/${demo.a} × 1/${demo.second} = ${result(demo)}.`,
      "Right. For independent events that must both happen, multiply their chances.",
      `List the outcome pairs: ${demo.a} × ${demo.second} pairs total, with ${demo.b} winning pairs: ${result(demo)}.`,
    ];
  } else if (kind === "probability" && demo.view === "simulation") {
    const successes = demo.values?.filter((value) => value === 1).length ?? 0;
    const trials = demo.values?.length ?? 0;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `In ${trials} trials there were ${successes} successes. Does that make the opposite result more likely on the next independent trial?`,
      `The observed fraction is ${successes}/${trials} = ${result(demo)}, but a new independent trial does not depend on this run.`,
      "Right. A simulation estimates a chance; past trials do not force the next result.",
      `Count ${successes} successes in ${trials} trials to get ${result(demo)}; each new trial is still independent.`,
    ];
  } else if (kind === "probability" && demo.view === "two_way") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `If ${demo.b} of ${demo.second} people in the selected group have a trait, is that the same as ${demo.b} of all ${demo.a} people?`,
      `The conditional chance in the selected group is ${demo.b}/${demo.second} = ${result(demo)}; reversing the condition changes the denominator to ${demo.a}.`,
      "Right. The condition tells which group is the denominator.",
      `For the selected group, divide ${demo.b} by ${demo.second}: ${result(demo)}.`,
    ];
  } else if (kind === "probability" && demo.view === "expected_value") {
    const values = demo.values ?? [];
    const average = values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
    const largest = Math.max(...values);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For equally likely outcomes ${values.join(", ")}, is the expected value the largest outcome, ${largest}?`,
      `Average the outcomes: (${values.join(" + ")}) ÷ ${values.length} = ${nlabel(average)}, not ${largest}.`,
      "Right. Expected value is the probability-weighted average, not the largest result.",
      `Add the equally likely outcomes and divide by ${values.length}: ${nlabel(average)}.`,
    ];
  } else if (kind === "probability" && (demo.view === "spinner" || demo.view === "scale")) {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `There are ${demo.a} equal outcomes and ${demo.b} favorable ones. Is the chance ${demo.a}/${demo.b}?`,
      `Chance is favorable outcomes over all outcomes: ${demo.b}/${demo.a} = ${result(demo)}.`,
      "Right. Put favorable outcomes on top and all possible outcomes below.",
      `${demo.b} favorable outcomes out of ${demo.a} total gives ${result(demo)}.`,
    ];
  } else if (kind === "probability" && demo.view === "venn") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For A with ${demo.b} outcomes and B with ${demo.second}, should P(A or B) count all ${demo.c} shared outcomes twice?`,
      `Add ${demo.b} and ${demo.second}, then subtract the ${demo.c} shared outcomes once: (${demo.b} + ${demo.second} − ${demo.c})/${demo.a} = ${result(demo)}.`,
      "Right. A Venn diagram shows which outcomes belong to each event.",
      `Count the union: ${demo.b} + ${demo.second} − ${demo.c} = ${Number(demo.b) + Number(demo.second) - Number(demo.c)} outcomes, out of ${demo.a}: ${result(demo)}.`,
    ];
  } else if (kind === "transformation" && text("op") === "dilate") {
    const point = demo.points?.[0] ?? [1, 1];
    const image = demo.imagePoints?.[0] ?? [Number(point[0]) * Number(demo.scale), Number(point[1]) * Number(demo.scale)];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Does dilating (${point[0]}, ${point[1]}) by ${demo.scale} add ${demo.scale} to each coordinate?`,
      `Multiply each coordinate: (${point[0]} × ${demo.scale}, ${point[1]} × ${demo.scale}) = (${image[0]}, ${image[1]}).`,
      "Right. A dilation multiplies coordinates by the scale factor.",
      `Scale (${point[0]}, ${point[1]}): multiply both coordinates by ${demo.scale} to get (${image[0]}, ${image[1]}).`,
    ];
  } else if (kind === "transformation" && text("op") === "reflect") {
    const point = demo.points?.[0] ?? [1, 1];
    const image = demo.imagePoints?.[0] ?? [-Number(point[0]), Number(point[1])];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Reflecting (${point[0]}, ${point[1]}) over the y-axis changes its y-coordinate. Is the image (${image[0]}, ${-Number(image[1])})?`,
      `A y-axis reflection changes x only: (${point[0]}, ${point[1]}) becomes (${image[0]}, ${image[1]}).`,
      "Right. Keep y the same and change the sign of x.",
      `Reflect (${point[0]}, ${point[1]}) over the y-axis: (x, y) becomes (−x, y) = (${image[0]}, ${image[1]}).`,
    ];
  } else if (kind === "transformation" && text("op") === "rotate") {
    const point = demo.points?.[0] ?? [1, 1];
    const image = demo.imagePoints?.[0] ?? [-Number(point[1]), Number(point[0])];
    const clockwise: [number, number] = [Number(point[1]), -Number(point[0])];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Does the quarter-turn send (${point[0]}, ${point[1]}) to the clockwise image (${clockwise[0]}, ${clockwise[1]})?`,
      `This turn sends (${point[0]}, ${point[1]}) to (${image[0]}, ${image[1]}), not the clockwise image.`,
      "Right. A quarter-turn swaps the coordinates and changes one sign.",
      `Apply the turn to (${point[0]}, ${point[1]}): the image is (${image[0]}, ${image[1]}).`,
    ];
  } else if (kind === "transformation" && text("op") === "congruence") {
    const first = demo.points?.[0] ?? [0, 0];
    const second = demo.points?.[1] ?? [1, 0];
    const imageFirst = demo.imagePoints?.[0] ?? first;
    const imageSecond = demo.imagePoints?.[1] ?? second;
    const side = Math.hypot(Number(second[0]) - Number(first[0]), Number(second[1]) - Number(first[1]));
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `A translation moves (${first[0]}, ${first[1]}) and (${second[0]}, ${second[1]}). Does the side length change from ${nlabel(side)}?`,
      `The translated points (${imageFirst[0]}, ${imageFirst[1]}) and (${imageSecond[0]}, ${imageSecond[1]}) keep the same distance, ${nlabel(side)}.`,
      "Right. A translation moves every point the same amount and preserves lengths.",
      `Compare the original and image side: both lengths are ${nlabel(side)}.`,
    ];
  } else if (kind === "solid_figure" && focus === "net") {
    const [x = 0, y = 0] = demo.values ?? [];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is the area of a ${x} by ${y} face ${x + y} square units?`,
      `Multiply the side lengths: ${x} × ${y} = ${result(demo)} square units, not ${x + y}.`,
      "Right. The area of one rectangular face is length times width.",
      `On the net, count the ${x} by ${y} face: ${x} × ${y} = ${result(demo)} square units.`,
    ];
  } else if (kind === "solid_figure" && focus === "cross_section") {
    const [x = 0, y = 0] = demo.values ?? [];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is the area of a ${x} by ${y} cross-section ${x + y} square units?`,
      `Multiply the side lengths: ${x} × ${y} = ${result(demo)} square units, not ${x + y}.`,
      "Right. The slice is a rectangle, so multiply its length and width.",
      `The cross-section covers ${x} × ${y} = ${result(demo)} square units.`,
    ];
  } else if (kind === "solid_figure" && focus === "surface") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For this ${text("shape")}, is the product of its dimensions ${result(demo)} the surface area?`,
      `That product counts volume; surface area adds the areas of all outside faces: ${result(demo)}.`,
      "Right. Surface area covers the outside, while volume fills the inside.",
      `Add the outside face areas of the ${text("shape")} to get ${result(demo)} square units.`,
    ];
  } else if (kind === "solid_figure" && (focus === "volume" || focus === "rotation")) {
    const [radius = 0, height = 0] = demo.values ?? [];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For a ${text("shape")} with radius ${radius} and height ${height}, is the volume π × ${radius} × ${height}?`,
      `Use the circular base area: π × ${radius}² × ${height} = ${result(demo)} cubic units.`,
      "Right. Volume is base area times height; a cylinder's base area is πr².",
      `A ${focus === "rotation" ? "rotated rectangle makes" : "cylinder has"} a circular base: π × ${radius}² × ${height} = ${result(demo)}.`,
    ];
  } else if (kind === "circle_measure" && focus === "area") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For radius ${demo.a}, is the circle's area 2π × ${demo.a}?`,
      `2πr measures the distance around. Area squares the radius: π × ${demo.a}² = ${result(demo)}.`,
      "Right. Area measures the inside of the circle.",
      `Square the ${demo.a}-unit radius and multiply by π: A = π × ${demo.a}² = ${result(demo)}.`,
    ];
  } else if (kind === "circle_measure" && focus === "circumference") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For radius ${demo.a}, is the circumference π × ${demo.a}²?`,
      `That is the area. Circumference is 2πr = 2π × ${demo.a} = ${result(demo)}.`,
      "Right. Circumference measures the distance around the circle.",
      `Double the radius ${demo.a} and multiply by π: C = 2π × ${demo.a} = ${result(demo)}.`,
    ];
  } else if (kind === "circle_measure" && focus === "sector") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For radius ${demo.a} and central angle ${demo.b}°, is the sector area the whole circle's area, π × ${demo.a}²?`,
      `The sector is ${demo.b}/360 of the circle: (${demo.b}/360) × π × ${demo.a}² = ${result(demo)}.`,
      "Right. A sector is only the part of the circle inside its central angle.",
      `Take ${demo.b}/360 of π × ${demo.a}² to get ${result(demo)}.`,
    ];
  } else if (kind === "circle_measure" && focus === "inscribed") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `If a central angle is ${demo.b}°, is the inscribed angle intercepting the same arc also ${demo.b}°?`,
      `The inscribed angle is half the central angle: ${demo.b}° ÷ 2 = ${result(demo)}.`,
      "Right. Inscribed angles intercepting the same arc are half as large.",
      `Divide the central angle ${demo.b}° by 2 to get ${result(demo)}.`,
    ];
  } else if (kind === "circle_measure" && focus === "tangent") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `At the point where a tangent touches a circle of radius ${demo.a}, is its angle with the radius 45°?`,
      `The radius is perpendicular to the tangent at the touching point, so the angle is ${result(demo)}.`,
      "Right. A radius drawn to the point of tangency makes a right angle.",
      `The radius and tangent meet at 90° at the point of contact.`,
    ];
  } else if (kind === "circle_measure" && focus === "equation") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For a circle centered at (${demo.b}, ${demo.c}) with radius ${demo.a}, is the right side of its equation ${demo.a}?`,
      `The radius is squared: (x − ${demo.b})² + (y − ${demo.c})² = ${Number(demo.a) ** 2}, so ${result(demo)}.`,
      "Right. The equation uses the radius squared.",
      `Put the center in (x − h)² + (y − k)² = r² and square ${demo.a}: ${result(demo)}.`,
    ];
  } else if (kind === "circle_measure" && focus === "similar") {
    const lengthScale = topicFraction(Number(demo.second), Number(demo.a));
    const areaScale = topicFraction(Number(demo.second) ** 2, Number(demo.a) ** 2);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `When the radius changes from ${demo.a} to ${demo.second}, do circumference and area both scale by ${lengthScale}?`,
      `Circumference scales by ${lengthScale}, but area scales by ${lengthScale}² = ${areaScale}.`,
      "Right. Length scales by the radius factor; area scales by its square.",
      `The radius factor is ${lengthScale}; circumference scales by ${lengthScale} and area by ${areaScale}.`,
    ];
  } else if (kind === "right_triangle" && (focus === "pythagorean" || focus === "distance")) {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For legs ${demo.a} and ${demo.b}, is the hypotenuse ${Number(demo.a) + Number(demo.b)}?`,
      `Use c² = ${demo.a}² + ${demo.b}²: the length is √(${Number(demo.a) ** 2} + ${Number(demo.b) ** 2}) = ${result(demo)}.`,
      "Right. Square both legs, add, then take the square root.",
      `c = √(${demo.a}² + ${demo.b}²) = ${result(demo)}.`,
    ];
  } else if (kind === "right_triangle" && focus === "trig_ratio") {
    const opposite = Number(demo.a);
    const adjacent = Number(demo.b);
    const hypotenuse = Math.hypot(opposite, adjacent);
    const sine = result(demo);
    const cosine = topicFraction(adjacent, hypotenuse);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `With opposite ${opposite}, adjacent ${adjacent}, and hypotenuse ${hypotenuse}, is sin θ = ${cosine}?`,
      `${cosine} is cos θ; sin θ = opposite ÷ hypotenuse = ${opposite}/${hypotenuse} = ${sine}.`,
      `Right. sin θ = ${opposite}/${hypotenuse} = ${sine}.`,
      `Label the opposite side and hypotenuse: sin θ = ${opposite}/${hypotenuse} = ${sine}.`,
    ];
  } else if (kind === "right_triangle" && focus === "cofunction") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is the complement of ${demo.a}° also ${demo.a}°?`,
      `The angles add to 90°: 90° − ${demo.a}° = ${result(demo)}; sin ${demo.a}° = cos ${result(demo)}.`,
      "Right. Cofunctions use complementary angles.",
      `Subtract ${demo.a}° from 90° to get ${result(demo)}; sine and cosine switch for this pair.`,
    ];
  } else if (kind === "right_triangle" && focus === "law_of_cosines") {
    const pythagorean = Math.hypot(Number(demo.a), Number(demo.b));
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For sides ${demo.a} and ${demo.b} with a 60° included angle, is the third side √(${demo.a}² + ${demo.b}²) = ${nlabel(pythagorean)}?`,
      `Use c² = a² + b² − 2ab cos 60° = ${demo.a}² + ${demo.b}² − ${demo.a} × ${demo.b}; c = ${result(demo)}.`,
      "Right. The included angle changes the side calculation, so use the law of cosines.",
      `Substitute the 60° angle: c² = ${demo.a}² + ${demo.b}² − ${demo.a} × ${demo.b}; take the square root to get ${result(demo)}.`,
    ];
  } else if (kind === "right_triangle" && focus === "area_sine") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For sides ${demo.a} and ${demo.b} with a ${demo.degree}° included angle, is the area ${Number(demo.a) * Number(demo.b)}?`,
      `Triangle area is ½ab sin C: ½ × ${demo.a} × ${demo.b} × sin ${demo.degree}° = ${result(demo)}.`,
      "Right. A triangle is half of the matching parallelogram.",
      `Use ½ab sin C = ½ × ${demo.a} × ${demo.b} × sin ${demo.degree}° = ${result(demo)}.`,
    ];
  } else if (kind === "right_triangle" && focus === "similar") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `A side changes from ${demo.a} to ${demo.b}. Is the scale factor ${demo.a}/${demo.b}?`,
      `Divide new length by original length: ${demo.b} ÷ ${demo.a} = ${result(demo)}.`,
      "Right. Scale factor is the new length divided by the original length.",
      `${demo.b} ÷ ${demo.a} = ${result(demo)}; multiply the original side by this factor.`,
    ];
  } else if (kind === "unit_circle" && focus === "radian") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      "Does π radians equal 360°?",
      "π radians is 180°; 360° is 2π radians.",
      "Right. One half-turn is π radians, and a full turn is 2π.",
      "Use 180° = π radians; double both sides to get 360° = 2π.",
    ];
  } else if (kind === "unit_circle" && focus === "coordinates") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `At ${demo.degree}°, is cosine the y-coordinate of the unit-circle point?`,
      `The point is (cos θ, sin θ) = ${result(demo)}; cosine is the x-coordinate.`,
      "Right. Read cosine horizontally and sine vertically.",
      `At ${demo.degree}°, the point is ${result(demo)}: the first coordinate is cosine.`,
    ];
  } else if (kind === "unit_circle" && focus === "symmetry") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Reflecting the ${demo.degree}° point across the x-axis keeps the same angle. Is the new angle still ${demo.degree}°?`,
      `The reflection changes the sign of y, sending ${demo.degree}° to ${360 - Number(demo.degree)}°.`,
      "Right. Reflection across the x-axis keeps x and reverses y.",
      `Keep x, reverse y, and read the reflected angle: ${360 - Number(demo.degree)}°.`,
    ];
  } else if (kind === "unit_circle" && focus === "identity") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `At ${demo.degree}°, is sin²θ + cos²θ equal to 0?`,
      "The Pythagorean identity gives sin²θ + cos²θ = 1 for every angle.",
      "Right. The squared coordinates on the unit circle always add to 1.",
      `At ${demo.degree}°, substitute sine and cosine; their squares add to ${result(demo)}.`,
    ];
  } else if (kind === "unit_circle" && focus === "sum_angles") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For ${demo.degree}° = ${demo.angleA}° + ${demo.angleB}°, is sin(${demo.degree}°) equal to sin ${demo.angleA}° + sin ${demo.angleB}°?`,
      `Use sin(A + B) = sin A cos B + cos A sin B; for ${demo.degree}°, this is ${result(demo)}.`,
      "Right. The sine of a sum uses both sine and cosine terms.",
      `sin(${demo.angleA}° + ${demo.angleB}°) = sin ${demo.angleA}° cos ${demo.angleB}° + cos ${demo.angleA}° sin ${demo.angleB}° = ${result(demo)}.`,
    ];
  } else if (kind === "vector_plane" && text("view") === "complex") {
    const [real = 2, imaginary = 3] = Array.isArray(demo.a) ? demo.a as number[] : [];
    const other = Array.isArray(demo.b) ? demo.b as number[] : [1, -1];
    const product = result({ ...demo, op: "multiply" });
    const complexNumber = (re: number, im: number) =>
      `${re} ${im < 0 ? "−" : "+"} ${Math.abs(im) === 1 ? "" : Math.abs(im)}i`;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Are i² = 1 and (${complexNumber(real, imaginary)})(${complexNumber(Number(other[0]), Number(other[1]))}) = 2 − 3i?`,
      `No. i² = −1, so (${complexNumber(real, imaginary)})(${complexNumber(Number(other[0]), Number(other[1]))}) = ${product}, not 2 − 3i.`,
      `Right. Use i² = −1 when multiplying; this product is ${product}, not 2 − 3i.`,
      `Multiply each term: (${complexNumber(real, imaginary)})(${complexNumber(Number(other[0]), Number(other[1]))}) = ${product}.`,
    ];
  } else if (kind === "vector_plane" && focus === "multiply_i") {
    const [real = 3, imaginary = 4] = Array.isArray(demo.a) ? demo.a as number[] : [];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For ${real} + ${imaginary}i, is i² equal to 1 when multiplying by i?`,
      `i² = −1, so (${real} + ${imaginary}i)i = ${result(demo)}.`,
      "Right. The defining rule is i² = −1.",
      `Multiply each term by i and replace i² with −1: (${real} + ${imaginary}i)i = ${result(demo)}.`,
    ];
  } else if (kind === "vector_plane" && focus === "magnitude") {
    const [x = 0, y = 0] = Array.isArray(demo.a) ? demo.a as number[] : [];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is the magnitude of ⟨${x}, ${y}⟩ equal to |${x}| + |${y}|?`,
      `Magnitude uses √(${x}² + ${y}²), not the sum: |⟨${x}, ${y}⟩| = ${result(demo)}.`,
      "Right. Use the Pythagorean theorem for vector length.",
      `Square the components, add, and take the root: √(${x}² + ${y}²) = ${result(demo)}.`,
    ];
  } else if (kind === "vector_plane" && focus === "conjugate") {
    const [real = 3, imaginary = 4] = Array.isArray(demo.a) ? demo.a as number[] : [];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is the conjugate of ${real} + ${imaginary}i the same number?`,
      `Keep the real part and reverse the imaginary sign: ${result(demo)}.`,
      "Right. A complex conjugate changes the sign of the imaginary part only.",
      `Change ${imaginary}i to ${-imaginary}i and keep ${real}: ${result(demo)}.`,
    ];
  } else if (kind === "vector_plane" && (focus === "add" || focus === "subtract" || focus === "scale")) {
    const left = demo.a as number[];
    const right = (demo.b as number[] | undefined) ?? [];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `${focus === "scale" ? `Does scaling ⟨${left.join(", ")}⟩ by ${demo.scale} change only its first component?` : `For ⟨${left.join(", ")}⟩ and ⟨${right.join(", ")}⟩, should we change only the first component?`}`,
      `Apply ${focus === "scale" ? `the factor ${demo.scale} to both components` : `${focus === "subtract" ? "subtraction" : "addition"} to matching components`}: ${result(demo)}.`,
      "Right. Use the same operation on each matching component.",
      `${focus === "scale" ? `Multiply each component by ${demo.scale}` : `Work component by component`}: ${result(demo)}.`,
    ];
  } else if (kind === "matrix_grid" && text("op") === "multiply") {
    const left = demo.a as number[][];
    const right = demo.b as number[][];
    const firstEntry = (left[0]?.[0] ?? 0) * (right[0]?.[0] ?? 0) + (left[0]?.[1] ?? 0) * (right[1]?.[0] ?? 0);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Can we multiply matrices ${displayMatrix(demo.a)} and ${displayMatrix(demo.b)} entry by entry?`,
      `No. The first product entry uses a row and a column: ${firstEntry}.`,
      "Right. Multiply each row by each column, then add the products.",
      `For the top-left entry, multiply the first row of A by the first column of B; the result is ${firstEntry}.`,
    ];
  } else if (kind === "matrix_grid" && text("op") === "determinant") {
    const matrix = demo.a as number[][];
    const wrong = matrix[0][0] * matrix[1][1] + matrix[0][1] * matrix[1][0];
    const mainDiagonal = matrix[0][0] * matrix[1][1];
    const otherDiagonal = matrix[0][1] * matrix[1][0];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For ${displayMatrix(demo.a)}, is the determinant ${mainDiagonal} ${signedTerm(otherDiagonal)} = ${wrong}?`,
      `Subtract the diagonal products: ${mainDiagonal} − (${otherDiagonal}) = ${result(demo)}.`,
      "Right. A 2×2 determinant is main diagonal product minus the other diagonal product.",
      `The diagonal products are ${mainDiagonal} and ${otherDiagonal}; subtract them to get ${result(demo)}.`,
    ];
  } else if (kind === "matrix_grid" && text("op") === "transform") {
    const matrix = demo.a as number[][];
    const vector = demo.b as number[][];
    const x = vector[0][0];
    const y = vector[1][0];
    const rowProduct = (row: number[]) =>
      `${row[0]}×${x} ${row[1] < 0 ? "−" : "+"} ${Math.abs(row[1])}×${y}`;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Does ${displayMatrix(demo.a)} send ⟨${x}, ${y}⟩ to ⟨${x}, ${y}⟩ without using its rows?`,
      `Use row-by-column products: row 1 gives ${rowProduct(matrix[0])}; row 2 gives ${rowProduct(matrix[1])}. The image is ${result(demo)}.`,
      "Right. Each output coordinate is one matrix row dotted with the input vector.",
      `Multiply each row by ⟨${x}, ${y}⟩ to get ${result(demo)}.`,
    ];
  } else if (kind === "matrix_grid" && text("op") === "scale") {
    const matrix = demo.a as number[][];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `When multiplying ${displayMatrix(demo.a)} by ${demo.scale}, should only the first entry change?`,
      `Multiply all four entries by ${demo.scale}; the scaled matrix is ${result(demo)}.`,
      "Right. A scalar multiplies every entry of the matrix.",
      `Scale each entry of ${displayMatrix(demo.a)} by ${demo.scale}: ${result(demo)}.`,
    ];
    void matrix;
  } else if (kind === "matrix_grid" && text("op") === "system") {
    const matrix = demo.a as number[][];
    const constants = demo.b as number[][];
    const answer = result(demo);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For ${formatMathExpression([{ coefficient: matrix[0][0] ?? 0, variable: "x" }, { coefficient: matrix[0][1] ?? 0, variable: "y" }])} = ${constants[0][0]} and ${formatMathExpression([{ coefficient: matrix[1][0] ?? 0, variable: "x" }, { coefficient: matrix[1][1] ?? 0, variable: "y" }])} = ${constants[1][0]}, is the solution x = 1, y = 2?`,
      `Substitute the solution ${answer} into both equations; it satisfies both, while x = 1, y = 2 does not.`,
      "Right. A solution must make both equations true at the same time.",
      `Solve the two equations together, then check the pair ${answer} in each equation.`,
    ];
  } else if (kind === "matrix_grid" && text("op") === "table") {
    const matrix = demo.a as number[][];
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `In ${displayMatrix(demo.a)}, is the row 1, column 2 entry ${matrix[1][0]}?`,
      `Row 1, column 2 is the number in the first row and second column: ${matrix[0][1]}.`,
      "Right. Read across the first row, then select its second entry.",
      `The first row is [${matrix[0][0]}, ${matrix[0][1]}], so its second entry is ${result(demo)}.`,
    ];
  } else if (kind === "rate_of_change" && focus === "secant") {
    const values = demo.values ?? [0, 0, 1];
    const [x3 = 0, x2 = 0, x1 = 0] = values;
    const f = (x: number) => x3 * x ** 3 + x2 * x ** 2 + x1 * x;
    const yAverage = (f(Number(demo.a)) + f(Number(demo.xEnd))) / 2;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `From x = ${demo.a} to x = ${demo.xEnd}, is the average rate of change the average of the two y-values, ${yAverage}?`,
      `Average rate is output change ÷ input change: [${f(Number(demo.xEnd))} − ${f(Number(demo.a))}] ÷ (${demo.xEnd} − ${demo.a}) = ${result(demo)}.`,
      "Right. Divide the change in y by the change in x.",
      `Use the two points: [${f(Number(demo.xEnd))} − ${f(Number(demo.a))}] ÷ (${demo.xEnd} − ${demo.a}) = ${result(demo)}.`,
    ];
  } else if (kind === "rate_of_change" && focus === "derivative_rule") {
    const [x3 = 0, x2 = 0, x1 = 0] = demo.values ?? [];
    const wrongDerivative = polynomialText({ ...demo, values: [3 * x3, 2 * x2, x1] }).replace("f(x)", "f′(x)");
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For ${polynomialText(demo)}, is f′(x) = ${wrongDerivative.replace("f′(x) = ", "")}?`,
      `The power rule lowers each exponent by one: ${result(demo)}, not ${wrongDerivative.replace("f′(x) = ", "")}.`,
      "Right. Multiply by the exponent and then lower that exponent by one.",
      `Apply the power rule to each term of ${polynomialText(demo)}: ${result(demo)}.`,
    ];
  } else if (kind === "rate_of_change" && focus === "limit") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For ${polynomialText(demo)}, is the limit of the difference quotient at x = ${demo.a} equal to 0?`,
      `The limit is the derivative at x = ${demo.a}, which is ${result(demo)}.`,
      "Right. Simplifying the difference quotient gives the derivative at that input.",
      `Take the limit of [f(${demo.a} + h) − f(${demo.a})]/h as h approaches 0: ${result(demo)}.`,
    ];
  } else if (kind === "rate_of_change" && focus === "tangent") {
    const [x3 = 0, x2 = 0, x1 = 0] = demo.values ?? [];
    const value = x3 * Number(demo.a) ** 3 + x2 * Number(demo.a) ** 2 + x1 * Number(demo.a);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For ${polynomialText(demo)} at x = ${demo.a}, does the tangent line have to pass through (0, 0)?`,
      `The tangent touches the curve at (${demo.a}, ${value}) and has derivative slope there; its equation is ${result(demo)}.`,
      "Right. The tangent passes through the point on the curve, not necessarily the origin.",
      `Use the point (${demo.a}, ${value}) and the derivative at x = ${demo.a} as the slope: ${result(demo)}.`,
    ];
  } else if (kind === "rate_of_change" && focus === "continuity") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is ${polynomialText(demo)} discontinuous at x = ${demo.a} because it has a cubic term?`,
      `A polynomial has no breaks or holes, so it is continuous at x = ${demo.a}.`,
      "Right. Every polynomial is continuous for all real inputs.",
      `There is no division by zero or piecewise break in ${polynomialText(demo)}, so it is continuous at x = ${demo.a}.`,
    ];
  } else if (kind === "rate_of_change" && focus === "riemann") {
    const [x3 = 0, x2 = 0, x1 = 0] = demo.values ?? [];
    const f = (x: number) => x3 * x ** 3 + x2 * x ** 2 + x1 * x;
    const count = Math.max(1, Math.round(Number(demo.second ?? 4)));
    const width = Number(demo.b) / count;
    const exact = x3 * ((Number(demo.a) + Number(demo.b)) ** 4 - Number(demo.a) ** 4) / 4
      + x2 * ((Number(demo.a) + Number(demo.b)) ** 3 - Number(demo.a) ** 3) / 3
      + x1 * ((Number(demo.a) + Number(demo.b)) ** 2 - Number(demo.a) ** 2) / 2;
    const rectangles = Array.from({ length: count }, (_, i) => nlabel(f(Number(demo.a) + i * width) * width)).join(" + ");
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `On this increasing function, does the left sum overestimate the area from x = ${demo.a} to x = ${Number(demo.a) + Number(demo.b)}?`,
      `The left rectangles use heights ${rectangles}; their total is ${result(demo)}, below the exact area ${nlabel(exact)}.`,
      "Right. A left sum can over- or underestimate depending on whether the function decreases or increases.",
      `Use width ${nlabel(width)} and the left-endpoint heights; add the rectangle areas to get ${result(demo)}.`,
    ];
  } else if (kind === "rate_of_change" && focus === "extrema") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For ${polynomialText(demo)}, is x = ${demo.a} the only place where f′(x) = 0?`,
      `Solve the derivative equation; its critical x-values are ${result(demo)}.`,
      "Right. Solve the full derivative equation; there can be more than one critical input.",
      `Set f′(x) equal to zero and solve for every critical input: ${result(demo)}.`,
    ];
  } else if (kind === "proof_steps" && text("theorem") === "triangle_sum") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `A triangle has angles ${demo.a}°, ${demo.b}°, and ${180 - Number(demo.a) - Number(demo.b)}°. Is their sum 200°?`,
      `${demo.a} + ${demo.b} + ${180 - Number(demo.a) - Number(demo.b)} = 180, not 200.`,
      "Right. The three interior angles of a triangle add to 180°.",
      `Add ${demo.a}° + ${demo.b}° + ${180 - Number(demo.a) - Number(demo.b)}° to get 180°.`,
    ];
  } else if (kind === "proof_steps" && text("theorem") === "pythagorean_area") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `A right triangle has legs ${demo.a} and ${demo.b}. Is its hypotenuse ${Number(demo.a) + Number(demo.b)}?`,
      `The hypotenuse is √(${demo.a}² + ${demo.b}²), not ${Number(demo.a) + Number(demo.b)}.`,
      "Right. Square the legs, add, then take the square root.",
      `Use c² = ${demo.a}² + ${demo.b}²; then take the square root.`,
    ];
  } else if (kind === "proof_steps" && text("theorem") === "polynomial_identity") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is (x + ${demo.a})² equal to x² + ${Number(demo.a) ** 2}?`,
      `The middle term is missing: (x + ${demo.a})² = ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(demo.b), variable: "x" }, { coefficient: Number(demo.a) ** 2 }])}.`,
      "Right. The first and last terms are not the whole square.",
      `(x + ${demo.a})² = ${formatMathExpression([{ coefficient: 1, variable: "x", exponent: 2 }, { coefficient: Number(demo.b), variable: "x" }, { coefficient: Number(demo.a) ** 2 }])}.`,
    ];
  } else if (kind === "proof_steps" && text("theorem") === "vertical_angles") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Two lines cross. If one angle is ${demo.a}°, is the opposite angle ${180 - Number(demo.a)}°?`,
      `Vertical angles are equal, so the opposite angle is ${demo.a}°, not ${180 - Number(demo.a)}°.`,
      "Right. Opposite angles are equal; neighboring angles add to 180°.",
      `The angle opposite ${demo.a}° is also ${demo.a}°.`,
    ];
  } else if (kind === "proof_steps" && text("theorem") === "linear_equation_steps") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `From ${formatMathExpression([{ coefficient: Number(demo.a), variable: "x" }, { coefficient: Number(demo.b) }])} = ${Number(demo.a) * 5 + Number(demo.b)}, can we subtract ${demo.b} only from the left side?`,
      `Subtract ${demo.b} from both sides to keep equality: ${formatCoefficientTerm(Number(demo.a) * 5, "x")}.`,
      "Right. Do the same operation to both sides of an equation.",
      `Subtract ${demo.b} from each side: ${formatMathExpression([{ coefficient: Number(demo.a), variable: "x" }, { coefficient: Number(demo.b) }, { coefficient: -Number(demo.b) }])} = ${Number(demo.a) * 5 + Number(demo.b)} − ${demo.b}.`,
    ];
  } else if (kind === "proof_steps" && text("theorem") === "isosceles_base") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `In an isosceles triangle with AB = AC and angle B = ${demo.a}°, is angle C ${180 - Number(demo.a)}°?`,
      `The base angles opposite the equal sides are equal, so angle C = ${demo.a}°, not ${180 - Number(demo.a)}°.`,
      "Right. Equal sides in an isosceles triangle have equal opposite angles.",
      `AB = AC, so angle B = angle C = ${demo.a}°.`,
    ];
  } else if (kind === "proof_steps" && text("theorem") === "parallelogram_diagonals") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `The diagonals meet at O and AO = ${demo.a} cm. Is OC = ${Number(demo.a) + 1} cm?`,
      `The diagonals bisect each other, so AO = OC = ${demo.a} cm.`,
      "Right. Their intersection is the midpoint of each diagonal.",
      `Since O bisects AC, copy AO = ${demo.a} cm to get OC = ${demo.a} cm.`,
    ];
  } else if (kind === "proof_steps" && text("theorem") === "construct_perpendicular_bisector") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `P lies on the perpendicular bisector of AB and PA = ${demo.a} cm. Is PB = ${Number(demo.a) + 1} cm?`,
      `Every point on a perpendicular bisector is equally far from both endpoints, so PB = PA = ${demo.a} cm.`,
      "Right. Points on the perpendicular bisector are equidistant from the segment's endpoints.",
      `Use the perpendicular-bisector property: PA = PB = ${demo.a} cm.`,
    ];
  } else if (kind === "function_family" && focus === "asymptote") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For a denominator of x − ${demo.b}, is x = −${demo.b} the vertical asymptote?`,
      `The denominator is zero when x = ${demo.b}, so x = −${demo.b} is not the asymptote.`,
      "Right. Set the denominator equal to zero to find the vertical asymptote.",
      `Solve x − ${demo.b} = 0. The vertical asymptote is x = ${demo.b}.`,
    ];
  } else if (kind === "circle_measure" && focus === "inscribed") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `A central angle is ${demo.b}°. Is the inscribed angle on the same arc also ${demo.b}°?`,
      `The inscribed angle is half the central angle: ${demo.b}° ÷ 2 = ${Number(demo.b) / 2}°.`,
      "Right. An inscribed angle is half the central angle on the same arc.",
      `Divide ${demo.b}° by 2 to get the inscribed angle, ${Number(demo.b) / 2}°.`,
    ];
  } else if (kind === "circle_measure" && focus === "circumference") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `A circle has radius ${demo.a}. Is its circumference π × ${demo.a}²?`,
      `π × ${demo.a}² finds area; circumference is 2π × ${demo.a} = ${2 * Number(demo.a)}π.`,
      "Right. Circumference measures the distance around the circle.",
      `Use C = 2πr: 2π × ${demo.a} = ${2 * Number(demo.a)}π.`,
    ];
  } else if (kind === "circle_measure" && focus === "area") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `A circle has radius ${demo.a}. Is its area 2π × ${demo.a}?`,
      `2π × ${demo.a} finds circumference; area is π × ${demo.a}² = ${Number(demo.a) ** 2}π.`,
      "Right. Area measures the space inside the circle.",
      `Use A = πr²: π × ${demo.a}² = ${Number(demo.a) ** 2}π.`,
    ];
  } else if (kind === "circle_measure" && focus === "sector") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Does a ${demo.b}° sector cover the whole circle?`,
      `No. It covers ${demo.b} out of 360 equal degrees, not all 360°.`,
      "Right. A sector is only the part marked by its central angle.",
      `Compare ${demo.b}° with 360°; the sector is ${demo.b}/360 of the whole circle.`,
    ];
  } else if (kind === "vector_plane" && focus === "conjugate") {
    const real = Array.isArray(demo.a) ? demo.a[0] : 3;
    const imaginary = Array.isArray(demo.a) ? demo.a[1] : 4;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is the conjugate of ${real} + ${imaginary}i still ${real} + ${imaginary}i?`,
      `The imaginary sign changes, so the conjugate is ${real} − ${imaginary}i.`,
      "Right. Keep the real part and change the sign of the imaginary part.",
      `Change only the sign of the imaginary part: ${real} + ${imaginary}i becomes ${real} − ${imaginary}i.`,
    ];
  } else if (kind === "probability" && demo.view === "expected_value") {
    const outcomes = demo.values ?? [];
    const mean = Number(result(demo));
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `A fair spinner has equal sectors labeled ${outcomes.join(", ")}. Is its expected value ${Math.max(...outcomes)}?`,
      `The expected value is the mean: (${outcomes.join(" + ")}) ÷ ${outcomes.length} = ${mean}, not ${Math.max(...outcomes)}.`,
      "Right. Multiply each outcome by its chance, then add.",
      `Each of the ${outcomes.length} outcomes is equally likely, so add them and divide by ${outcomes.length}: ${mean}.`,
    ];
  } else if (kind === "right_triangle" && focus === "trig_ratio") {
    const opposite = Number(demo.a);
    const adjacent = Number(demo.b);
    const hypotenuse = Math.hypot(opposite, adjacent);
    const sine = result(demo);
    const cosine = topicFraction(adjacent, hypotenuse);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `With opposite ${opposite}, adjacent ${adjacent}, and hypotenuse ${hypotenuse}, is sin θ = ${cosine}?`,
      `${cosine} is cos θ; sine uses opposite over hypotenuse: ${opposite}/${hypotenuse} = ${sine}.`,
      `Right. sin θ = opposite ÷ hypotenuse = ${opposite}/${hypotenuse} = ${sine}.`,
      `Label the opposite side and hypotenuse: sin θ = ${opposite}/${hypotenuse} = ${sine}.`,
    ];
  } else if (kind === "circle_measure" && focus === "tangent") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `A tangent touches a circle at one point. Is it perpendicular to the radius there?`,
      "The tangent and radius meet at a right angle at the point of contact.",
      "Right. The radius to the point of contact is perpendicular to the tangent.",
      "Draw the radius to the contact point; it makes a 90° angle with the tangent.",
    ];
  } else if (kind === "ratio_table" && focus === "percent") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is ${demo.a}% of ${demo.b} equal to ${demo.a}?`,
      `${demo.a}% means ${demo.a}/100; ${demo.b} × ${demo.a}/100 = ${result(demo)}, not ${demo.a}.`,
      "Right. Turn the percent into hundredths, then multiply by the whole.",
      `${demo.a}% of ${demo.b} = ${demo.b} × ${demo.a}/100 = ${result(demo)}.`,
    ];
  } else if (kind === "ratio_table" && focus === "table") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For ${demo.a}:${demo.b}, does adding 3 to each part give an equivalent ratio?`,
      `Adding gives ${Number(demo.a) + 3}:${Number(demo.b) + 3}, which changes the relationship; multiply both parts by the same factor instead.`,
      "Right. Equivalent ratios use the same multiplier for both parts.",
      `Multiply ${demo.a}:${demo.b} by 2 to get ${Number(demo.a) * 2}:${Number(demo.b) * 2}.`,
    ];
  } else if (kind === "ratio_table" && focus === "convert") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For ${demo.a} ${text("unit").split("→")[0]}, is the converted amount still ${demo.a} ${text("unit").split("→")[1]}?`,
      `Multiply by ${demo.b} ${text("unit").split("→")[1]} per ${text("unit").split("→")[0]}: ${demo.a} × ${demo.b} = ${result(demo)}.`,
      "Right. Use the conversion factor to change units.",
      `${demo.a} ${text("unit").split("→")[0]} × ${demo.b} = ${result(demo)}.`,
    ];
  } else if (kind === "ratio_table" && (focus === "unit_rate" || focus === "density")) {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For ${demo.a} ${focus === "unit_rate" ? "miles" : "units"} in ${demo.b} ${focus === "unit_rate" ? "hours" : "grams"}, is the one-unit rate ${demo.b}/${demo.a}?`,
      `Divide the amount by the number of units: ${demo.a} ÷ ${demo.b} = ${result(demo)} per one ${focus === "unit_rate" ? "hour" : "unit"}.`,
      "Right. A unit rate tells how much for one unit.",
      `${demo.a} ÷ ${demo.b} = ${result(demo)} for one ${focus === "unit_rate" ? "hour" : "unit"}.`,
    ];
  } else if (kind === "ratio_table" && focus === "proportional_graph") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `A line goes through (0, 2) and (${demo.b}, ${demo.a}). Is it proportional?`,
      "No. A proportional graph must pass through (0, 0); this line starts at (0, 2).",
      "Right. A proportional relationship starts at the origin.",
      `Check the starting point: (0, 2) is not (0, 0), so the line is not proportional.`,
    ];
  } else if (kind === "function_family" && focus === "growth") {
    const start = Number(demo.a);
    const factor = Number(demo.second);
    const steps = Number(demo.degree);
    const sequence = Array.from({ length: steps + 1 }, (_, index) => start * factor ** index);
    const additive = start + (factor - 1) * steps;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Starting at ${start} and multiplying by ${factor} for ${steps} steps, is the total ${additive}?`,
      `The terms are ${sequence.join(", ")}; multiplying by ${factor} gives ${sequence.at(-1)}, not ${additive}.`,
      "Right. Exponential growth multiplies by the same factor at each step.",
      `Start at ${start} and multiply by ${factor} each time: ${sequence.join(" → ")}.`,
    ];
  } else if (kind === "probability" && focus === "conditional") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = ["Does P(A given B) always equal P(B given A)?", "The condition changes the group being counted, so the two chances can differ.", "Right. Keep the condition in the denominator.", "Count A and B within the B group to find P(A given B)."];
  } else if (kind === "probability" && focus === "counting") {
    const n = Number(demo.n);
    const r = Number(demo.r);
    let permutations = 1;
    for (let value = n - r + 1; value <= n; value += 1) permutations *= value;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `When choosing a ${r}-student committee from ${n} students, should order create ${result(demo)} different committees?`,
      `No. There are ${permutations} ordered arrangements, but only ${result(demo)} different committees because switching the order does not make a new group.`,
      "Right. Count permutations for ordered roles and combinations for an unordered committee.",
      `There are ${permutations} ordered arrangements, but groups with the same ${r} students are the same committee: ${n}C${r} = ${result(demo)}.`,
    ];
  } else if (kind === "probability" && focus === "tree") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `If independent events have chances ${demo.b}/${demo.a} and 1/${demo.second}, is the chance of both 5/6?`,
      `No. Multiply the branch chances: ${demo.b}/${demo.a} × 1/${demo.second} = ${result(demo)}, not 5/6.`,
      "Right. For independent events that both happen, multiply their chances.",
      `Multiply along the tree branch: ${demo.b}/${demo.a} × 1/${demo.second} = ${result(demo)}.`,
    ];
  } else if (kind === "rate_of_change" && focus === "riemann") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      "For the decreasing function f(x) = −x³ on [0, 2], do left rectangles underestimate?",
      "No. The function falls from 0 to −8, so each left rectangle is above the curve and the left sum overestimates.",
      "Right. A left sum underestimates an increasing function but overestimates a decreasing one.",
      "Use f(x) = −x³ on [0, 2]: the graph falls, so left-endpoint rectangles lie above the curve.",
    ];
  } else if (kind === "rate_of_change" && focus === "derivative_rule" && demo.rule === "chain") {
    const [multiplier, offset] = demo.inner ?? [3, 1];
    const expression = `(${formatMathExpression([{ coefficient: multiplier, variable: "x" }, { coefficient: offset }])})`;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For f(x) = ${expression}², is f′(x) = 2${expression}?`,
      `No. Multiply by the inside derivative ${multiplier}: 2${expression} × ${multiplier} = ${result(demo)}.`,
      `Right. The chain rule multiplies by the derivative of the inside: f′(x) = ${result(demo)}.`,
      `Differentiate the outside, then multiply by ${multiplier}: 2${expression} × ${multiplier} = ${result(demo)}.`,
    ];
  } else if (kind === "rate_of_change" && focus === "derivative_rule") {
    const polynomial = polynomialText(demo);
    const evaluated = result(demo);
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      "Is d/dx x³ = 3x³?",
      `No. The power rule gives d/dx x³ = 3x². Here f(x) = ${polynomial}, so f′(${demo.a}) = ${evaluated}.`,
      `Right. Lower the power by one: d/dx x³ = 3x²; here f′(${demo.a}) = ${evaluated}.`,
      `For this function, differentiate each term: f′(${demo.a}) = ${evaluated}. The exponent decreases by one.`,
    ];
  } else if (kind === "rate_of_change" && focus === "definite") {
    const [quadratic = 0, linear = 0, constant = 0] = demo.values ?? [];
    const fn = (x: number) => quadratic * x ** 2 + linear * x + constant;
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `For f(x) = ${polynomialText(demo)} from ${demo.a} to ${demo.b}, is the integral f(${demo.b}) − f(${demo.a})?`,
      `No. f(${demo.b}) − f(${demo.a}) = ${fn(Number(demo.b)) - fn(Number(demo.a))}, but the integral is F(${demo.b}) − F(${demo.a}) = ${result(demo)}.`,
      `Right. Integrate first, then subtract the antiderivative values: ${result(demo)}.`,
      `An antiderivative is evaluated at both bounds: F(${demo.b}) − F(${demo.a}) = ${result(demo)}.`,
    ];
  } else if (kind === "rate_of_change" && focus === "antiderivative") {
    [claimPrompt, feedbackYes, feedbackNo, reteachCopy] = [
      `Is x³ the full antiderivative of f(x) = ${polynomialText(demo)}?`,
      `Not the full family: add the constant. The antiderivative is ${result(demo)}.`,
      `Right. Include + C because every constant differentiates to zero.`,
      `Raise the power and divide by the new exponent, then include + C: ${result(demo)}.`,
    ];
  }
  const claim = `claim-${kind}`;
  const complexMisconception = kind === "vector_plane" && text("view") === "complex";
  const decreasingRiemannMisconception = kind === "rate_of_change" && focus === "riemann";
  const misconceptionState = {
    ...stateFor(0, false, claim),
    ...(complexMisconception ? { op: "multiply" } : {}),
    ...(decreasingRiemannMisconception ? { values: [-1, 0, 0] } : {}),
    showAnswer: false,
  };
  const reteachState: BatchTwoState = {
    ...stateFor(0, true),
    ...(complexMisconception ? { op: "multiply" } : {}),
    ...(decreasingRiemannMisconception ? { values: [-1, 0, 0] } : {}),
  };
  if (complexMisconception || decreasingRiemannMisconception) reteachState.answer = result(reteachState);
  const demoAnswer = result(demo);
  const guidedAnswer = result(guided);
  const demoWorkBeats = kind === "expression" && demo.ledger?.length
    ? demo.ledger.map((line, index) => beat(`algebra-step-${index + 1}`, `${line.expression} — ${line.reason}`, demo,
      index === demo.ledger!.length - 1 ? batchTwoWhy() : undefined))
    : [beat("work-the-values", batchTwoWork(demo), demo, batchTwoWhy())];
  return segment(segmentId, {
    kind,
    construct: kind,
    beats: [
      beat("name-the-model", kind === "ratio_table" && focus === "proportional_graph"
        ? `Mark the origin (0, 0) and the point (${demo.b}, ${demo.a}) on the line.`
        : promptFor(demo), demo),
      ...demoWorkBeats,
      beat("check-the-result", kind === "ratio_table" && focus === "proportional_graph"
        ? `The rule is ${demoAnswer}.`
        : kind === "expression" ? `The simplified expression is ${demoAnswer}.` : `The answer is ${demoAnswer}.`, stateFor(0, true)),
    ],
    guided: makeTask("guided", guided),
    misconception: {
      id: "named-misconception",
      prompt: claimPrompt,
      state: misconceptionState,
      claimHolds: batchTwoClaimHolds(kind, misconceptionState),
      feedbackYes,
      feedbackNo,
      reteach: [
        beat(
          "check-the-claim",
          feedbackYes,
          misconceptionState,
          batchTwoClaimHolds(kind, misconceptionState)
            ? "The displayed values satisfy the stated relationship."
            : "The displayed values do not satisfy the claim; compare them with the rule.",
        ),
        beat("show-correct-method", reteachCopy, reteachState),
      ],
      fresh: makeTask("fresh", fresh),
    },
  });
}

function numberChoices(answer: number, state: Record<string, unknown>, makeState?: (value: number) => Record<string, unknown>): Choice[] {
  const offsets = [1, -1, 2, -2, 3].map((offset) => answer + offset);
  const wrong = offsets.find((value) => value !== answer)!;
  const secondWrong = offsets.find((value) => value !== answer && value !== wrong)!;
  const stateFor = makeState ?? (() => state);
  return [
    { label: nlabel(answer), state: stateFor(answer) },
    { label: nlabel(wrong), state: stateFor(wrong) },
    { label: nlabel(secondWrong), state: stateFor(secondWrong) },
  ];
}

function coinSet(value: number): { denomination: 1 | 5 | 10 | 25; count: number }[] {
  let left = Math.max(0, Math.round(value));
  const coins: { denomination: 1 | 5 | 10 | 25; count: number }[] = [];
  for (const denomination of [10, 1] as const) {
    const count = Math.floor(left / denomination);
    if (count) coins.push({ denomination, count });
    left -= denomination * count;
  }
  return coins;
}

function clockLabel(minutes: number): string {
  const withinDay = ((Math.round(minutes) % 720) + 720) % 720;
  const hour = Math.floor(withinDay / 60) % 12 || 12;
  return `${hour}:${String(withinDay % 60).padStart(2, "0")}`;
}

function stateForMeasurement(
  tool: Extract<TeachingSpec, { kind: "measurement" }>["tool"],
  value: number,
  other: number | undefined,
  unit: string,
  denominator?: 1 | 2 | 4 | 8,
) {
  const withinClockDay = ((Math.round(value) % 720) + 720) % 720;
  const state = {
    tool,
    value,
    unit,
    ...(tool === "clock" ? {
      hour: Math.floor(withinClockDay / 60) % 12 || 12,
      minute: withinClockDay % 60,
    } : {}),
    ...(other !== undefined ? { other } : {}),
    ...(denominator !== undefined ? { denominator } : {}),
    ...(tool === "ruler" ? { start: 1 } : {}),
    ...(tool === "coins" ? { coins: coinSet(value) } : {}),
  };
  return state;
}

function fractionLabel(numerator: number, denominator: number): string {
  if (denominator === 1 || numerator % denominator === 0) return nlabel(numerator / denominator);
  return `${numerator}/${denominator}`;
}

function fractionAnswer(state: Extract<ReturnType<typeof segment>["model"], { kind: "fraction_ops" }>["beats"][number]["state"]): string {
  const result = fractionOperationResult(state as never);
  return fractionLabel(result.numerator, result.denominator);
}

function shapePromptAnswer(shape: "triangle" | "square" | "rectangle" | "rhombus" | "trapezoid" | "pentagon" | "hexagon" | "circle" | "cube", focus: string): number {
  const facts = shapeFacts(shape);
  if (focus === "sides_vertices") return facts.sides;
  if (focus === "flat_solid") return facts.solid ? 1 : 0;
  if (focus === "lines") return facts.parallelPairs;
  if (focus === "symmetry") return facts.symmetryAxes;
  if (focus === "equal_shares") return 4;
  return facts.vertices;
}

function patternAnswer(state: Parameters<typeof patternTerms>[0]): string | number {
  return patternTerms(state, 6)[5]!;
}

function functionCompositionSegment(spec: Extract<TeachingSpec, { kind: "pattern" }>, segmentId: string): TeachingSegment {
  const f = spec.f!;
  const g = spec.g!;
  const apply = (rule: "add" | "multiply", by: number, value: number) => rule === "add" ? value + by : value * by;
  const fText = f.rule === "add" ? `x + ${f.by}` : formatCoefficientTerm(f.by, "x");
  const gText = g.rule === "add" ? `x + ${g.by}` : formatCoefficientTerm(g.by, "x");
  const makeState = (x: number, claim = false) => ({ view: "compose" as const, start: x, step: 1, x, f, g, ...(claim ? { claim: "function-order" as const } : {}) });
  const value = (x: number) => apply(f.rule, f.by, apply(g.rule, g.by, x));
  const reverse = (x: number) => apply(g.rule, g.by, apply(f.rule, f.by, x));
  const work = (x: number) => {
    const inner = apply(g.rule, g.by, x);
    return `First g(${x}) = ${inner}; then f(${inner}) = ${value(x)}.`;
  };
  const choices = (x: number) => [
    { label: String(value(x)), state: makeState(x) },
    { label: String(reverse(x)), state: makeState(x) },
    { label: String(apply(f.rule, f.by, x)), state: makeState(x) },
  ];
  const demoX = spec.x ?? spec.start;
  const guidedX = demoX + 1;
  const freshX = demoX + 4;
  const claim = makeState(demoX, true);
  return segment(segmentId, {
    kind: "pattern",
    construct: "pattern_rule",
    beats: [
      beat("compose-rules", `Use f(x) = ${fText} and g(x) = ${gText} at x = ${demoX}.`, makeState(demoX)),
      beat("compose-inside", work(demoX), makeState(demoX), "Evaluate the inside function first; its output becomes the outside input."),
      beat("compose-result", `f(g(${demoX})) = ${value(demoX)}.`, makeState(demoX)),
    ],
    guided: task(segmentId, "pattern", "compose-guided", `Given f(x) = ${fText} and g(x) = ${gText}, what is f(g(${guidedX}))?`,
      choices(guidedX), 0, `g(${guidedX}) = ${apply(g.rule, g.by, guidedX)}, so f(g(${guidedX})) = ${value(guidedX)}.`, makeState(guidedX)),
    misconception: {
      id: "composition-order",
      prompt: `At x = ${demoX}, is f(g(${demoX})) equal to g(f(${demoX}))?`,
      state: claim,
      claimHolds: patternClaimHolds(claim as never),
      feedbackYes: `f(g(${demoX})) = ${value(demoX)}, but g(f(${demoX})) = ${reverse(demoX)}; changing the order changes the result.`,
      feedbackNo: "Right. In f(g(x)), evaluate g first, then use that output in f.",
      reteach: [beat("compose-reteach", work(demoX), makeState(demoX))],
      fresh: task(segmentId, "pattern", "compose-fresh", `Given f(x) = ${fText} and g(x) = ${gText}, what is f(g(${freshX}))?`,
        choices(freshX), 0, `g(${freshX}) = ${apply(g.rule, g.by, freshX)}, so f(g(${freshX})) = ${value(freshX)}.`, makeState(freshX)),
    },
  });
}

function openLineAnswer(state: Parameters<typeof openLineLanding>[0] & { focus: string; roundTo?: number; other?: number; irrational?: string; radicand?: number; offset?: number }): number {
  if (state.focus === "round" && state.roundTo !== undefined) return openLineRound(state.start, state.roundTo);
  if (state.focus === "absolute") return Math.abs(state.start);
  if (state.focus === "compare" || state.focus === "signed") return Math.max(state.start, state.other ?? state.start);
  if (state.focus === "irrational") {
    const target = state.radicand !== undefined ? Math.sqrt(state.radicand) + (state.offset ?? 0)
      : state.irrational === "sqrt2_plus" ? Math.SQRT2 + 1
        : state.irrational?.startsWith("sqrt") ? Math.sqrt(Number(state.irrational.slice(4)))
        : state.start;
    return Number(target.toFixed(1));
  }
  return openLineLanding(state);
}

function placeList(value: number): { power: number; count: number }[] {
  let remaining = Number(Math.abs(value).toFixed(3));
  const places: { power: number; count: number }[] = [];
  for (let power = 6; power >= -3; power--) {
    const unit = 10 ** power;
    const count = Math.floor((remaining + 1e-9) / unit);
    if (count > 0) places.push({ power, count });
    remaining = Number((remaining - count * unit).toFixed(6));
  }
  return places.length ? places : [{ power: 0, count: 0 }];
}

function placeAnswer(focus: string, value: number, other?: number): number {
  if (focus === "ten_more") return value + 10;
  if (focus === "add_regroup" || focus === "decimal_add") return value + (other ?? 0);
  if (focus === "subtract_regroup") return value - (other ?? 0);
  if (focus === "multiply_tens") return value * (other ?? 10);
  if (focus === "ten_times") return value * 10;
  if (focus === "power_shift") return value * (other ?? 10);
  return value;
}

function fractionState(
  op: Extract<TeachingSpec, { kind: "fraction_ops" }>["op"],
  a: [number, number],
  b?: [number, number],
  whole?: number,
  showResult = false,
  claim?: "add-denominators" | "multiply-bigger" | "divide-unit-shrinks",
) {
  return {
    op,
    a: { numerator: a[0], denominator: a[1] },
    ...(b ? { b: { numerator: b[0], denominator: b[1] } } : {}),
    ...(whole !== undefined ? { whole } : {}),
    ...(op === "tenths_hundredths" && b ? { decimalA: a[0] / a[1], decimalB: b[0] / b[1] } : {}),
    ...(showResult ? { showResult } : {}),
    ...(claim ? { claim } : {}),
  };
}

function topicKind(kind: string): kind is TopicKind {
  return ["count_compare", "shape_attributes", "measurement", "data_display", "pattern", "open_line", "place_value", "tape_diagram", "fraction_ops", "area_model", ...BATCH_TWO_KINDS].includes(kind);
}

export function generateTopicMathScene(spec: TeachingSpec, segmentId: string): TeachingSegment | null {
  if (!topicKind(spec.kind)) return null;
  if (isBatchTwoKind(spec.kind)) return generateBatchTwoMathScene(spec as unknown as TopicSpec, segmentId);

  if (spec.kind === "count_compare") {
    if (![spec.left, spec.right].every((value) => Number.isInteger(value) && value >= 0 && value <= 12)) return null;
    const demoLeft = spec.focus === "more_fewer" ? spec.left : clamp(Math.max(2, spec.left), 2, 7);
    const demoRight = spec.focus === "more_fewer" ? spec.right : spec.focus === "match" ? demoLeft : Math.max(0, demoLeft - 1);
    const guidedLeft = Math.min(9, demoLeft + 1);
    const guidedRight = spec.focus === "match" ? guidedLeft : Math.max(0, guidedLeft - 2);
    const freshLeft = Math.min(10, guidedLeft + 1);
    const freshRight = spec.focus === "match" ? freshLeft : Math.max(0, freshLeft - 3);
    const state = (leftCount: number, rightCount: number, showTags = false, spread = false, claim?: "spread-more" | "touch-twice") => ({
      focus: spec.focus, leftCount, rightCount, showTags, spread, ...(claim ? { claim } : {}),
    });
    const countChoices = (answer: number, source: ReturnType<typeof state>) =>
      [answer, Math.max(0, answer - 1), answer + 1].filter((value, index, all) => all.indexOf(value) === index)
        .map((value) => ({ label: nlabel(value), state: source }));
    const makeTask = (id: string, left: number, right: number) => {
      if (spec.focus === "more_fewer") {
        const answer = left > right ? 0 : left < right ? 2 : 1;
        return task(segmentId, spec.kind, id, `Which group has more: ${left} counters or ${right} counters?`, [
          { label: "Left group" }, { label: "The same number" }, { label: "Right group" },
        ], answer, `${left > right ? "The left" : left < right ? "The right" : "Both"} group has ${Math.max(left, right)} counters.`, state(left, right));
      }
      if (spec.focus === "one_more" || spec.focus === "one_less") {
        const answer = spec.focus === "one_more" ? left + 1 : Math.max(0, left - 1);
        return task(segmentId, spec.kind, id, spec.focus === "one_more" ? `What is one more than ${left}?` : `What is one less than ${left}?`,
          countChoices(answer, state(left, right)), 0, `There ${answer === 1 ? "is" : "are"} ${countPhrase(answer, "counter")}, ${spec.focus === "one_more" ? "one more" : "one less"} than ${left}.`, state(left, right));
      }
      const answer = spec.focus === "match" ? Math.min(left, right) : left;
      const noun = spec.focus === "match" ? "pair" : "counter";
      return task(segmentId, spec.kind, id, spec.focus === "match" ? `How many pairs can you make from ${left} red counters and ${right} blue counters?` : `How many counters are in this group of ${left}?`, countChoices(answer, state(left, right)), 0, `${countPhrase(answer, noun)} ${answer === 1 ? "is" : "are"} counted once each.`, state(left, right));
    };
    const misconception = state(demoLeft, demoLeft, false, true, "spread-more");
    const model = {
      kind: spec.kind,
      construct: "count_and_compare",
      beats: [
        beat("touch-once", `Touch ${demoLeft} counters in the first group once each: ${Array.from({ length: demoLeft }, (_, index) => index + 1).join(", ")}.`, state(demoLeft, 0, true), "One touch gets one number tag."),
        ...(spec.focus === "more_fewer" ? [
          beat("touch-second-group", `Touch the ${demoRight} counters in the second group once each: ${Array.from({ length: demoRight }, (_, index) => index + 1).join(", ")}.`, state(demoLeft, demoRight, true), "Count both groups once before comparing."),
          beat("match-lines", `${countPhrase(countComparePairs(state(demoLeft, demoRight)), "pair")} form; ${countPhrase(countCompareLeftover(state(demoLeft, demoRight)), "counter")} ${countCompareLeftover(state(demoLeft, demoRight)) === 1 ? "is" : "are"} left over.`, state(demoLeft, demoRight), "Pair one counter from each group; the unpaired counters are the difference."),
        ] : [
          beat("last-tag", `The last tag is ${demoLeft}, so the group has ${demoLeft} counters.`, state(demoLeft, 0, true), "The last number tells how many."),
          beat("match-lines", `${countPhrase(countComparePairs(state(demoLeft, demoRight)), "pair")} form; ${countPhrase(countCompareLeftover(state(demoLeft, demoRight)), "counter")} ${countCompareLeftover(state(demoLeft, demoRight)) === 1 ? "is" : "are"} left over.`, state(demoLeft, demoRight), "Pair one counter from each group."),
        ]),
      ],
      guided: makeTask("count-guided", guidedLeft, guidedRight),
      misconception: {
        id: "spread-same-count",
        prompt: `There are ${demoLeft} counters. If we spread them out, are there more than ${demoLeft}?`,
        state: misconception,
        claimHolds: countCompareClaimHolds(misconception),
        feedbackYes: `The spaces make ${demoLeft} counters look farther apart, but the count stays ${demoLeft}.`,
        feedbackNo: `Right. There are still ${demoLeft} counters; spacing does not add any.`,
        reteach: [beat("touch-each", `Touch the ${demoLeft} counters once each: ${Array.from({ length: demoLeft }, (_, index) => index + 1).join(", ")}.`, state(demoLeft, 0, true), "The last tag gives the count.")],
        fresh: makeTask("count-fresh", freshLeft, freshRight),
      },
    };
    return segment(segmentId, model);
  }

  if (spec.kind === "shape_attributes") {
    const demoShape = spec.focus === "symmetry" && (spec.shape === "circle" || spec.shape === "cube") ? "hexagon" : spec.shape;
    const otherShapes = ["triangle", "square", "rectangle", "rhombus", "trapezoid", "pentagon", "hexagon", "circle", "cube"] as const;
    const symmetryShapes = ["triangle", "square", "rectangle", "rhombus", "trapezoid", "pentagon", "hexagon"] as const;
    const guidedShape = spec.focus === "symmetry"
      ? symmetryShapes[(symmetryShapes.indexOf(demoShape as typeof symmetryShapes[number]) + 1) % symmetryShapes.length]!
      : otherShapes[(otherShapes.indexOf(demoShape) + 1) % otherShapes.length]!;
    const freshShape = spec.focus === "symmetry"
      ? symmetryShapes[(symmetryShapes.indexOf(demoShape as typeof symmetryShapes[number]) + 3) % symmetryShapes.length]!
      : otherShapes[(otherShapes.indexOf(demoShape) + 3) % otherShapes.length]!;
    const demoShares = spec.shares ?? 4;
    const guidedShares = demoShares === 3 ? 4 : 3;
    const freshShares = demoShares === 5 ? 6 : 5;
    if (spec.focus === "equal_shares" && (!Number.isInteger(demoShares) || demoShares < 3 || demoShares > 10)) return null;
    const state = (shape: typeof demoShape, extra: Record<string, unknown> = {}) => ({ focus: spec.focus, shape, ...(spec.shares ? { shares: spec.shares } : {}), ...extra });
    type ShapeTask = {
      prompt: string;
      answer: string;
      labels: string[];
      choiceShapes?: readonly (typeof demoShape)[];
      choiceShape?: typeof demoShape;
      shares?: number;
    };
    const shapeTask = (shape: typeof demoShape, shares = demoShares): ShapeTask => {
      const facts = shapeFacts(shape);
      const distinct = (labels: string[]) => {
        const result = labels.filter((label, index) => labels.indexOf(label) === index);
        while (result.length < 3) result.push(nlabel(Number(result.at(-1) ?? 0) + 1));
        return result;
      };
      if (spec.focus === "name" || spec.focus === "classify" || spec.focus === "definitions") {
        return { prompt: "Which shape is a triangle?", answer: "triangle", labels: ["triangle", "square", "cube"], choiceShapes: ["triangle", "square", "cube"] as const };
      }
      if (spec.focus === "flat_solid") return { prompt: "Is a cube flat or solid?", answer: "Solid", labels: ["Solid", "Flat", "Both"], choiceShape: "cube" as const };
      if (spec.focus === "hierarchy") return { prompt: "Is every square also a rectangle?", answer: "Yes", labels: ["Yes", "No", "Sometimes"], choiceShape: "square" as const };
      if (spec.focus === "equal_shares") return {
        prompt: `A ${shape} is split into ${shares} equal parts. How many parts make one share?`,
        answer: "1", labels: ["1", "2", String(shares)], choiceShape: shape, shares,
      };
      if (spec.focus === "lines") return { prompt: `How many pairs of parallel sides does a ${shape} have?`, answer: nlabel(facts.parallelPairs), labels: distinct([nlabel(facts.parallelPairs), nlabel(facts.parallelPairs + 1), nlabel(facts.parallelPairs > 1 ? facts.parallelPairs - 1 : facts.parallelPairs + 2)]) };
      if (spec.focus === "symmetry") return { prompt: `How many lines of symmetry does a ${shape} have?`, answer: nlabel(facts.symmetryAxes), labels: distinct([nlabel(facts.symmetryAxes), nlabel(facts.symmetryAxes + 1), nlabel(facts.symmetryAxes > 1 ? facts.symmetryAxes - 1 : facts.symmetryAxes + 2)]) };
      const attribute = spec.focus === "sides_vertices" ? "sides" : "vertices";
      const count = attribute === "sides" ? facts.sides : facts.vertices;
      return { prompt: `How many ${attribute} does a ${shape} have?`, answer: nlabel(count), labels: distinct([nlabel(count), nlabel(count + 1), nlabel(Math.max(0, count - 1))]) };
    };
    const guidedShapeTask = shapeTask(guidedShape, guidedShares);
    const freshShapeTask = spec.focus === "name" || spec.focus === "classify" || spec.focus === "definitions"
      ? { prompt: "Which shape is a pentagon?", answer: "pentagon", labels: ["pentagon", "hexagon", "triangle"], choiceShapes: ["pentagon", "hexagon", "triangle"] as const }
      : shapeTask(freshShape, freshShares);
    const guidedChoiceShape = guidedShapeTask.choiceShape ?? guidedShape;
    const guidedAnswerShape = guidedShapeTask.choiceShapes?.[guidedShapeTask.labels.indexOf(guidedShapeTask.answer)] ?? guidedChoiceShape;
    const freshChoiceShape = "choiceShape" in freshShapeTask ? freshShapeTask.choiceShape ?? freshShape : freshShape;
    const freshAnswerShape = ("choiceShapes" in freshShapeTask
      ? freshShapeTask.choiceShapes?.[freshShapeTask.labels.indexOf(freshShapeTask.answer)]
      : undefined) ?? freshChoiceShape;
    const guidedChoices = guidedShapeTask.labels.map((label, index) => ({
      label,
      state: state(guidedShapeTask.choiceShapes?.[index] ?? guidedChoiceShape, {
        ...(guidedShapeTask.shares ? { shares: guidedShapeTask.shares } : {}),
      }),
    }));
    const freshChoices = freshShapeTask.labels.map((label, index) => ({
      label,
      state: state(("choiceShapes" in freshShapeTask ? freshShapeTask.choiceShapes?.[index] : undefined) ?? freshChoiceShape, {
        ...("shares" in freshShapeTask && freshShapeTask.shares ? { shares: freshShapeTask.shares } : {}),
      }),
    }));
    const claimShares = spec.shares ?? 4;
    const claimState = spec.focus === "equal_shares"
      ? state("rectangle", { shares: claimShares, shareWeights: Array.from({ length: claimShares }, (_, index) => index === 0 ? 2 : 1), claim: "unequal-shares" })
      : spec.focus === "triangle_inequality"
        ? state("triangle", { sideLengths: [2, 3, 6], claim: "triangle-inequality" })
        : spec.focus === "hierarchy"
          ? state("square", { claim: "square-not-rectangle" })
          : state("triangle", { rotated: true, claim: "rotated-triangle" });
    const misconceptionPrompt = spec.focus === "equal_shares"
      ? `Are unequal pieces still ${claimShares === 2 ? "halves" : claimShares === 3 ? "thirds" : "fourths"} just because there are ${claimShares} pieces?`
      : spec.focus === "triangle_inequality"
        ? "Can side lengths 2, 3, and 6 make a triangle?"
        : spec.focus === "hierarchy"
          ? "Is a square not a rectangle?"
          : "Does turning a triangle make it a different kind of shape?";
    const demoFacts = shapeFacts(demoShape);
    const demoCaption = spec.focus === "equal_shares"
      ? `Split the ${demoShape} into ${demoShares} equal parts; one part is one share: 1/${demoShares}.`
      : spec.focus === "hierarchy"
        ? "A square has 4 right angles, so it is a rectangle."
        : spec.focus === "triangle_inequality"
          ? "For side lengths 2, 3, and 6, 2 + 3 = 5, which is less than 6."
          : spec.focus === "symmetry" ? `A ${demoShape} has ${demoFacts.symmetryAxes} lines of symmetry.`
            : spec.focus === "lines" ? `A ${demoShape} has ${demoFacts.parallelPairs} pairs of parallel sides.`
          : `This ${demoShape} has ${demoFacts.sides} sides and ${demoFacts.vertices} vertices.`;
    const guidedPrompt = guidedShapeTask.prompt;
    const guidedRight = spec.focus === "equal_shares"
      ? `One of ${guidedShares} equal parts is 1 share.`
      : spec.focus === "name" || spec.focus === "classify" || spec.focus === "definitions"
        ? "A triangle has 3 sides."
        : spec.focus === "flat_solid"
          ? "A cube is solid."
      : spec.focus === "hierarchy"
            ? "Yes. A square has 4 right angles, so it fits the rectangle definition."
            : spec.focus === "lines"
              ? `A ${guidedShape} has ${shapeFacts(guidedShape).parallelPairs} pairs of parallel sides.`
              : spec.focus === "symmetry"
                ? `A ${guidedShape} has ${shapeFacts(guidedShape).symmetryAxes} lines of symmetry.`
                : `A ${guidedShape} has ${shapeFacts(guidedShape).sides} sides and ${shapeFacts(guidedShape).vertices} vertices.`;
    const freshRight = spec.focus === "equal_shares"
      ? `One of ${freshShares} equal parts is 1 share.`
      : spec.focus === "name" || spec.focus === "classify" || spec.focus === "definitions"
        ? "A pentagon has 5 sides."
      : spec.focus === "flat_solid"
          ? "A cube is solid."
          : spec.focus === "hierarchy"
            ? "Yes. A square is a rectangle."
            : spec.focus === "lines"
              ? `A ${freshShape} has ${shapeFacts(freshShape).parallelPairs} pairs of parallel sides.`
              : spec.focus === "symmetry"
                ? `A ${freshShape} has ${shapeFacts(freshShape).symmetryAxes} lines of symmetry.`
                : `A ${freshShape} has ${shapeFacts(freshShape).sides} sides and ${shapeFacts(freshShape).vertices} vertices.`;
    return segment(segmentId, {
      kind: spec.kind,
      construct: "shape_attributes",
      beats: [
        beat("shape-name", `This shape is a ${demoShape}.`, state(demoShape), "A shape keeps its name when it turns."),
        beat("shape-count", demoCaption, state(demoShape, { highlight: spec.focus === "sides_vertices" ? "vertices" : "sides" }),
          spec.focus === "equal_shares" ? "Equal shares have the same size." : "Count the defining sides and vertices."),
        beat("shape-classify", shapeFacts(demoShape).solid ? "A cube is a solid shape." : "This is a flat shape.",
          state(demoShape, { ...(spec.focus === "equal_shares" ? { shares: demoShares } : {}), highlight: spec.focus === "flat_solid" ? "right" : "symmetry" })),
      ],
      guided: task(segmentId, spec.kind, "shape-guided", guidedPrompt, guidedChoices, guidedShapeTask.labels.indexOf(guidedShapeTask.answer), guidedRight,
        state(guidedAnswerShape, { ...(guidedShapeTask.shares ? { shares: guidedShapeTask.shares } : {}) })),
      misconception: {
        id: "shape-classification",
        prompt: misconceptionPrompt,
        state: claimState,
        claimHolds: shapeClaimHolds(claimState as never),
        feedbackYes: spec.focus === "equal_shares" ? `One of ${claimShares} equal pieces is one share; unequal pieces are not equal shares.`
          : spec.focus === "hierarchy" ? "A square has four right angles, so it meets the rectangle definition."
            : spec.focus === "triangle_inequality" ? "2 + 3 is only 5, which is less than 6, so the sides cannot close into a triangle."
              : "The triangle still has 3 sides and 3 vertices after turning.",
        feedbackNo: spec.focus === "equal_shares" ? "Right. Equal shares have the same size."
          : spec.focus === "hierarchy" ? "Right. A square is a special rectangle."
            : spec.focus === "triangle_inequality" ? "Right. The two shorter sides must add to more than 6."
              : "Right. A turn changes direction, not the triangle's attributes.",
        reteach: [beat("shape-attributes-again", spec.focus === "triangle_inequality" ? "2 + 3 = 5, which is shorter than 6, so these sides cannot make a triangle."
          : spec.focus === "hierarchy" ? "A square has four right angles, so it fits the rectangle definition."
            : spec.focus === "equal_shares" ? `${claimShares} equal pieces make ${claimShares} equal shares; each share has the same size.`
              : `A ${demoShape} has ${demoFacts.sides} sides and ${demoFacts.vertices} vertices, even when turned.`, state(demoShape, { rotated: true }), "Use the defining attributes to check the claim.")],
        fresh: task(segmentId, spec.kind, "shape-fresh", freshShapeTask.prompt, freshChoices, freshShapeTask.labels.indexOf(freshShapeTask.answer), freshRight,
          state(freshAnswerShape, { ...("shares" in freshShapeTask && freshShapeTask.shares ? { shares: freshShapeTask.shares } : {}) })),
      },
    });
  }

  if (spec.kind === "measurement") {
    if (!Number.isFinite(spec.value) || spec.value < 0 || (spec.other !== undefined && spec.other < 0)) return null;
    const denominator = spec.denominator ?? 1;
    const demoValue = spec.tool === "clock" ? Math.round(spec.value % 720) : Math.max(1, Math.round(spec.value));
    const guidedValue = spec.tool === "clock" ? (demoValue + 67) % 720 : demoValue + 3;
    const freshValue = spec.tool === "clock" ? (demoValue + 143) % 720 : demoValue + (spec.tool === "coins" ? 10 : 6);
    const demoOther = spec.other ?? Math.max(1, demoValue - 2);
    const guidedOther = demoOther + 2;
    const freshOther = demoOther + 4;
    const makeState = (value: number, other?: number) => stateForMeasurement(spec.tool, spec.tool === "ruler" ? value + 1 : value, other, spec.unit, denominator);
    const answerOf = (state: ReturnType<typeof makeState>) => measurementValue(state as never);
    const demo = makeState(demoValue, demoOther);
    const guided = makeState(guidedValue, guidedOther);
    const fresh = makeState(freshValue, freshOther);
    const correct = spec.tool === "compare_length" ? Math.max(guidedValue, guidedOther) : answerOf(guided);
    const freshCorrect = answerOf(fresh);
    const choiceFor = (value: number, other: number | undefined, answer: number) => numberChoices(answer, makeState(value, other));
    let claimState: Record<string, unknown>;
    if (spec.tool === "ruler") claimState = { ...makeState(8), claim: "ruler-endmark" };
    else if (spec.tool === "clock") claimState = { tool: "clock", value: 7 * 60 + 45, unit: "minute", claim: "ignore-hour" };
    else if (spec.tool === "coins") claimState = {
      tool: "coins", value: 4, other: 25, unit: "cent",
      coins: [{ denomination: 1, count: 4 }], otherCoins: [{ denomination: 25, count: 1 }], claim: "coin-count",
    };
    else claimState = { ...makeState(7, 4), claim: "unaligned-lengths" };
    const misconceptionPrompt = spec.tool === "ruler"
      ? "A strip starts at 1 cm and ends at 8 cm. Is its length 8 cm?"
      : spec.tool === "clock"
        ? "At 7:45, can we tell the time by ignoring the hour hand?"
        : spec.tool === "coins"
          ? "Four pennies are 4 cents and one quarter is 25 cents. Do more coins always mean more money?"
          : spec.tool === "compare_length" ? "A 7 cm strip and a 4 cm strip have ends that do not line up. Is that a fair comparison?"
          : spec.tool === "scale" ? "A 7-block stack is lighter than a 4-block stack. Is that true?"
              : "A jug with 7 cups holds less than a jug with 4 cups. Is that true?";
    const guidedLabel = spec.tool === "clock" ? clockLabel(guided.value) : nlabel(correct);
    const freshLabel = spec.tool === "clock" ? clockLabel(fresh.value) : nlabel(freshCorrect);
    const unit = spec.tool === "coins" ? "cent" : spec.unit === "unit" ? "centimeter" : spec.unit;
    const pluralUnit = unit === "cent" ? "cents" : unit === "inch" ? "inches" : `${unit}s`;
    const measureHints: [string, string] = spec.tool === "coins"
      ? ["Add the value of each coin.", "Count cents, not coins."]
      : spec.tool === "clock"
        ? ["Read the minute hand first.", "Use the hour hand to find the hour."]
        : spec.tool === "ruler"
          ? ["Start at the first mark, not zero.", "Subtract the start mark from the end mark."]
          : spec.tool === "compare_length"
            ? ["Line up the starting edges.", "Compare the end marks."]
            : spec.tool === "scale"
              ? ["Count the blocks on each stack.", "Use weight, not how spread out the blocks are."]
              : ["Read the liquid level on the scale.", "Compare the marked amounts."];
    const coinChoices = (source: ReturnType<typeof makeState>, value: number) => {
      const coins = source.coins ?? [];
      const count = coins.reduce((sum, coin) => sum + coin.count, 0);
      const largestDenomination = Math.max(...coins.map((coin) => coin.denomination));
      const largestSubtotal = coins.filter((coin) => coin.denomination === largestDenomination)
        .reduce((sum, coin) => sum + coin.denomination * coin.count, 0);
      const labels = [value, count, largestSubtotal].filter((candidate, index, all) => all.indexOf(candidate) === index);
      for (let offset = 1; labels.length < 3; offset++) {
        const candidate = value + offset;
        if (!labels.includes(candidate)) labels.push(candidate);
      }
      return labels.slice(0, 3).map((label) => ({ label: amountPhrase(label, "cent"), state: source }));
    };
    const choices = spec.tool === "clock"
      ? [
          { label: clockLabel(guidedValue), state: guided },
          { label: clockLabel((guidedValue + 60) % 720), state: guided },
          { label: clockLabel((guidedValue + 120) % 720), state: guided },
        ]
      : spec.tool === "compare_length"
        ? (guided.value === guided.other
          ? [
              { label: `First length: ${amountPhrase(guided.value, spec.unit === "unit" ? "centimeter" : spec.unit)}`, state: guided },
              { label: `Second length: ${amountPhrase(guided.other ?? 0, spec.unit === "unit" ? "centimeter" : spec.unit)}`, state: guided },
              { label: "They are equal", state: guided },
            ]
          : [
              { label: amountPhrase(guided.value, spec.unit === "unit" ? "centimeter" : spec.unit), state: guided },
              { label: amountPhrase(guided.other ?? 0, spec.unit === "unit" ? "centimeter" : spec.unit), state: guided },
              { label: "They are equal", state: guided },
            ])
        : spec.tool === "coins"
          ? coinChoices(guided, correct)
        : choiceFor(guidedValue, guidedOther, correct);
    const freshChoices = spec.tool === "clock"
      ? [
          { label: clockLabel(freshValue), state: fresh },
          { label: clockLabel((freshValue + 60) % 720), state: fresh },
          { label: clockLabel((freshValue + 120) % 720), state: fresh },
        ]
      : spec.tool === "compare_length"
        ? (fresh.value === fresh.other
          ? [
              { label: `First length: ${amountPhrase(fresh.value, spec.unit === "unit" ? "centimeter" : spec.unit)}`, state: fresh },
              { label: `Second length: ${amountPhrase(fresh.other ?? 0, spec.unit === "unit" ? "centimeter" : spec.unit)}`, state: fresh },
              { label: "They are equal", state: fresh },
            ]
          : [
              { label: amountPhrase(fresh.value, spec.unit === "unit" ? "centimeter" : spec.unit), state: fresh },
              { label: amountPhrase(fresh.other ?? 0, spec.unit === "unit" ? "centimeter" : spec.unit), state: fresh },
              { label: "They are equal", state: fresh },
            ])
        : spec.tool === "coins"
          ? coinChoices(fresh, freshCorrect)
        : choiceFor(freshValue, freshOther, freshCorrect);
    return segment(segmentId, {
      kind: spec.kind,
      construct: "measurement",
      beats: [
        beat("measurement-tool", spec.tool === "coins" ? `Count the value of ${coinPhrase(demo.coins ?? [])}.`
          : spec.tool === "clock" ? "Read the hour hand and minute hand together."
            : "Read the marked scale from its starting point.", demo),
        beat("measurement-mark", spec.tool === "ruler"
          ? `The strip starts at 1 and ends at ${demo.value}; its length is ${amountPhrase(answerOf(demo), unit)}.`
          : spec.tool === "coins" ? `${coinPhrase(demo.coins ?? [])} are worth ${amountPhrase(answerOf(demo), unit)}.`
          : spec.tool === "clock" ? `The hands show ${clockLabel(demo.value)}.`
              : `The amount is ${amountPhrase(answerOf(demo), unit)}.`,
        demo, "Use each mark or coin's value, not just its appearance."),
        beat("measurement-check", spec.tool === "clock" ? `The time is ${clockLabel(demo.value)}.`
          : spec.tool === "coins" ? `${coinPhrase(demo.coins ?? [])} total ${amountPhrase(answerOf(demo), unit)}.`
            : `${amountPhrase(answerOf(demo), unit)} is the measured amount.`, demo),
      ],
      guided: task(segmentId, spec.kind, "measurement-guided",
        spec.tool === "clock" ? `What time is shown: ${guidedLabel}?`
          : spec.tool === "coins" ? `How much money is ${coinPhrase(guided.coins ?? [])}?`
            : spec.tool === "ruler" ? `A strip runs from 1 to ${guided.value} ${unit}s. How long is it?`
              : spec.tool === "compare_length" ? `Which is longer: ${amountPhrase(guided.value, unit)} or ${amountPhrase(guided.other ?? 0, unit)}?`
                : spec.tool === "liquid" ? `How much liquid is in a jug filled to ${nlabel(guidedValue)} ${pluralUnit}?`
                  : `How many blocks are on a stack of ${nlabel(guidedValue)} ${pluralUnit}?`,
      choices, spec.tool === "compare_length" ? guided.value === guided.other ? 2 : guided.value > (guided.other ?? 0) ? 0 : 1 : 0, spec.tool === "clock" ? `The hands show ${guidedLabel}.`
        : spec.tool === "coins" ? `${coinPhrase(guided.coins ?? [])} are worth ${amountPhrase(correct, unit)}.`
          : spec.tool === "compare_length" ? guided.value === guided.other ? "They are equal." : `${amountPhrase(Math.max(guided.value, guided.other ?? 0), unit)} is longer than ${amountPhrase(Math.min(guided.value, guided.other ?? 0), unit)}.`
            : `The measurement is ${amountPhrase(correct, unit)}.`, guided, measureHints),
      misconception: {
        id: "measurement-misread",
        prompt: misconceptionPrompt,
        state: claimState,
        claimHolds: measurementClaimHolds(claimState as never),
        feedbackYes: spec.tool === "coins" ? "Four pennies are 4 cents, but one quarter is 25 cents; more coins do not always mean more money."
          : spec.tool === "clock" ? "The hour hand matters too; at 3:45, the hour is between 3 and 4."
            : spec.tool === "ruler" ? "Subtract the start mark 1 from the end mark; do not use the end mark alone."
              : spec.tool === "scale" ? "A stack of 7 blocks is heavier than one of 4 blocks."
                : spec.tool === "liquid" ? "Seven cups is more liquid than four cups."
              : "Line up the starting edges before comparing the marked amounts.",
        feedbackNo: spec.tool === "coins" ? "Right. Count each coin's value: four pennies are 4 cents, while one quarter is 25 cents."
          : spec.tool === "ruler" ? "Right. A strip from 1 to 7 is 6 centimeters long."
            : "Right. Use the marks and values in this example.",
        reteach: [beat("measurement-lineup", spec.tool === "coins"
          ? "Four pennies are 4 cents; one quarter is 25 cents. The quarter is worth more, even though there is only one coin."
          : spec.tool === "ruler" ? `End mark ${guided.value} minus start mark 1 gives ${guided.value - 1} ${pluralUnit}.`
            : spec.tool === "clock" ? `At ${clockLabel(7 * 60 + 45)}, the hour hand is between 7 and 8.`
              : `Start both marks together, then compare ${guided.value} and ${guided.other ?? 0}.`,
        spec.tool === "coins" ? claimState : makeState(6, 3), "Use the actual values in this example.")],
        fresh: task(segmentId, spec.kind, "measurement-fresh",
        spec.tool === "clock" ? `What time is shown: ${freshLabel}?`
            : spec.tool === "coins" ? `How much money is ${coinPhrase(fresh.coins ?? [])}?`
              : spec.tool === "ruler" ? `A strip runs from 1 to ${fresh.value} ${unit}s. How long is it?`
                : spec.tool === "compare_length" ? `Which is longer: ${amountPhrase(fresh.value, unit)} or ${amountPhrase(fresh.other ?? 0, unit)}?`
              : spec.tool === "liquid" ? `A jug contains ${amountPhrase(freshCorrect, unit)}. How much liquid is there?`
                : spec.tool === "scale" ? `A stack has ${amountPhrase(freshCorrect, unit)}. How many blocks?`
                  : `What is the measured length: ${amountPhrase(freshCorrect, unit)}?`,
        freshChoices, spec.tool === "compare_length" ? fresh.value === fresh.other ? 2 : fresh.value > (fresh.other ?? 0) ? 0 : 1 : 0, spec.tool === "clock" ? `The hands show ${freshLabel}.`
          : spec.tool === "coins" ? `${coinPhrase(fresh.coins ?? [])} are worth ${amountPhrase(freshCorrect, unit)}.`
          : spec.tool === "compare_length" ? fresh.value === fresh.other ? "They are equal." : `${amountPhrase(Math.max(fresh.value, fresh.other ?? 0), unit)} is longer than ${amountPhrase(Math.min(fresh.value, fresh.other ?? 0), unit)}.`
            : `The amount is ${amountPhrase(freshCorrect, unit)}.`, fresh, measureHints),
      },
    });
  }

  if (spec.kind === "data_display") {
    const values = spec.values.map((value) => Number(value));
    if (!values.length || values.some((value) => !Number.isFinite(value))) return null;
    const view = spec.view;
    const scale = spec.scale ?? 1;
    const makeState = (data: number[], claim?: "mean-middle" | "picture-scale" | "correlation-causation" | "range-count" | "compare-order", otherValues = spec.other) => ({
      view, focus: spec.focus, values: data, ...(otherValues ? { other: [...otherValues] } : {}),
      ...(scale !== 1 ? { scale } : {}), ...(claim ? { claim } : {}),
    });
    const demo = makeState(values);
    if (spec.focus === "fraction_difference") {
      const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
      const fractionLabel = (value: number): string => {
        const sign = value < 0 ? "−" : "";
        const eighths = Math.round(Math.abs(value) * 8);
        if (eighths === 0) return "0";
        const whole = Math.floor(eighths / 8);
        const rem = eighths % 8;
        if (rem === 0) return `${sign}${whole}`;
        const d = gcd(rem, 8);
        const frac = `${rem / d}/${8 / d}`;
        return whole > 0 ? `${sign}${whole} ${frac}` : `${sign}${frac}`;
      };
      const fractionValues = (arr: number[]) => arr.map(fractionLabel).join(", ");
      const fracChoices = (state: ReturnType<typeof makeState>, correctVal: number) => {
        const hi = Math.max(...state.values);
        const lo = Math.min(...state.values);
        const raw = [correctVal, hi, lo, correctVal + 0.125, correctVal + 0.25, Math.max(0.125, correctVal - 0.125)];
        const unique: number[] = [];
        for (const c of raw) {
          if (c > 0 && !unique.some((u) => Math.abs(u - c) < 1e-9)) unique.push(c);
          if (unique.length === 3) break;
        }
        return unique.map((v) => ({ label: fractionLabel(v), state }));
      };
      const demoMin = Math.min(...values);
      const demoMax = Math.max(...values);
      const demoDiff = demoMax - demoMin;
      const guidedVals = [0.125, 0.25, 0.5, 0.75, 0.875];
      const freshVals = [0.125, 0.375, 0.5, 0.625, 0.875];
      const guidedState = makeState(guidedVals);
      const freshState = makeState(freshVals);
      const guidedAns = dataDisplayAnswer(guidedState);
      const freshAns = dataDisplayAnswer(freshState);
      const guidedMin = Math.min(...guidedVals);
      const guidedMax = Math.max(...guidedVals);
      const freshMin = Math.min(...freshVals);
      const freshMax = Math.max(...freshVals);
      const fracMisconception = makeState([0.125, 0.25, 0.5, 0.75, 0.875], "compare-order");
      const fracHints: [string, string] = [
        "Find the longest and shortest measurements on the line plot.",
        "Subtract the shortest measurement from the longest measurement using fractions.",
      ];
      return segment(segmentId, {
        kind: spec.kind,
        construct: "data_display",
        beats: [
          beat("data-display", `The line plot shows fractional measurements: ${fractionValues(values)}.`, demo),
          beat(
            "data-values",
            `There are ${values.length} measurements on the line plot, from ${fractionLabel(demoMin)} to ${fractionLabel(demoMax)}.`,
            { ...demo, showCounts: true },
            "Read each mark on the line plot at its fraction tick mark.",
          ),
          beat(
            "data-summary",
            `The difference between the longest and shortest measurement is ${fractionLabel(demoMax)} − ${fractionLabel(demoMin)} = ${fractionLabel(demoDiff)}.`,
            demo,
            "Subtract the shortest measurement from the longest measurement.",
          ),
        ],
        guided: task(
          segmentId,
          spec.kind,
          "data-guided",
          `What is the difference between the longest and shortest measurement on the line plot: ${fractionValues(guidedVals)}?`,
          fracChoices(guidedState, guidedAns),
          0,
          `The difference is ${fractionLabel(guidedMax)} − ${fractionLabel(guidedMin)} = ${fractionLabel(guidedAns)}.`,
          guidedState,
          fracHints,
        ),
        misconception: {
          id: "data-display-misread",
          prompt: `On a line plot with measurements 1/8, 1/4, 1/2, 3/4, 7/8, is the difference between the longest and shortest measurement 7/8 + 1/8 = 1?`,
          state: fracMisconception,
          claimHolds: false,
          feedbackYes: "Adding gives the sum, not the difference. Subtract the shortest measurement from the longest: 7/8 − 1/8 = 3/4.",
          feedbackNo: "Right. To find the difference, subtract the shortest measurement from the longest: 7/8 − 1/8 = 3/4.",
          reteach: [
            beat(
              "data-sort",
              "Longest is 7/8 and shortest is 1/8. Subtract 7/8 − 1/8 = 6/8 = 3/4.",
              fracMisconception,
              "Difference means subtracting the shortest measurement from the longest.",
            ),
          ],
          fresh: task(
            segmentId,
            spec.kind,
            "data-fresh",
            `What is the difference between the longest and shortest measurement on this line plot: ${fractionValues(freshVals)}?`,
            fracChoices(freshState, freshAns),
            0,
            `The difference is ${fractionLabel(freshMax)} − ${fractionLabel(freshMin)} = ${fractionLabel(freshAns)}.`,
            freshState,
            fracHints,
          ),
        },
      });
    }
    const guidedValues = values.map((value) => value + 1);
    const freshValues = values.map((value) => value + 2);
    const guided = makeState(guidedValues, undefined, spec.other?.map((value) => value + 1));
    const fresh = makeState(freshValues, undefined, spec.other?.map((value) => value + 2));
    const answer = dataDisplayAnswer(guided);
    const freshAnswer = dataDisplayAnswer(fresh);
    const numericDataChoices = (state: ReturnType<typeof makeState>, value: number) => {
      const stats = dataDisplayStats(state as never);
      if (spec.focus === "compare") {
        const left = state.other?.length ? stats.median : (state.values[0] ?? 0);
        const right = state.other?.length ? dataDisplayStats({ ...state, values: state.other } as never).median : (state.values[1] ?? state.values[0] ?? 0);
        return (left === right ? [`First: ${nlabel(left)}`, `Second: ${nlabel(right)}`, "They are equal"] : [left, right, "They are equal"])
          .map((label) => ({ label: String(label), state }));
      }
      const distractors = spec.focus === "center" ? [stats.mean, stats.range]
        : spec.focus === "spread" ? [stats.iqr, stats.median]
          : spec.focus === "variability" ? [stats.range, stats.median]
            : spec.focus === "fit" ? [value * 2, value / 2]
              : [stats.median, stats.mean];
      const labels = [value, ...distractors].filter((candidate, index, all) =>
        Number.isFinite(candidate) && all.findIndex((other) => Math.abs(other - candidate) < 1e-9) === index,
      );
      for (let candidate = 0; labels.length < 3 && candidate < 20; candidate++) {
        const next = Math.max(0, value + candidate + 1);
        if (!labels.some((label) => Math.abs(label - next) < 1e-9)) labels.push(next);
      }
      return labels.slice(0, 3).map((label) => ({ label: nlabel(label), state }));
    };
    const dataCompareValues = (state: ReturnType<typeof makeState>) => {
      const stats = dataDisplayStats(state as never);
      return state.other?.length
        ? [stats.median, dataDisplayStats({ ...state, values: state.other } as never).median] as const
        : [state.values[0] ?? 0, state.values[1] ?? state.values[0] ?? 0] as const;
    };
    const dataCompareCorrect = (state: ReturnType<typeof makeState>) => {
      const [left, right] = dataCompareValues(state);
      return left === right ? 2 : left > right ? 0 : 1;
    };
    const dataCompareRight = (state: ReturnType<typeof makeState>) => {
      const [left, right] = dataCompareValues(state);
      return left === right ? "They are equal." : `${nlabel(Math.max(left, right))} is greater than ${nlabel(Math.min(left, right))}.`;
    };
    const dataComparePrompt = (state: ReturnType<typeof makeState>) => state.other?.length
      ? `Which median is greater: ${nlabel(dataDisplayStats(state as never).median)} from the first set or ${nlabel(dataDisplayStats({ ...state, values: state.other } as never).median)} from the second set? The first set is ${topicValues(state.values)}; the second is ${topicValues(state.other)}.`
      : `Which is greater, ${nlabel(state.values[0] ?? 0)} or ${nlabel(state.values[1] ?? state.values[0] ?? 0)}?`;
    const misconception = view === "picture"
      ? { ...makeState([3, 2, 4], "picture-scale"), scale: 2 }
      : view === "scatter"
        ? makeState([1, 2, 2, 4, 3, 5, 4, 7], "correlation-causation")
        : spec.focus === "compare"
          ? makeState([Math.min(values[0] ?? 0, values[1] ?? 0), Math.max(values[0] ?? 0, values[1] ?? 0)], "compare-order")
        : view === "box" && spec.focus === "spread"
          ? makeState([2, 4, 5, 7, 8, 9, 12], "range-count")
        : makeState([1, 8, 2, 10, 4], "mean-middle");
    const misconceptionPrompt = view === "picture"
      ? "A picture graph has 3 icons and each icon stands for 2. Are there 3 objects?"
      : view === "scatter"
        ? "The plotted points rise together. Does that prove one change caused the other?"
      : spec.focus === "compare"
        ? `For ${topicValues(values.slice(0, 2))}, is the smaller value greater than the larger value?`
      : view === "box" && spec.focus === "spread"
          ? "For 2, 4, 5, 7, 8, 9, 12, is the range 7 because there are 7 values?"
        : "For 1, 8, 2, 10, 4, is the middle entry 2 the mean?";
    const demoStats = dataDisplayStats(demo as never);
    const boxMinimum = Math.min(...values);
    const boxMaximum = Math.max(...values);
    const boxSpreadBeats = view === "box" && spec.focus === "spread" ? [
      beat("box-five-number-summary", `Five-number summary: minimum ${nlabel(boxMinimum)}, Q1 ${nlabel(demoStats.q1)}, median ${nlabel(demoStats.median)}, Q3 ${nlabel(demoStats.q3)}, maximum ${nlabel(boxMaximum)}.`, demo),
      beat("box-range", `Range = ${nlabel(boxMaximum)} − ${nlabel(boxMinimum)} = ${nlabel(demoStats.range)}.`, demo, "Range measures the full distance from minimum to maximum."),
      beat("box-iqr", `IQR = ${nlabel(demoStats.q3)} − ${nlabel(demoStats.q1)} = ${nlabel(demoStats.iqr)}.`, demo, "The IQR measures the middle half of the data."),
    ] : undefined;
    const dataHints: [string, string] = spec.focus === "fit"
      ? ["Compare how y changes as x changes.", "Slope is the change in y divided by the change in x."]
      : spec.focus === "spread"
      ? ["Find the smallest and largest values.", "Range is largest minus smallest; IQR uses the middle half."]
      : spec.focus === "center"
        ? ["Sort the values from least to greatest.", "The median is the middle after sorting."]
        : spec.focus === "variability"
          ? ["Sort the values and find Q1 and Q3.", "Subtract Q1 from Q3 to find the interquartile range."]
          : ["Read the values or marks in the display.", "Use the scale shown beside the display."];
    return segment(segmentId, {
      kind: spec.kind,
      construct: "data_display",
      beats: boxSpreadBeats ?? [
        beat("data-display", view === "scatter" ? `The plotted pairs are ${scatterPairs(values)}.` : `The values are ${topicValues(values)}.`, demo),
        beat("data-values", view === "scatter" ? `There are ${values.length / 2} plotted pairs: ${scatterPairs(values)}.` : `There are ${values.length} values: ${topicValues(values)}.`, { ...demo, showCounts: true }, "Count each value once; use the marked scale."),
        beat("data-summary", spec.focus === "compare" ? `${dataCompareRight(demo)}`
          : spec.focus === "spread" ? `The range is ${nlabel(demoStats.range)}; the IQR is ${nlabel(demoStats.iqr)}.`
          : spec.focus === "center" ? `The median is ${nlabel(demoStats.median)}.`
            : spec.focus === "variability" ? `The interquartile range is ${nlabel(demoStats.iqr)}.`
              : spec.focus === "fit" ? `The line-of-fit slope is ${nlabel(dataDisplayAnswer(demo as never))}; y rises that much for each 1-unit increase in x.`
            : spec.focus === "read" ? `The total is ${nlabel(dataDisplayAnswer(demo as never))}.`
              : `The mean is ${nlabel(demoStats.mean)}.`,
        demo, "Use the statistic named in the question."),
      ],
      guided: task(segmentId, spec.kind, "data-guided",
        spec.focus === "compare" ? dataComparePrompt(guided)
          : spec.focus === "center" ? `What is the median of ${topicValues(guidedValues)}?`
          : spec.focus === "spread" ? `What is the range of ${topicValues(guidedValues)}?`
            : spec.focus === "variability" ? `What is the interquartile range of ${topicValues(guidedValues)}?`
              : spec.focus === "fit" ? `What is the line-of-fit slope for the plotted pairs ${scatterPairs(guidedValues)}?`
                : spec.focus === "shape" ? `How many values are in the busiest group among ${topicValues(guidedValues)}?`
                  : spec.focus === "sort" ? `What is the smallest value after sorting ${topicValues(guidedValues)}?`
                    : spec.focus === "read" ? `What is the total of the counts ${topicValues(guidedValues)}?`
                        : spec.focus === "random_sample" || spec.focus === "inference" ? `What is the mean of these sample values: ${topicValues(guidedValues)}?`
                          : spec.focus === "normal" ? `A normal curve has mean ${guidedValues[0]} and spread ${guidedValues[1]}. Where is its center?`
                            : `How many values are shown: ${topicValues(guidedValues)}?`,
      numericDataChoices(guided, answer), spec.focus === "compare" ? dataCompareCorrect(guided) : 0,
      view === "box" && spec.focus === "spread"
        ? `The range is ${nlabel(Math.max(...guidedValues))} − ${nlabel(Math.min(...guidedValues))} = ${nlabel(answer)}.`
          : spec.focus === "compare" ? dataCompareRight(guided)
          : spec.focus === "center" ? `The median is ${nlabel(answer)}.`
            : spec.focus === "variability" ? `The interquartile range is ${nlabel(answer)}.`
            : spec.focus === "read" ? `The total is ${nlabel(answer)}.`
              : spec.focus === "fit" ? `The line-of-fit slope is ${nlabel(answer)}.`
              : `The answer is ${nlabel(answer)}.`, guided, dataHints),
      misconception: {
        id: "data-display-misread",
        prompt: misconceptionPrompt,
        state: misconception,
        claimHolds: dataDisplayClaimHolds(misconception as never),
        feedbackYes: spec.focus === "compare" ? "The smaller value is not greater; compare the two values directly."
          : view === "picture" ? "Three icons at two objects each stand for 3 × 2 = 6 objects."
          : view === "scatter" ? "The points move together, but another factor could affect both."
            : view === "box" && spec.focus === "spread" ? "The range is the largest minus the smallest: 12 − 2 = 10, not the 7 values in the list."
            : "Add 1 + 8 + 2 + 10 + 4 = 25, then divide by 5. The mean is 5, not 2.",
        feedbackNo: spec.focus === "compare" ? "Right. The larger value is the greater one."
          : view === "picture" ? "Right. Each icon stands for 2, so 3 icons mean 6 objects."
          : view === "scatter" ? "Right. A pattern does not prove cause and effect."
            : view === "box" && spec.focus === "spread" ? "Right. The list has 7 values, but its range is 12 − 2 = 10."
            : "Right. The mean is 25 ÷ 5 = 5; 2 is only the middle entry in the unsorted list.",
        reteach: [beat("data-sort", spec.focus === "compare" ? `Compare ${nlabel(values[0] ?? 0)} and ${nlabel(values[1] ?? values[0] ?? 0)}; choose the larger value.`
          : view === "picture" ? "Count 3 icons, then multiply by 2 objects per icon: 6."
          : view === "scatter" ? "The points rise together, but we need more evidence to claim one caused the other."
            : view === "box" && spec.focus === "spread" ? "Find the endpoints: 12 − 2 = 10. The number of data values is 7."
            : "Sort 1, 2, 4, 8, 10; add to 25 and divide by 5 to get mean 5.",
        misconception, "Use the numbers in the example to check the claim.")],
        fresh: task(segmentId, spec.kind, "data-fresh", spec.focus === "compare"
          ? dataComparePrompt(fresh)
          : view === "box" && spec.focus === "spread"
          ? `What is the range of ${topicValues(freshValues)}?`
          : spec.focus === "fit" ? `What is the line-of-fit slope for the plotted pairs ${scatterPairs(freshValues)}?`
          : spec.focus === "variability" ? `What is the interquartile range of ${topicValues(freshValues)}?`
          : `What is the summary for these new values: ${topicValues(freshValues)}?`, numericDataChoices(fresh, freshAnswer), spec.focus === "compare" ? dataCompareCorrect(fresh) : 0,
        view === "box" && spec.focus === "spread"
          ? `The range is ${nlabel(Math.max(...freshValues))} − ${nlabel(Math.min(...freshValues))} = ${nlabel(freshAnswer)}.`
            : spec.focus === "compare" ? dataCompareRight(fresh)
            : spec.focus === "center" ? `The median is ${nlabel(freshAnswer)}.`
              : spec.focus === "variability" ? `The interquartile range is ${nlabel(freshAnswer)}.`
              : spec.focus === "read" ? `The total is ${nlabel(freshAnswer)}.`
                : spec.focus === "fit" ? `The line-of-fit slope is ${nlabel(freshAnswer)}.`
                : `The answer is ${nlabel(freshAnswer)}.`, fresh, dataHints),
      },
    });
  }

  if (spec.kind === "pattern") {
    if (spec.view === "compose" && spec.f && spec.g) return functionCompositionSegment(spec, segmentId);
    const core: NonNullable<Extract<TeachingSpec, { kind: "pattern" }>["core"]> = spec.core?.length ? spec.core : ["red", "blue"];
    const typedCore = core as ("red" | "blue" | "yellow" | "green" | "triangle" | "square" | "circle")[];
    const oddEven = spec.view === "odd_even";
    const patternStep = oddEven ? 1 : spec.step;
    const makeState = (start: number, step: number, rule = spec.rule, activeCore = typedCore, claim?: "first-only" | "add-for-multiply" | "looks-even") => ({
      view: spec.view, core: [...activeCore], start, step, ...(rule ? { rule } : {}),
      ...(spec.other !== undefined ? { other: spec.other } : {}), ...(claim ? { claim } : {}),
    });
    const demo = makeState(spec.start, patternStep);
    const guidedStart = oddEven ? spec.start + 1 : spec.start + 2;
    const freshStart = oddEven ? spec.start + 12 : spec.start + 4;
    const guided = makeState(guidedStart, patternStep);
    const fresh = makeState(freshStart, patternStep);
    const answer = patternAnswer(guided as never);
    const freshAnswer = patternAnswer(fresh as never);
    const terms = patternTerms(demo as never);
    const answerChoices = (value: string | number, state: ReturnType<typeof makeState>): Choice[] => typeof value === "number"
      ? [value, patternTerms(state as never)[4], patternTerms(state as never)[3]].map((term) => ({ label: nlabel(Number(term)), state }))
      : [{ label: value, state }, { label: value === "red" ? "blue" : "red", state }, { label: value === "yellow" ? "green" : "yellow", state }];
    const parityChoices = (source: ReturnType<typeof makeState>): Choice[] =>
      ["odd", "even", "neither"].map((label) => ({ label, state: source }));
    const guidedOdd = guided.start % 2 !== 0;
    const freshOdd = fresh.start % 2 !== 0;
    const misconception = spec.view === "repeat"
      ? makeState(0, 0, undefined, ["red", "blue"], "first-only")
      : spec.rule === "multiply"
        ? makeState(2, 3, "multiply", typedCore, "add-for-multiply")
        : makeState(13, 2, undefined, typedCore, "looks-even");
    const misconceptionPrompt = spec.view === "repeat"
      ? "Red, blue, red, blue: is the whole repeat unit only red?"
      : spec.rule === "multiply"
        ? "The terms are 2, 6, 18. Should we add 3 each time?"
        : "Is 13 even because it is a large number?";
    const misconceptionFeedback = spec.view === "repeat"
      ? "Red, blue is the full unit, so the sequence repeats red, blue—not just red."
      : spec.rule === "multiply"
        ? "Multiplying 2 by 3 gives 6, then 18; adding 3 would give 5, not 6."
        : "13 leaves 1 after making 6 pairs, so it is odd—not even because it looks large.";
    const misconceptionReteach = spec.view === "repeat"
      ? `The full unit is ${typedCore.slice(0, 2).join(", ")}; repeat both parts.`
      : spec.rule === "multiply"
        ? "Start at 2; multiply by 3 to get 6, then multiply by 3 again to get 18."
        : "Pair 13 objects: 6 pairs use 12, and 1 is left over, so 13 is odd.";
    const patternWhy = spec.view === "repeat"
      ? "Repeat every part of the unit in the same order."
      : oddEven
        ? "Even numbers make pairs with none left; odd numbers leave one."
        : spec.rule === "multiply"
          ? `Multiply each term by ${spec.step}; equal jumps would make a different pattern.`
          : `Add ${spec.step} each time to keep the same-size jump.`;
    const guidedPrompt = oddEven
      ? `Is ${guided.start} odd or even?`
      : spec.view === "repeat"
        ? `The pattern is ${patternTerms(guided as never, 5).join(", ")}. What comes next?`
        : `Start at ${guided.start} and ${spec.rule === "multiply" ? "multiply" : "add"} ${guided.step} each time. What comes next?`;
    const freshPrompt = oddEven
      ? `Is ${fresh.start} odd or even?`
      : spec.view === "repeat"
        ? `The new pattern is ${patternTerms(fresh as never, 5).join(", ")}. What comes next?`
        : `Start at ${fresh.start} and ${spec.rule === "multiply" ? "multiply" : "add"} ${fresh.step} each time. What comes next?`;
    const guidedRight = oddEven
      ? `${guided.start} ${guidedOdd ? "is odd" : "is even"}: ${Math.floor(guided.start / 2)} pairs ${guidedOdd ? "leave 1" : "leave none"}.`
      : `Apply the rule: the next term is ${answer}.`;
    const freshRight = oddEven
      ? `${fresh.start} ${freshOdd ? "is odd" : "is even"}: ${Math.floor(fresh.start / 2)} pairs ${freshOdd ? "leave 1" : "leave none"}.`
      : `The next term is ${freshAnswer}.`;
    return segment(segmentId, {
      kind: spec.kind,
      construct: "pattern_rule",
      beats: [
        beat("pattern-terms", oddEven ? `${spec.start} makes ${Math.floor(spec.start / 2)} pairs with ${spec.start % 2 ? "1 left over" : "none left"}.` : `The pattern begins ${terms.slice(0, 4).join(", ")}.`, demo),
        beat("pattern-rule", oddEven ? `${spec.start} is ${spec.start % 2 ? "odd" : "even"} because ${spec.start % 2 ? "one is left after pairing" : "all objects make pairs"}.`
          : `The rule changes ${terms[3]} to ${terms[4]}.`, demo, patternWhy),
        beat("pattern-next", oddEven
          ? `${spec.start + 1} is ${(spec.start + 1) % 2 ? "odd" : "even"} because it makes ${Math.floor((spec.start + 1) / 2)} pairs with ${(spec.start + 1) % 2 ? "1 left over" : "none left"}.`
          : `The next term after ${terms[4]} is ${terms[5]}.`, { ...(oddEven ? makeState(spec.start + 1, patternStep) : demo), showNext: true }),
      ],
      guided: task(segmentId, spec.kind, "pattern-guided", guidedPrompt, oddEven ? parityChoices(guided) : answerChoices(answer, guided),
        oddEven ? (guidedOdd ? 0 : 1) : 0, guidedRight, guided),
      misconception: {
        id: "pattern-wrong-rule",
        prompt: misconceptionPrompt,
        state: misconception,
        claimHolds: patternClaimHolds(misconception as never),
        feedbackYes: misconceptionFeedback,
        feedbackNo: spec.view === "repeat" ? "Right. Repeat the full red, blue unit."
          : spec.rule === "multiply" ? "Right. Multiply by the same factor each time."
            : "Right. Pair 13 objects; one is left over, so 13 is odd.",
        reteach: [beat("pattern-repeat", misconceptionReteach, misconception, patternWhy)],
        fresh: task(segmentId, spec.kind, "pattern-fresh", freshPrompt, oddEven ? parityChoices(fresh) : answerChoices(freshAnswer, fresh),
          oddEven ? (freshOdd ? 0 : 1) : 0, freshRight, fresh),
      },
    });
  }

  return generateRemainingTopicScene(spec as unknown as TopicSpec, segmentId);
}

function generateRemainingTopicScene(spec: TopicSpec, segmentId: string): TeachingSegment | null {
  if (spec.kind === "open_line") {
    const ray = spec.direction && spec.closed !== undefined ? { direction: spec.direction, closed: spec.closed } : undefined;
    const jumps = spec.focus === "subtract" ? spec.jumps.map((jump) => -Math.abs(jump)) : spec.jumps;
    const state = (start: number, jumps = spec.jumps, showLanding = false, claim?: "midpoint-down" | "negative-order" | "open-includes" | "absolute-negative", irrational = spec.irrational) => ({
      focus: spec.focus, min: spec.min, max: spec.max, step: spec.step, start, jumps: [...jumps], showLanding,
      ...(spec.focus === "compare" ? { comparisonDirection: spec.comparisonDirection ?? "greater" } : {}),
      ...(spec.roundTo ? { roundTo: spec.roundTo } : {}),
      ...(ray ? { ray } : {}),
      ...(spec.other !== undefined ? { other: spec.other } : {}),
      ...(irrational ? {
        irrational,
        ...(irrational.startsWith("sqrt") ? { radicand: Number(irrational.match(/\d+/)?.[0] ?? 2) } : {}),
        ...(irrational.endsWith("_plus") ? { offset: 1 } : { offset: 0 }),
      } : {}),
      ...(claim ? { claim } : {}),
    });
    const net = jumps.reduce((sum, jump) => sum + jump, 0);
    const startFor = (offset: number) => clamp(spec.start + offset, Math.max(spec.min, spec.min - net), Math.min(spec.max, spec.max - net));
    const demo = state(spec.start, jumps, true);
    const guided = state(startFor(spec.step), jumps);
    const freshIrrational = spec.irrational === "sqrt2" ? "sqrt2_plus" : "sqrt2";
    const fresh = state(startFor(spec.step * 2), jumps, false, undefined, freshIrrational);
    const answer = openLineAnswer(guided);
    const freshAnswer = openLineAnswer(fresh);
    const choicesFor = (value: number, source: ReturnType<typeof state>) => {
      if (spec.focus === "round" && spec.roundTo) {
        const answer = openLineRound(source.start, spec.roundTo);
        return [answer, answer - spec.roundTo, answer + spec.roundTo]
          .filter((candidate, index, all) => Number.isFinite(candidate) && all.indexOf(candidate) === index)
          .map((candidate) => ({ label: nlabel(candidate), state: source }));
      }
      if (spec.focus === "absolute") {
        return [Math.abs(source.start), -Math.abs(source.start), Math.abs(source.start) + 1]
          .map((candidate) => ({ label: nlabel(candidate), state: source }));
      }
      if (spec.focus === "inequality") {
        const boundary = source.start;
        const direction = source.ray?.direction ?? "greater";
        const closed = source.ray?.closed ?? false;
        const correct = `x ${direction === "greater" ? (closed ? "≥" : ">") : (closed ? "≤" : "<")} ${nlabel(boundary)}`;
        const wrong = direction === "greater"
          ? [`x ${closed ? ">" : "≥"} ${nlabel(boundary)}`, `x < ${nlabel(boundary)}`]
          : [`x ${closed ? "<" : "≤"} ${nlabel(boundary)}`, `x > ${nlabel(boundary)}`];
        return [correct, ...wrong]
          .map((label) => ({ label, state: source }));
      }
      if (spec.focus === "compare") {
        const first = source.start;
        const second = Number(source.other ?? 0);
        return (first === second
          ? [`First number (${nlabel(first)})`, `Second number (${nlabel(second)})`, "They are equal"]
          : [nlabel(first), nlabel(second), "They are equal"])
          .map((label) => ({ label, state: source }));
      }
      if (spec.focus === "signed") {
        const first = source.start;
        const second = Number(source.other ?? 0);
        return [Math.max(first, second), Math.min(first, second), Math.max(first, second) + 1]
          .filter((candidate, index, all) => all.indexOf(candidate) === index)
          .map((candidate) => ({ label: nlabel(candidate), state: source }));
      }
      return numberChoices(value, source);
    };
    const comparisonCorrect = (source: ReturnType<typeof state>) => {
      if (source.start === source.other) return 2;
      const greater = source.comparisonDirection !== "less";
      return (greater ? source.start > (source.other ?? source.start) : source.start < (source.other ?? source.start)) ? 0 : 1;
    };
    let claimState: ReturnType<typeof state>;
    if (spec.focus === "round") claimState = { ...state(65, [], false, "midpoint-down"), min: 60, max: 70, roundTo: 10 };
    else if (spec.focus === "inequality") claimState = { ...state(4, [], false, "open-includes"), ray: { direction: "greater", closed: false } };
    else if (spec.focus === "signed" || spec.focus === "signed_add" || spec.focus === "compare") claimState = { ...state(-5, [], false, "negative-order"), min: -10, max: 10, other: -2 };
    else claimState = { ...state(-5, [], false, "absolute-negative"), min: -8, max: 8 };
    const claimPrompt = claimState.claim === "midpoint-down"
      ? "At an exact midpoint, should we always round down?"
      : claimState.claim === "open-includes"
        ? "Does an open circle include its endpoint?"
        : claimState.claim === "negative-order"
          ? "Is −5 greater than −2?"
          : "Is the absolute value of −5 still negative?";
    const irrationalName = (value: string | undefined) => value === "sqrt2_plus" ? "√2 + 1"
      : value?.startsWith("sqrt") ? `√${value.slice(4)}` : "the irrational number";
    const landingPrompt = (source: ReturnType<typeof state>) => {
      const path = source.jumps.map((jump) => nlabel(jump)).join(" and ");
      return `Start at ${nlabel(source.start)}. Move ${path || "0"}. Where do you land?`;
    };
    const inequalityPrompt = (source: ReturnType<typeof state>) =>
      `Which inequality shows values ${source.ray?.direction ?? "greater"} than ${nlabel(source.start)}${source.ray?.closed ? ", including the endpoint" : ", but not the endpoint"}?`;
    const lineHints: [string, string] = spec.focus === "absolute"
      ? ["Count the spaces from zero.", "Distance from zero is never negative."]
      : spec.focus === "round"
        ? ["Find the two nearest multiples.", "Compare the distance to each multiple."]
        : spec.focus === "inequality"
          ? ["Check whether the endpoint is open or closed.", "Shade in the direction the sign shows."]
          : spec.focus === "signed" || spec.focus === "signed_add" || spec.focus === "signed_multiply"
            ? ["Numbers farther right are greater.", "A negative number closer to zero is greater."]
            : HINTS.open_line;
    const lineStartWhy = spec.focus === "absolute"
      ? "Absolute value counts distance from zero, not direction."
      : spec.focus === "compare" || spec.focus === "signed"
        ? "The greater value is farther to the right."
      : spec.focus === "round"
        ? `The nearest multiples are ${nlabel(Math.floor(spec.start / (spec.roundTo ?? 1)) * (spec.roundTo ?? 1))} and ${nlabel(Math.floor(spec.start / (spec.roundTo ?? 1)) * (spec.roundTo ?? 1) + (spec.roundTo ?? 1))}.`
        : "A jump changes the value by its signed amount.";
    return segment(segmentId, {
      kind: spec.kind,
      construct: "open_number_line",
      beats: [
        beat("line-range", `The line runs from ${spec.min} to ${spec.max}.`, demo),
        beat("line-jumps", spec.focus === "absolute"
          ? `Start at ${nlabel(spec.start)} and count ${Math.abs(spec.start)} units to zero.`
          : spec.focus === "compare" || spec.focus === "signed"
            ? `Compare ${nlabel(demo.start)} and ${nlabel(demo.other ?? 0)}; ${nlabel(Math.max(demo.start, demo.other ?? demo.start))} is farther right.`
            : spec.focus === "inequality"
              ? `Mark ${nlabel(demo.start)} ${demo.ray?.closed ? "with a filled circle" : "with an open circle"} and shade ${demo.ray?.direction === "less" ? "left" : "right"}.`
              : spec.focus === "irrational"
                ? `${irrationalName(spec.irrational)} is about ${openLineAnswer(demo)}.`
            : jumps.length
            ? `Start at ${nlabel(spec.start)}. Follow the jumps ${jumps.map(nlabel).join(", ")}.`
            : `Start at ${nlabel(spec.start)}.`, state(spec.start, jumps), lineStartWhy),
        beat("line-landing", spec.focus === "absolute"
          ? `The distance from ${nlabel(spec.start)} to zero is ${Math.abs(spec.start)}.`
          : spec.focus === "round" ? `${spec.start} rounds to ${openLineAnswer(demo)} to the nearest ${spec.roundTo}.`
            : spec.focus === "compare" || spec.focus === "signed" ? `${nlabel(demo.start)} and ${nlabel(demo.other ?? 0)}: ${openLineAnswer(demo)} is greater.`
              : spec.focus === "irrational" ? `${irrationalName(spec.irrational)} is about ${openLineAnswer(demo)} to the nearest tenth.`
                : spec.focus === "inequality" ? `The ray starts ${demo.ray?.closed ? "at" : "after"} ${demo.start} and points ${demo.ray?.direction === "less" ? "left" : "right"}.`
                  : `The landing is ${openLineAnswer(demo)}.`, demo,
        spec.focus === "absolute" ? "Absolute value is distance from zero."
          : spec.focus === "compare" || spec.focus === "signed" ? "The number farther right on the line is greater."
            : spec.focus === "inequality" ? "An open circle leaves out its endpoint; a closed circle includes it."
              : spec.focus === "round" ? "Compare the distance to the two nearest multiples."
                : spec.focus === "irrational" ? "Use the known decimal approximation, then round to the requested place."
                  : "Add signed jumps to find the landing."),
      ],
      guided: task(segmentId, spec.kind, "open-line-guided", spec.focus === "round"
        ? `Round ${guided.start} to the nearest ${spec.roundTo}.`
        : spec.focus === "absolute" ? `What is |${nlabel(guided.start)}|?`
          : spec.focus === "compare" ? `Which is ${guided.comparisonDirection ?? "greater"}, ${nlabel(guided.start)} or ${nlabel(guided.other ?? guided.start)}?`
            : spec.focus === "signed" ? `Which is greater, ${nlabel(guided.start)} or ${nlabel(guided.other ?? guided.start)}?`
              : spec.focus === "inequality" ? inequalityPrompt(guided)
                : spec.focus === "irrational" ? `What is ${irrationalName(guided.irrational)} to the nearest tenth?`
                  : landingPrompt(guided),
      choicesFor(answer, guided), spec.focus === "compare" ? comparisonCorrect(guided) : 0, spec.focus === "absolute" ? `|${nlabel(guided.start)}| = ${Math.abs(guided.start)} because it is ${Math.abs(guided.start)} units from zero.`
        : spec.focus === "inequality" ? `${inequalityPrompt(guided)} The endpoint is ${guided.ray?.closed ? "included" : "not included"}.`
          : spec.focus === "compare" ? guided.start === guided.other ? "They are equal." : `${guided.comparisonDirection === "less" ? Math.min(guided.start, guided.other ?? guided.start) : Math.max(guided.start, guided.other ?? guided.start)} is ${guided.comparisonDirection ?? "greater"} than ${guided.comparisonDirection === "less" ? Math.max(guided.start, guided.other ?? guided.start) : Math.min(guided.start, guided.other ?? guided.start)}.`
            : spec.focus === "signed" ? `${answer} is farther right, so it is greater.`
            : spec.focus === "irrational" ? `${irrationalName(guided.irrational)} is about ${answer} to the nearest tenth.`
          : `The answer is ${answer}.`, guided, lineHints),
      misconception: {
        id: "open-line-misread",
        prompt: claimState.claim === "absolute-negative" ? "Is |−5| equal to −5?"
          : claimState.claim === "midpoint-down" ? "Round 65 to the nearest ten. Is 65 closer to 60?"
            : claimState.claim === "open-includes" ? "Does an open circle at 4 include 4?"
              : "Which is greater, −5 or −2?",
        state: claimState,
        claimHolds: openLineClaimHolds(claimState as never),
        feedbackYes: claimState.claim === "absolute-negative" ? "Distance from zero is 5 units, not −5."
          : claimState.claim === "midpoint-down" ? "65 is halfway between 60 and 70; this rule rounds it up to 70."
            : claimState.claim === "open-includes" ? "An open circle leaves out 4, so the ray starts after 4."
              : "−2 is closer to zero, so −2 is greater than −5.",
        feedbackNo: claimState.claim === "absolute-negative" ? "Right. |−5| is the five-unit distance from zero."
          : claimState.claim === "midpoint-down" ? "Right. At this midpoint, 65 rounds up to 70."
            : claimState.claim === "open-includes" ? "Right. x > 4 begins just past 4."
              : "Right. −2 lies to the right of −5 on the number line.",
        reteach: [beat("line-check", claimState.claim === "absolute-negative"
          ? "From −5 to 0 is 5 units, so |−5| = 5."
          : claimState.claim === "midpoint-down" ? "65 is halfway; move to 70 when rounding to the nearest ten."
            : claimState.claim === "open-includes" ? "Leave 4 open, then shade numbers greater than 4."
              : "Compare positions: −5, −2, 0. The number closer to zero is greater.", claimState as never, "Use this example's values and the line marks.")],
        fresh: task(segmentId, spec.kind, "open-line-fresh", spec.focus === "round"
          ? `Round ${fresh.start} to the nearest ${spec.roundTo}.`
          : spec.focus === "absolute" ? `What is |${nlabel(fresh.start)}|?`
          : spec.focus === "compare" ? `Which is ${fresh.comparisonDirection ?? "greater"}, ${nlabel(fresh.start)} or ${nlabel(fresh.other ?? fresh.start)}?`
            : spec.focus === "signed" ? `Which is greater, ${nlabel(fresh.start)} or ${nlabel(fresh.other ?? fresh.start)}?`
              : spec.focus === "inequality" ? inequalityPrompt(fresh)
                : spec.focus === "irrational" ? `What is ${irrationalName(fresh.irrational)} to the nearest tenth?`
                  : landingPrompt(fresh),
        choicesFor(freshAnswer, fresh), spec.focus === "compare" ? comparisonCorrect(fresh) : 0, spec.focus === "absolute" ? `The distance from ${nlabel(fresh.start)} to zero is ${Math.abs(fresh.start)}.`
          : spec.focus === "compare" ? fresh.start === fresh.other ? "They are equal." : `${fresh.comparisonDirection === "less" ? Math.min(fresh.start, fresh.other ?? fresh.start) : Math.max(fresh.start, fresh.other ?? fresh.start)} is ${fresh.comparisonDirection ?? "greater"} than ${fresh.comparisonDirection === "less" ? Math.max(fresh.start, fresh.other ?? fresh.start) : Math.min(fresh.start, fresh.other ?? fresh.start)}.`
            : spec.focus === "signed" ? `${freshAnswer} is farther right, so it is greater.`
            : spec.focus === "irrational" ? `${irrationalName(fresh.irrational)} is about ${freshAnswer} to the nearest tenth.`
              : spec.focus === "inequality" ? `The ray ${fresh.ray?.closed ? "includes" : "leaves out"} ${nlabel(fresh.start)} and points ${fresh.ray?.direction === "less" ? "left" : "right"}.`
              : `The answer is ${freshAnswer}.`, fresh, lineHints),
      },
    });
  }

  if (spec.kind === "place_value") {
    const state = (
      value: number,
      other?: number,
      regroup = false,
      claim?: "decimal-place" | "subtract-digits" | "add-digits" | "sci-notation" | "repeating-decimal" | "operation-answer",
      showNumeral = false,
      claimAnswer?: string,
    ) => ({
      focus: spec.focus,
      value,
      ...(other !== undefined ? { otherValue: other, otherPlaces: placeList(other) } : ["ten_more", "ten_times"].includes(spec.focus) ? { otherValue: 10, otherPlaces: placeList(10) } : {}),
      places: placeList(value),
      showNumeral,
      ...(regroup ? { regroup } : {}),
      ...(claim ? { claim } : {}),
      ...(claimAnswer ? { claimAnswer } : {}),
    });
    const demoValue = spec.value;
    const demoOther = spec.focus === "ten_times" ? undefined : spec.other;
    if (spec.focus === "repeating_decimal" && (!demoOther || demoOther <= 0)) return null;
    const repeatingPairs: [number, number][] = [[1, 6], [2, 7], [1, 7], [3, 8], [2, 9]];
    const pairKey = (pair: [number, number]) => `${pair[0]}/${pair[1]}`;
    const demoPair = [demoValue, demoOther ?? 1] as [number, number];
    const guidedRepeating = repeatingPairs.find((pair) => pairKey(pair) !== pairKey(demoPair)) ?? [1, 6];
    const freshRepeating = repeatingPairs.find((pair) =>
      pairKey(pair) !== pairKey(demoPair) && pairKey(pair) !== pairKey(guidedRepeating),
    ) ?? [2, 7];
    const scientificStep = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(demoValue))) - 1);
    const guidedValue = spec.focus === "repeating_decimal" ? guidedRepeating[0]
      : spec.focus === "sci_notation" ? demoValue + scientificStep
        : spec.focus === "multiply_tens" ? demoValue + 1
      : spec.focus === "ten_times" ? demoValue + 10
        : spec.focus === "power_shift" ? Number((demoValue + 0.1).toFixed(3))
          : Number((demoValue + (demoValue >= 1 ? 10 : 0.01)).toFixed(3));
    const freshValue = spec.focus === "repeating_decimal" ? freshRepeating[0]
      : spec.focus === "sci_notation" ? demoValue + scientificStep * 2
        : spec.focus === "multiply_tens" ? demoValue + 2
      : spec.focus === "ten_times" ? demoValue + 20
        : spec.focus === "power_shift" ? Number((demoValue + 0.2).toFixed(3))
          : Number((demoValue + (demoValue >= 1 ? 20 : 0.02)).toFixed(3));
    const guidedOther = spec.focus === "repeating_decimal" ? guidedRepeating[1]
      : spec.focus === "sci_notation" ? demoOther
        : spec.focus === "multiply_tens" && demoOther !== undefined ? demoOther + 10
      : spec.focus === "power_shift" ? demoOther
        : demoOther === undefined ? undefined : Number((demoOther + (demoOther >= 1 ? 1 : 0.01)).toFixed(3));
    const freshOther = spec.focus === "repeating_decimal" ? freshRepeating[1]
      : spec.focus === "sci_notation" ? demoOther
        : spec.focus === "multiply_tens" && demoOther !== undefined ? demoOther + 20
      : spec.focus === "power_shift" ? demoOther
        : demoOther === undefined ? undefined : Number((demoOther + (demoOther >= 1 ? 2 : 0.02)).toFixed(3));
    const decimalPlaces = Math.max(
      2,
      String(demoValue).split(".")[1]?.length ?? 0,
      String(demoOther ?? 0).split(".")[1]?.length ?? 0,
    );
    const placeLabel = (value: number) => spec.focus === "decimal_compare" ? value.toFixed(decimalPlaces) : nlabel(value);
    const guided = state(guidedValue, guidedOther, spec.focus.includes("regroup"));
    const fresh = state(freshValue, freshOther, spec.focus.includes("regroup"));
    const modelAnswer = (source: ReturnType<typeof state>, value: number, other?: number): string | number =>
      spec.focus === "sci_notation" ? placeValueScientificNotation(source)
        : spec.focus === "repeating_decimal" ? placeValueRepeatingDecimal(source)
          : placeAnswer(spec.focus, value, other);
    const answer = modelAnswer(guided, guidedValue, guidedOther);
    const freshAnswer = modelAnswer(fresh, freshValue, freshOther);
    const guidedAnswer = spec.focus === "decimal_compare" || spec.focus === "compare" ? Math.max(guidedValue, guidedOther ?? 0) : answer;
    const freshAnswerValue = spec.focus === "decimal_compare" || spec.focus === "compare" ? Math.max(freshValue, freshOther ?? 0) : freshAnswer;
    const placeChoices = (value: number, other: number | undefined, source: ReturnType<typeof state>, correctAnswer: number) => {
      const increment = Math.abs(value) < 1 ? 0.01 : 1;
      if (spec.focus === "subtract_regroup") {
        const otherValue = other ?? 0;
        const digits = (number: number) => String(Math.abs(Math.trunc(number))).split("").reverse().map(Number);
        const leftDigits = digits(value);
        const rightDigits = digits(otherValue);
        const wrongByColumn = Array.from({ length: Math.max(leftDigits.length, rightDigits.length) }, (_, index) =>
          Math.abs((leftDigits[index] ?? 0) - (rightDigits[index] ?? 0)) * 10 ** index)
          .reduce((sum, digitDifference) => sum + digitDifference, 0);
        const candidates = [correctAnswer, wrongByColumn, correctAnswer + increment]
          .filter((candidate, index, all) => all.indexOf(candidate) === index);
        for (let offset = 2; candidates.length < 3; offset++) {
          const candidate = correctAnswer + increment * offset;
          if (!candidates.includes(candidate)) candidates.push(candidate);
        }
        return candidates.slice(0, 3).map((candidate) => ({ label: nlabel(candidate), state: source }));
      }
      if (spec.focus === "multiply_tens" && other !== undefined) {
        const candidates = [correctAnswer, value * (other / 10), value + other];
        for (let offset = 1; candidates.length < 3; offset += 1) candidates.push(correctAnswer + offset * value);
        return candidates.filter((candidate, index, all) => all.indexOf(candidate) === index).slice(0, 3)
          .map((candidate) => ({ label: nlabel(candidate), state: source }));
      }
      if (spec.focus === "power_shift" && other !== undefined) {
        return [correctAnswer, value * (other / 10), correctAnswer * 10]
          .filter((candidate, index, all) => all.indexOf(candidate) === index)
          .map((candidate) => ({ label: nlabel(candidate), state: source }));
      }
      const candidates = [correctAnswer, value, other, value + increment].filter((candidate, index, all) =>
        candidate !== undefined && all.indexOf(candidate) === index);
      for (let offset = 1; candidates.length < 3; offset++) {
        const candidate = correctAnswer - increment * offset;
        if (!candidates.includes(candidate)) candidates.push(candidate);
      }
      return candidates.slice(0, 3).map((candidate) => ({ label: nlabel(candidate!), state: source }));
    };
    const placeChoicesFor = (value: number, other: number | undefined, source: ReturnType<typeof state>, correctAnswer: string | number) => {
      if (spec.focus === "compare" || spec.focus === "decimal_compare") {
        const first = placeLabel(value);
        const second = placeLabel(other ?? 0);
        return (value === other
          ? [`First number (${first})`, `Second number (${second})`, "They are equal"]
          : [first, second, "They are equal"])
          .map((label) => ({ label, state: source }));
      }
      if (spec.focus === "sci_notation") {
        const alternatives = [source, state(value / 10, other), state(value / 100, other)];
        return alternatives.map((candidate) => ({ label: placeValueScientificNotation(candidate), state: candidate }));
      }
      if (spec.focus === "repeating_decimal") {
        const alternatives = [source, state(value + 1, other), state(value, (other ?? 1) + 1)];
        return alternatives.map((candidate) => ({ label: placeValueRepeatingDecimal(candidate), state: candidate }));
      }
      return placeChoices(value, other, source, Number(correctAnswer));
    };
    const promptFor = (value: number, other: number | undefined) => {
      if (spec.focus === "teen") return `What number has ${Math.floor(value / 10)} tens and ${value % 10} ones?`;
      if (spec.focus === "decimal_compare" || spec.focus === "compare") return `Which is greater, ${placeLabel(value)} or ${placeLabel(other ?? 0)}?`;
      if (spec.focus === "ten_more") return `What is ${nlabel(value)} + 10?`;
      if (spec.focus === "subtract_regroup") return `What is ${nlabel(value)} − ${nlabel(other ?? 0)}?`;
      if (spec.focus === "add_regroup" || spec.focus === "decimal_add") return `What is ${nlabel(value)} + ${nlabel(other ?? 0)}?`;
      if (spec.focus === "multiply_tens") return `What is ${nlabel(value)} × ${nlabel(other ?? 10)}?`;
      if (spec.focus === "ten_times") return `What is ${nlabel(value)} × 10?`;
      if (spec.focus === "power_shift") return `What is ${nlabel(value)} × ${nlabel(other ?? 10)}?`;
      if (spec.focus === "sci_notation") return `Write ${nlabel(value)} in scientific notation.`;
      if (spec.focus === "repeating_decimal") return `What decimal repeats when you divide ${nlabel(value)} by ${nlabel(other ?? 1)}?`;
      return `What is the value of ${nlabel(value)}?`;
    };
    const rightFor = (value: number, other: number | undefined, answer: string | number) => {
      if (spec.focus === "sci_notation") return `${nlabel(value)} = ${answer}.`;
      if (spec.focus === "repeating_decimal") return `${nlabel(value)} ÷ ${nlabel(other ?? 1)} = ${answer}.`;
      if (spec.focus === "decimal_compare" || spec.focus === "compare") return value === other
        ? "They are equal."
        : `${placeLabel(Math.max(value, other ?? 0))} is greater than ${placeLabel(Math.min(value, other ?? 0))}.`;
      if (spec.focus === "ten_more") return `${nlabel(value)} + 10 = ${nlabel(Number(answer))}.`;
      if (spec.focus === "subtract_regroup") return `${nlabel(value)} − ${nlabel(other ?? 0)} = ${nlabel(Number(answer))}.`;
      if (spec.focus === "add_regroup" || spec.focus === "decimal_add") return `${nlabel(value)} + ${nlabel(other ?? 0)} = ${nlabel(Number(answer))}.`;
      if (spec.focus === "multiply_tens") return `${nlabel(value)} × ${nlabel(other ?? 10)} = ${nlabel(Number(answer))}.`;
      if (spec.focus === "ten_times") return `${nlabel(value)} × 10 = ${nlabel(Number(answer))}.`;
      if (spec.focus === "power_shift") return `${nlabel(value)} × ${nlabel(other ?? 10)} = ${nlabel(Number(answer))}.`;
      return `${nlabel(Number(answer))} is the value.`;
    };
    const resultForFocus = (value: number, other: number | undefined) =>
      spec.focus === "compare" || spec.focus === "decimal_compare"
        ? Math.max(value, other ?? 0)
        : placeAnswer(spec.focus, value, other);
    const wrongResultForFocus = (value: number, other: number | undefined) => {
      const otherValue = other ?? 0;
      if (spec.focus === "compare") return Math.min(value, otherValue);
      if (spec.focus === "ten_more" || spec.focus === "ten_times" || spec.focus === "power_shift") return value;
      if (spec.focus === "add_regroup") return resultForFocus(value, other) - 10;
      if (spec.focus === "decimal_add") return Number((resultForFocus(value, other) - 0.1).toFixed(3));
      if (spec.focus === "multiply_tens") return value * otherValue / 10;
      return value;
    };
    const operationClaim = ["compare", "ten_more", "add_regroup", "decimal_add", "multiply_tens", "ten_times", "power_shift"].includes(spec.focus);
    const operationCorrect = resultForFocus(demoValue, demoOther);
    const operationWrongFeedback = spec.focus === "compare"
      ? `Compare the largest place first: ${nlabel(Math.max(demoValue, demoOther ?? 0))} is greater.`
      : spec.focus === "ten_more"
        ? `${nlabel(demoValue)} + 10 = ${nlabel(operationCorrect)}; adding ten changes the tens place.`
        : spec.focus === "add_regroup"
          ? `${nlabel(demoValue)} + ${nlabel(demoOther ?? 0)} = ${nlabel(operationCorrect)}; regroup the extra ten from the ones.`
          : spec.focus === "decimal_add"
            ? `${nlabel(demoValue)} + ${nlabel(demoOther ?? 0)} = ${nlabel(operationCorrect)}; line up the decimal points before adding.`
            : spec.focus === "multiply_tens"
              ? `${nlabel(demoValue)} × ${nlabel(demoOther ?? 10)} = ${nlabel(operationCorrect)}; ${nlabel(demoOther ?? 10)} is ${nlabel((demoOther ?? 10) / 10)} tens.`
              : spec.focus === "ten_times"
                ? `${nlabel(demoValue)} × 10 = ${nlabel(operationCorrect)}; each digit moves one place left.`
                : `${nlabel(demoValue)} × ${nlabel(demoOther ?? 10)} = ${nlabel(operationCorrect)}; multiplying by a power of ten shifts place values.`;
    const digitString = String(Math.floor(Math.abs(demoValue))).split("").join(" + ");
    const digitSum = String(Math.floor(Math.abs(demoValue))).split("").reduce((sum, digit) => sum + Number(digit), 0);
    const expandedForm = (value: number) => placeList(value)
      .map(({ count, power }) => nlabel(count * 10 ** power))
      .join(" + ");
    const placeNames: Record<number, string> = { [-1]: "tenth", [-2]: "hundredth", [-3]: "thousandth" };
    const placeDescription = (value: number) => {
      const parts = placeList(value).map(({ count, power }) => power >= 1
        ? `${count} groups of ${nlabel(10 ** power)}`
        : power === 0 ? `${count} ${count === 1 ? "one" : "ones"}`
          : `${count} ${count === 1 ? placeNames[power] : `${placeNames[power]}s`}`);
      return parts.length < 2 ? parts[0] ?? nlabel(value) : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
    };
    let claimState: ReturnType<typeof state>;
    if (spec.focus === "decimal_compare") claimState = state(0.38, 0.4, false, "decimal-place");
    else if (spec.focus === "subtract_regroup") claimState = state(63, 27, true, "subtract-digits");
    else if (spec.focus === "sci_notation") {
      const exponent = Math.floor(Math.log10(Math.abs(demoValue)));
      const coefficient = Number((demoValue / 10 ** exponent).toPrecision(3));
      claimState = state(demoValue, demoOther, false, "sci-notation", false, `${coefficient} × 10^${exponent - 1}`);
    } else if (spec.focus === "repeating_decimal") {
      claimState = state(demoValue, demoOther, false, "repeating-decimal", false, `0.${demoValue}${demoOther}`);
    } else if (operationClaim) {
      claimState = state(demoValue, demoOther, false, "operation-answer", false, nlabel(wrongResultForFocus(demoValue, demoOther)));
    } else claimState = state(demoValue, undefined, false, "add-digits");
    const prompt = claimState.claim === "decimal-place"
      ? "Is 0.38 greater than 0.4 because 38 is greater than 4?"
      : claimState.claim === "subtract-digits"
        ? "Could 63 − 27 equal 44 if we subtract the smaller digit from the larger in each column?"
        : claimState.claim === "sci-notation"
          ? `Does ${nlabel(demoValue)} equal ${claimState.claimAnswer}?`
          : claimState.claim === "repeating-decimal"
            ? `Could ${nlabel(demoValue)}/${nlabel(demoOther ?? 1)} be ${claimState.claimAnswer} because the digits are ${nlabel(demoValue)} and ${nlabel(demoOther ?? 1)}?`
            : claimState.claim === "operation-answer" && spec.focus === "compare"
              ? `Is ${nlabel(Math.min(demoValue, demoOther ?? 0))} greater than ${nlabel(Math.max(demoValue, demoOther ?? 0))}?`
              : claimState.claim === "operation-answer" && spec.focus === "ten_more"
                ? `Does ${nlabel(demoValue)} + 10 still equal ${nlabel(demoValue)}?`
                : claimState.claim === "operation-answer" && spec.focus === "multiply_tens"
                  ? `Does ${nlabel(demoValue)} × ${nlabel(demoOther ?? 10)} equal ${claimState.claimAnswer}?`
                  : claimState.claim === "operation-answer" && spec.focus === "ten_times"
                    ? `Does ${nlabel(demoValue)} × 10 equal ${claimState.claimAnswer}?`
                    : claimState.claim === "operation-answer" && spec.focus === "power_shift"
      ? `Does ${nlabel(demoValue)} × ${nlabel(demoOther ?? 10)} equal ${claimState.claimAnswer}?`
                    : claimState.claim === "operation-answer"
                        ? `Does ${nlabel(demoValue)} + ${nlabel(demoOther ?? 0)} equal ${claimState.claimAnswer}?`
              : claimState.claim === "add-digits"
                ? `Does ${nlabel(demoValue)} equal ${digitString} = ${digitSum}?`
                : `Could 63 − 27 equal 44 by subtracting the smaller digit in each column?`;
    const demoState = state(demoValue, demoOther, false, undefined, true);
    const placeBuildCaption = spec.focus === "sci_notation"
      ? `${nlabel(demoValue)} = ${placeValueScientificNotation(demoState)}.`
      : spec.focus === "repeating_decimal"
        ? `${nlabel(demoValue)} ÷ ${nlabel(demoOther ?? 1)} = ${placeValueRepeatingDecimal(demoState)}.`
        : spec.focus === "decimal_compare"
          ? `Compare ${placeLabel(demoValue)} and ${placeLabel(demoOther ?? 0)}. Line up the decimal points.`
          : spec.focus === "compare"
            ? `Compare ${nlabel(demoValue)} and ${nlabel(demoOther ?? 0)} by place.`
            : `${nlabel(placeValueNumber(placeList(demoValue)))} is ${placeDescription(demoValue)}.`;
    const placeTradeCaption = spec.focus === "sci_notation"
      ? `Move the decimal point ${Math.floor(Math.log10(Math.abs(demoValue)))} places left to make ${placeValueScientificNotation(demoState)}.`
      : spec.focus === "repeating_decimal"
        ? `The remainder repeats in ${nlabel(demoValue)} ÷ ${nlabel(demoOther ?? 1)}, so the digits repeat.`
        : spec.focus === "decimal_compare"
          ? `${placeLabel(Math.max(demoValue, demoOther ?? 0))} is greater than ${placeLabel(Math.min(demoValue, demoOther ?? 0))}.`
          : spec.focus === "compare"
            ? `Start with the largest place when comparing ${nlabel(demoValue)} and ${nlabel(demoOther ?? 0)}.`
              : spec.focus === "ten_more"
                ? `${nlabel(demoValue)} + 10 = ${nlabel(demoValue + 10)}; one ten is added.`
                : spec.focus === "ten_times"
                  ? `${nlabel(demoValue)} × 10 = ${nlabel(demoValue * 10)}; each digit moves one place left.`
                  : spec.focus === "multiply_tens" || spec.focus === "power_shift"
                    ? `${nlabel(demoValue)} × ${nlabel(demoOther ?? 10)} = ${nlabel(demoValue * (demoOther ?? 10))}.`
                : spec.focus === "add_regroup" || spec.focus === "decimal_add"
                ? `${nlabel(demoValue)} + ${nlabel(demoOther ?? 0)} = ${nlabel(demoValue + (demoOther ?? 0))}.`
                : spec.focus === "subtract_regroup"
                  ? `${nlabel(demoValue)} − ${nlabel(demoOther ?? 0)} = ${nlabel(demoValue - (demoOther ?? 0))}; regroup a ten when needed.`
                  : spec.focus === "tens_only" || spec.focus === "hundreds_only"
                    ? `${placeDescription(demoValue)} make ${nlabel(demoValue)}.`
                    : `Add ${placeDescription(demoValue)}: ${expandedForm(demoValue)} = ${nlabel(demoValue)}.`;
    const placeTradeWhy = spec.focus === "sci_notation"
      ? "The exponent counts how many places the decimal point moves."
      : spec.focus === "repeating_decimal"
        ? "When a remainder repeats, the decimal digits repeat."
      : spec.focus === "decimal_compare"
        ? "Line up decimal points so each digit names the same place."
      : spec.focus === "ten_times"
          ? "Multiplying by ten shifts each digit one place to the left."
          : spec.focus === "multiply_tens"
            ? "Multiply the number of tens by the amount in each group."
          : spec.focus === "power_shift"
              ? "Multiplying by a power of ten shifts digits to larger places."
              : spec.focus === "compare"
                ? "Compare the largest place first."
                : spec.focus === "ten_more"
                  ? "Adding ten increases the tens place by one."
                      : spec.focus === "add_regroup"
                    ? "Regroup ten ones as one ten when needed."
                    : spec.focus === "decimal_add"
                      ? "Line up decimal points, then regroup when needed."
                      : spec.focus === "subtract_regroup"
                        ? "Regroup one ten before subtracting when the ones digit is too small."
                      : "Add the values of the places, not just the digits.";
    const placeNumeralCaption = spec.focus === "sci_notation"
      ? `${placeValueScientificNotation(demoState)} names ${nlabel(demoValue)}.`
      : spec.focus === "repeating_decimal"
        ? `${nlabel(demoValue)} ÷ ${nlabel(demoOther ?? 1)} = ${placeValueRepeatingDecimal(demoState)}.`
        : spec.focus === "decimal_compare" || spec.focus === "compare"
          ? `${placeLabel(Math.max(demoValue, demoOther ?? 0))} is greater than ${placeLabel(Math.min(demoValue, demoOther ?? 0))}.`
          : `The numeral is ${nlabel(placeValueNumber(placeList(demoValue)))}.`;
    const placeHints: [string, string] = spec.focus === "sci_notation"
      ? ["Keep one nonzero digit before the decimal point.", "The exponent tells how many places it moved."]
      : spec.focus === "repeating_decimal"
        ? ["Divide the numerator by the denominator.", "A repeating remainder makes repeating digits."]
        : spec.focus === "decimal_compare"
          ? ["Line up the decimal points.", "Compare digits from left to right."]
          : HINTS.place_value;
    const placeChoiceIndex = (value: number, other: number | undefined) =>
      value === other && (spec.focus === "compare" || spec.focus === "decimal_compare") ? 2 : 0;
    return segment(segmentId, {
      kind: spec.kind,
      construct: "place_value",
      beats: [
        beat("place-build", placeBuildCaption, demoState,
          spec.focus === "decimal_compare" ? "Line up decimal points so each digit names the same place."
            : spec.focus === "compare" ? "Compare digits from the largest place to the smallest."
              : "Each digit's place tells its value."),
        beat("place-trade", placeTradeCaption, state(demoValue, demoOther, true), placeTradeWhy),
        beat("place-numeral", placeNumeralCaption, demoState),
      ],
      guided: task(segmentId, spec.kind, "place-guided",
        promptFor(guidedValue, guidedOther),
        placeChoicesFor(guidedValue, guidedOther, guided, guidedAnswer), placeChoiceIndex(guidedValue, guidedOther), rightFor(guidedValue, guidedOther, guidedAnswer), guided, placeHints),
      misconception: {
        id: "place-value-misread",
        prompt,
        state: claimState,
        claimHolds: placeValueClaimHolds(claimState as never),
        feedbackYes: claimState.claim === "decimal-place" ? "Write 0.4 as 0.40; 40 hundredths is greater than 38 hundredths."
          : claimState.claim === "subtract-digits" ? "Regroup one ten: 13 − 7 = 6 ones, then 5 − 2 = 3 tens."
            : claimState.claim === "sci-notation" ? `${placeValueScientificNotation(demoState)} is correct; the exponent is ${Math.floor(Math.log10(Math.abs(demoValue)))}, not one less.`
              : claimState.claim === "repeating-decimal" ? `${nlabel(demoValue)} ÷ ${nlabel(demoOther ?? 1)} = ${placeValueRepeatingDecimal(demoState)}; its digits repeat.`
                : claimState.claim === "operation-answer" ? operationWrongFeedback
                  : `${nlabel(demoValue)} = ${expandedForm(demoValue)}, not ${digitSum}.`,
        feedbackNo: claimState.claim === "decimal-place" ? "Right. 0.40 is greater than 0.38."
          : claimState.claim === "subtract-digits" ? "Right. Regroup 63 as 5 tens and 13 ones; 13 − 7 = 6 and 5 − 2 = 3."
            : claimState.claim === "sci-notation" ? `Right. ${placeValueScientificNotation(demoState)} names ${nlabel(demoValue)}.`
              : claimState.claim === "repeating-decimal" ? `Right. ${placeValueRepeatingDecimal(demoState)} shows the repeating digits.`
                : claimState.claim === "operation-answer" ? `Right. ${rightFor(demoValue, demoOther, operationCorrect)}`
                  : `Right. The digits in ${nlabel(demoValue)} name their places: ${expandedForm(demoValue)}.`,
        reteach: [beat("place-compare", claimState.claim === "decimal-place" ? "0.4 = 0.40, and 40 hundredths is greater than 38 hundredths."
          : claimState.claim === "subtract-digits" ? "Regroup 63 as 5 tens and 13 ones; 63 − 27 = 36."
            : claimState.claim === "sci-notation" ? `${nlabel(demoValue)} = ${placeValueScientificNotation(demoState)}.`
              : claimState.claim === "repeating-decimal" ? `${nlabel(demoValue)} ÷ ${nlabel(demoOther ?? 1)} = ${placeValueRepeatingDecimal(demoState)}.`
                : claimState.claim === "operation-answer" ? rightFor(demoValue, demoOther, operationCorrect)
                  : `${nlabel(demoValue)} = ${expandedForm(demoValue)}.`, claimState, placeTradeWhy)],
        fresh: task(segmentId, spec.kind, "place-fresh",
          promptFor(freshValue, freshOther),
          placeChoicesFor(freshValue, freshOther, fresh, freshAnswerValue), placeChoiceIndex(freshValue, freshOther), rightFor(freshValue, freshOther, freshAnswerValue), fresh, placeHints),
      },
    });
  }

  if (spec.kind === "tape_diagram") {
    const makeState = (a: number, b: number, showResult = false, claim = false, focus = spec.focus) => {
      const first = b >= 10 ? Math.floor(b / 10) * 10 : b - 1;
      const second = b - first;
      return {
        focus, a, b, showResult, ...(focus === "two_step" ? { first, second } : {}),
        ...(claim ? { claim: "times-means-add" as const } : {}),
      };
    };
    const demo = makeState(spec.a, spec.b);
    const guided = makeState(spec.a + 1, spec.b + 2);
    const fresh = makeState(spec.a + 2, spec.b + 3);
    const claimState = makeState(5, 4, false, true, "multiplicative_compare");
    const tapeChoices = (state: ReturnType<typeof makeState>) => {
      const answer = tapeDiagramResult(state);
      if (state.focus === "two_step") {
        return [answer, answer - 1, answer + 1].map((value) => ({ label: nlabel(value), state }));
      }
      const wrong = spec.focus === "equal_groups" || spec.focus === "multiplicative_compare"
        ? [state.a + state.b, state.a]
        : spec.focus === "compare" ? [state.a + state.b, Math.min(state.a, state.b)]
          : [state.a, state.b];
      const values = [answer, ...wrong].filter((value, index, all) => all.indexOf(value) === index);
      let offset = 1;
      while (values.length < 3) {
        const candidate = answer + offset++;
        if (!values.includes(candidate)) values.push(candidate);
      }
      return values.slice(0, 3).map((value) => ({ label: nlabel(value), state }));
    };
    const caption = (state: ReturnType<typeof makeState>) => state.focus === "equal_groups"
      ? `${state.a} groups of ${state.b} make ${tapeDiagramResult(state)}.`
      : state.focus === "multiplicative_compare"
        ? `${state.a} times as many as ${state.b} is ${tapeDiagramResult(state)}.`
        : state.focus === "ratio"
          ? `The ratio ${state.a}:${state.b} has ${state.a} + ${state.b} = ${tapeDiagramResult(state)} total parts.`
          : state.focus === "compare"
            ? `${state.a} is ${tapeDiagramResult(state)} more than ${state.b}.`
      : state.focus === "two_step"
              ? `Break ${state.b} into ${state.first} and ${state.second}, then add both parts to ${state.a}: ${state.a} + ${state.first} + ${state.second} = ${tapeDiagramResult(state)}.`
              : `${state.a} red beads and ${state.b} blue beads make ${tapeDiagramResult(state)} beads.`;
    const prompt = (state: ReturnType<typeof makeState>) => state.focus === "equal_groups"
      ? `How many are in ${state.a} groups of ${state.b}?`
      : state.focus === "multiplicative_compare"
        ? `What is ${state.a} times as many as ${state.b}?`
        : state.focus === "ratio"
          ? `How many parts are in the ratio ${state.a}:${state.b}?`
          : state.focus === "compare"
            ? `How many more is ${state.a} than ${state.b}?`
              : state.focus === "two_step"
              ? `Start with ${state.a}. Add ${state.first}, then add ${state.second}. How many are there now?`
              : `There are ${state.a} red beads and ${state.b} blue beads. How many altogether?`;
    const right = (state: ReturnType<typeof makeState>) => state.focus === "equal_groups"
      ? `${state.a} groups of ${state.b} make ${tapeDiagramResult(state)}.`
      : state.focus === "multiplicative_compare"
        ? `${state.a} times ${state.b} is ${tapeDiagramResult(state)}.`
        : state.focus === "ratio"
          ? `${state.a} + ${state.b} = ${tapeDiagramResult(state)} total parts.`
          : state.focus === "compare"
            ? `${state.a} - ${state.b} = ${tapeDiagramResult(state)} more.`
            : state.focus === "two_step"
              ? `${state.a} + ${state.first} + ${state.second} = ${tapeDiagramResult(state)}.`
              : `${state.a} + ${state.b} = ${tapeDiagramResult(state)} beads.`;
    return segment(segmentId, {
      kind: spec.kind,
      construct: "tape_diagram",
      beats: [
        beat("tape-parts", `${spec.a} and ${spec.b} are the labeled amounts.`, demo),
        beat("tape-groups", caption(demo), demo,
          spec.focus === "equal_groups" || spec.focus === "multiplicative_compare"
            ? "Multiply the number of groups by the amount in each group."
            : spec.focus === "compare" ? "Subtract the smaller amount from the larger one."
              : spec.focus === "ratio" ? "Add the parts to find how many ratio parts there are altogether."
                : "Join the labeled parts, then count the total."),
        beat("tape-total", `The answer is ${tapeDiagramResult(demo)}.`, makeState(spec.a, spec.b, true)),
      ],
      guided: task(segmentId, spec.kind, "tape-guided", prompt(guided), tapeChoices(guided), 0, right(guided), guided),
      misconception: {
        id: "tape-times-add",
        prompt: "Does 5 times as many as 4 mean 5 + 4?",
        state: claimState,
        claimHolds: tapeDiagramClaimHolds(claimState as never),
        feedbackYes: "Five groups of four make 20; adding gives 9, which is not five times as many.",
        feedbackNo: "Right. Five equal groups of four make 5 × 4 = 20.",
        reteach: [beat("tape-equal-groups", `Five groups of four make ${tapeDiagramResult(claimState)}; adding 5 + 4 gives only 9.`, makeState(5, 4, true, false, "multiplicative_compare"), "Multiply the number of groups by the amount in each group.")],
        fresh: task(segmentId, spec.kind, "tape-fresh", prompt(fresh), tapeChoices(fresh), 0, right(fresh), fresh),
      },
    });
  }

  if (spec.kind === "fraction_ops") {
    const a: [number, number] = spec.a;
    const b: [number, number] = spec.b ?? [1, 2];
    if (![...a, ...b].every((value) => Number.isInteger(value) && value >= 0 && value <= 1000) ||
      a[1] < 1 || b[1] < 1 || (spec.op === "divide" && b[0] === 0)) return null;
    if (["equivalent", "compare_benchmark", "add", "mixed", "tenths_hundredths", "multiply", "divide"].includes(spec.op) && !spec.b) return null;
    const whole = spec.whole ?? 1;
    if (!Number.isInteger(whole) || whole < 1) return null;
    type FractionPair = [number, number];
    const rawFraction = ([numerator, denominator]: FractionPair) => denominator === 1 ? String(numerator) : `${numerator}/${denominator}`;
    const mixedLabel = ([numerator, denominator]: FractionPair) => {
      const wholePart = Math.floor(numerator / denominator);
      const remainder = numerator % denominator;
      if (wholePart && remainder) return `${wholePart} ${fractionLabel(remainder, denominator)}`;
      return wholePart ? String(wholePart) : fractionLabel(numerator, denominator);
    };
    const decimalValue = ([numerator, denominator]: FractionPair) => nlabel(numerator / denominator);
    const taskData = (first: FractionPair, second: FractionPair | undefined, taskWhole: number) => ({
      a: first,
      ...(second ? { b: second } : {}),
      whole: taskWhole,
    });
    const dataFor = (kind: "guided" | "fresh") => {
      if (spec.op === "equivalent") {
        const first: FractionPair = kind === "guided" ? [a[0] + 2, a[1] + 4] : [a[0] + 4, a[1] + 6];
        return taskData(first, [first[0] * 2, first[1] * 2], whole);
      }
      if (spec.op === "compare_benchmark") return taskData(kind === "guided" ? [3, 5] : [2, 5], [1, 2], whole);
      if (spec.op === "whole_as_fraction") return taskData(kind === "guided" ? [8, 4] : [8, 2], undefined, whole);
      if (spec.op === "add") {
        const firstDenominator = a[1] + (kind === "guided" ? 1 : 2);
        const secondDenominator = b[1] + (kind === "guided" ? 1 : 2);
        const firstNumerator = Math.min(a[0] + (kind === "fresh" ? 1 : 0), firstDenominator - 1);
        const secondNumerator = Math.min(b[0] + (kind === "fresh" ? 1 : 0), secondDenominator - 1);
        return kind === "guided"
          ? taskData([firstNumerator, firstDenominator], [secondNumerator, secondDenominator], whole)
          : taskData([firstNumerator, firstDenominator], [secondNumerator, secondDenominator], whole);
      }
      if (spec.op === "mixed") {
        return kind === "guided"
          ? taskData([Math.max(1, a[0] - 2), a[1]], [b[0] + 1, b[1]], whole)
          : taskData([Math.max(1, a[0] - 4), a[1]], [b[0] + 2, b[1]], whole);
      }
      if (spec.op === "multiply_whole") return kind === "guided"
        ? taskData([1, 4], undefined, whole)
        : taskData([2, 7], undefined, whole);
      if (spec.op === "tenths_hundredths") return kind === "guided"
        ? taskData([4, 10], [5, 100], whole)
        : taskData([2, 10], [7, 100], whole);
      if (spec.op === "decimal") return taskData(kind === "guided" ? [37, 100] : [84, 100], undefined, whole);
      if (spec.op === "divide_whole") return kind === "guided"
        ? taskData([2, 3], undefined, 4)
        : taskData([3, 5], undefined, 3);
      if (spec.op === "scaling") return kind === "guided"
        ? taskData([2, 3], undefined, 3)
        : taskData([3, 5], undefined, 5);
      if (spec.op === "unit_by_whole") return kind === "guided"
        ? taskData([1, 3], undefined, 4)
        : taskData([1, 5], undefined, 3);
      if (spec.op === "whole_by_unit") return kind === "guided"
        ? taskData([1, 4], undefined, 3)
        : taskData([1, 5], undefined, 4);
      if (spec.op === "multiply") return kind === "guided"
        ? taskData([1, 4], [1, 5], whole)
        : taskData([2, 5], [1, 6], whole);
      if (spec.op === "divide") return kind === "guided"
        ? taskData([1, 5], [1, 9], whole)
        : taskData([2, 6], [1, 10], whole);
      return taskData(a, spec.b ? b : undefined, whole);
    };
    const demoB = ["whole_as_fraction", "multiply_whole", "decimal", "divide_whole", "scaling", "unit_by_whole", "whole_by_unit"].includes(spec.op)
      ? undefined : spec.b ? b : undefined;
    const makeState = (first: FractionPair, second?: FractionPair, showResult = false, activeWhole = whole) =>
      fractionState(spec.op, first, second, activeWhole, showResult);
    const demo = makeState(a, demoB, false, whole);
    const guidedData = dataFor("guided");
    const freshData = dataFor("fresh");
    const guided = makeState(guidedData.a, guidedData.b, false, guidedData.whole);
    const fresh = makeState(freshData.a, freshData.b, false, freshData.whole);
    const answerLabel = (state: ReturnType<typeof makeState>) => {
      if (state.op === "compare_benchmark") {
        const left = state.a.numerator / state.a.denominator;
        return left < 0.5 ? "less than 1/2" : left > 0.5 ? "greater than 1/2" : "equal to 1/2";
      }
      if (state.op === "equivalent" && state.b) {
        const left = state.a.numerator / state.a.denominator;
        const right = state.b.numerator / state.b.denominator;
        return left === right ? "Yes" : "No";
      }
      const result = fractionOperationResult(state as never);
      if (state.op === "decimal" || state.op === "tenths_hundredths") return nlabel(result.numerator / result.denominator);
      return result.denominator === 1 ? String(result.numerator) : fractionLabel(result.numerator, result.denominator);
    };
    const answer = answerLabel(guided);
    const freshAnswer = answerLabel(fresh);
    const expressionFor = (state: ReturnType<typeof makeState>) => {
      const first: FractionPair = [state.a.numerator, state.a.denominator];
      const second: FractionPair | undefined = state.b ? [state.b.numerator, state.b.denominator] : undefined;
      if (state.op === "equivalent") return `${rawFraction(first)} and ${rawFraction(second!)}`;
      if (state.op === "whole_as_fraction") return rawFraction(first);
      if (state.op === "compare_benchmark") return rawFraction(first);
      if (state.op === "decimal") return rawFraction(first);
      if (state.op === "tenths_hundredths") return `${decimalValue(first)} + ${decimalValue(second!)}`;
      if (state.op === "mixed") return `${mixedLabel(first)} + ${mixedLabel(second!)}`;
      if (state.op === "multiply_whole" || state.op === "scaling" || state.op === "unit_by_whole") {
        return `${state.whole} × ${fractionLabel(first[0], first[1])}`;
      }
      if (state.op === "divide_whole" || state.op === "whole_by_unit") {
        return `${state.whole} ÷ ${fractionLabel(first[0], first[1])}`;
      }
      if (state.op === "add") return `${fractionLabel(first[0], first[1])} + ${fractionLabel(second![0], second![1])}`;
      return `${fractionLabel(first[0], first[1])} ${state.op === "multiply" ? "×" : "÷"} ${fractionLabel(second![0], second![1])}`;
    };
    const promptFor = (state: ReturnType<typeof makeState>) => {
      const first: FractionPair = [state.a.numerator, state.a.denominator];
      const second: FractionPair | undefined = state.b ? [state.b.numerator, state.b.denominator] : undefined;
      if (state.op === "equivalent") return `Do ${rawFraction(first)} and ${rawFraction(second!)} name the same amount?`;
      if (state.op === "compare_benchmark") return `Is ${fractionLabel(first[0], first[1])} less than, equal to, or greater than 1/2?`;
      if (state.op === "whole_as_fraction") return `What whole number is ${rawFraction(first)}?`;
      if (state.op === "decimal") return `Write ${rawFraction(first)} as a decimal.`;
      if (state.op === "tenths_hundredths") return `What is ${decimalValue(first)} + ${decimalValue(second!)}?`;
      if (state.op === "mixed") return `What is ${fractionLabel(first[0], first[1])} + ${fractionLabel(second![0], second![1])}?`;
      if (state.op === "multiply_whole" || state.op === "scaling") return `What is ${state.whole} × ${fractionLabel(first[0], first[1])}?`;
      if (state.op === "unit_by_whole") return `What is ${state.whole} groups of ${fractionLabel(first[0], first[1])}?`;
      if (state.op === "divide_whole" || state.op === "whole_by_unit") return `How many ${fractionLabel(first[0], first[1])}-size pieces fit in ${state.whole} wholes?`;
      if (state.op === "add") return `What is ${fractionLabel(first[0], first[1])} + ${fractionLabel(second![0], second![1])}?`;
      return `What is ${fractionLabel(first[0], first[1])} ${state.op === "multiply" ? "×" : "÷"} ${fractionLabel(second![0], second![1])}?`;
    };
    const rightFor = (state: ReturnType<typeof makeState>) => {
      const label = answerLabel(state);
      if (state.op === "equivalent") return `${label}. Both fractions name the same amount.`;
      if (state.op === "compare_benchmark") return `${fractionLabel(state.a.numerator, state.a.denominator)} is ${label} 1/2.`;
      if (state.op === "decimal") return `${rawFraction([state.a.numerator, state.a.denominator])} is ${label}.`;
      if (state.op === "tenths_hundredths") return `${expressionFor(state)} = ${label}.`;
      if (state.op === "whole_as_fraction") return `${rawFraction([state.a.numerator, state.a.denominator])} equals ${label}.`;
      return `${expressionFor(state)} = ${label}.`;
    };
    const choicesFor = (state: ReturnType<typeof makeState>, label: string): Choice[] => {
      if (state.op === "compare_benchmark") {
        return [label, ...["less than 1/2", "equal to 1/2", "greater than 1/2"].filter((choice) => choice !== label)]
          .map((choice) => ({ label: choice, state }));
      }
      if (state.op === "equivalent") {
        return [label, ...["Yes", "No", "Only if the numerators match"].filter((choice) => choice !== label).slice(0, 2)]
          .map((choice) => ({ label: choice, state }));
      }
      const result = fractionOperationResult(state as never);
      if (state.op === "decimal" || state.op === "tenths_hundredths") {
        const value = Number(label);
        const labels = [label, nlabel(value + 0.1), nlabel(Math.max(0, value - 0.01))]
          .filter((choice, index, all) => all.indexOf(choice) === index);
        let offset = 2;
        while (labels.length < 3) {
          const candidate = nlabel(value + offset++ / 10);
          if (!labels.includes(candidate)) labels.push(candidate);
        }
        return labels.map((choice) => ({ label: choice, state }));
      }
      if (state.op === "whole_as_fraction") {
        const value = Number(label);
        return [label, String(value + 1), String(Math.max(0, value - 1))]
          .filter((choice, index, all) => all.indexOf(choice) === index)
          .map((choice) => ({ label: choice, state }));
      }
      const alternatives = [
        ...(state.op === "add" && state.b
          ? [fractionLabel(state.a.numerator + state.b.numerator, state.a.denominator + state.b.denominator)]
          : []),
        fractionLabel(result.numerator + 1, result.denominator),
        fractionLabel(result.numerator, result.denominator + 1),
        fractionLabel(Math.max(0, result.numerator - 1), result.denominator),
      ].filter((choice) => choice !== label);
      const labels = [label, ...alternatives].filter((choice, index, all) => all.indexOf(choice) === index);
      let offset = 2;
      while (labels.length < 3) {
        const candidate = fractionLabel(result.numerator + offset++, result.denominator);
        if (!labels.includes(candidate)) labels.push(candidate);
      }
      return labels.slice(0, 3).map((choice) => ({ label: choice, state }));
    };
    const misconceptionKind = spec.op === "add" || spec.op === "mixed" || spec.op === "tenths_hundredths" || spec.op === "whole_as_fraction"
      ? "add-denominators"
      : ["divide", "divide_whole", "whole_by_unit"].includes(spec.op) ? "divide-unit-shrinks"
        : spec.op === "equivalent" ? "equivalent-scale"
          : "multiply-bigger";
    const misconception = misconceptionKind === "add-denominators"
      ? fractionState("add", [1, 3], [1, 4], undefined, false, "add-denominators")
      : misconceptionKind === "divide-unit-shrinks"
        ? fractionState("divide", [3, 4], [1, 8], undefined, false, "divide-unit-shrinks")
        : misconceptionKind === "equivalent-scale"
          ? fractionState("equivalent", [1, 2], [2, 4], undefined, false, "multiply-bigger")
          : fractionState("multiply", [1, 2], [1, 3], undefined, false, "multiply-bigger");
    const misconceptionPrompt = misconceptionKind === "add-denominators"
      ? "Could 1/3 + 1/4 equal 2/7 because 1 + 1 = 2 and 3 + 4 = 7?"
      : misconceptionKind === "divide-unit-shrinks"
        ? "They say 3/4 ÷ 1/8 = 3/32 because division makes it smaller. Is that right?"
        : misconceptionKind === "equivalent-scale"
          ? "Does doubling the top and bottom of 1/2 make a bigger amount?"
          : "Does 1/2 × 1/3 make more than 1/2?";
    const feedbackYes = misconceptionKind === "add-denominators"
      ? "Make twelfths: 1/3 is 4/12 and 1/4 is 3/12, so the sum is 7/12, not 2/7."
      : misconceptionKind === "divide-unit-shrinks"
        ? "There are 6 one-eighths in 3/4, so 3/4 ÷ 1/8 = 6, not 3/32."
        : misconceptionKind === "equivalent-scale"
          ? "Doubling both parts gives 2/4, which is still 1/2; the amount does not get bigger."
          : "1/2 × 1/3 = 1/6, which is less than 1/2.";
    const feedbackNo = misconceptionKind === "add-denominators"
      ? "Right. Rename both fractions with twelfths, then add 4/12 + 3/12."
      : misconceptionKind === "divide-unit-shrinks"
        ? "Right. Count how many one-eighths fit into 3/4; there are 6."
        : misconceptionKind === "equivalent-scale"
          ? "Right. Multiplying the numerator and denominator by the same number keeps the value the same."
          : "Right. A fraction times a fraction can be smaller; here the product is 1/6.";
    const misconceptionReteach = misconceptionKind === "add-denominators"
      ? "Make twelfths: 1/3 = 4/12 and 1/4 = 3/12; 4/12 + 3/12 = 7/12."
      : misconceptionKind === "divide-unit-shrinks"
        ? "Six one-eighth pieces fit in 3/4, so 3/4 ÷ 1/8 = 6."
        : misconceptionKind === "equivalent-scale"
          ? "Multiply top and bottom by 2: 1/2 = 2/4. Both fractions show the same amount."
          : "Multiply the numerators and denominators: 1/2 × 1/3 = 1/6.";
    const demoAnswer = answerLabel(demo);
    const demoExplanation = spec.op === "equivalent"
      ? `Multiply the top and bottom of ${rawFraction(a)} by 2 to make ${rawFraction(b)}; both name the same amount.`
      : spec.op === "compare_benchmark"
        ? `${rawFraction(a)} is ${answerLabel(demo)} 1/2; ${rawFraction(b)} is ${b[0] / b[1] < 0.5 ? "less" : "greater"} than 1/2.`
        : spec.op === "whole_as_fraction"
          ? `${rawFraction(a)} = ${demoAnswer} because ${a[1]} fits into ${a[0]} ${demoAnswer} times.`
          : spec.op === "add"
            ? (() => {
              const gcd = (left: number, right: number): number => right ? gcd(right, left % right) : left;
              const denominator = a[1] / gcd(a[1], b[1]) * b[1];
              const left = a[0] * denominator / a[1];
              const right = b[0] * denominator / b[1];
              const leftText = rawFraction(a) === rawFraction([left, denominator]) ? rawFraction(a) : `${rawFraction(a)} = ${rawFraction([left, denominator])}`;
              const rightText = rawFraction(b) === rawFraction([right, denominator]) ? rawFraction(b) : `${rawFraction(b)} = ${rawFraction([right, denominator])}`;
              return `Make equal-sized parts: ${leftText} and ${rightText}; ${rawFraction([left, denominator])} + ${rawFraction([right, denominator])} = ${demoAnswer}.`;
            })()
            : spec.op === "mixed"
              ? `${mixedLabel(a)} + ${mixedLabel(b)} = ${demoAnswer}. Add the whole parts and the fractional parts.`
              : spec.op === "multiply_whole" || spec.op === "scaling" || spec.op === "unit_by_whole"
                ? `${whole} groups of ${fractionLabel(a[0], a[1])} make ${demoAnswer}.`
                : spec.op === "divide_whole" || spec.op === "whole_by_unit"
                  ? `${whole} ÷ ${fractionLabel(a[0], a[1])} = ${demoAnswer}; that many pieces fit in ${whole} wholes.`
                  : spec.op === "tenths_hundredths"
                    ? `${decimalValue(a)} + ${decimalValue(b)} = ${demoAnswer}; line up tenths and hundredths.`
                    : spec.op === "decimal"
                      ? `${rawFraction(a)} = ${demoAnswer}.`
                      : `${expressionFor(demo)} = ${demoAnswer}.`;
    return segment(segmentId, {
      kind: spec.kind,
      construct: "fraction_operations",
      beats: [
        beat("fraction-input", `Start with ${rawFraction(a)}${demoB ? ` and ${rawFraction(demoB)}` : ""}.`, demo),
        beat("fraction-model", demoExplanation, demo,
          spec.op === "equivalent" ? "Multiplying the numerator and denominator by the same number keeps the value unchanged."
            : spec.op === "compare_benchmark" ? "One-half is a benchmark: compare each fraction's size with 1/2."
              : spec.op === "whole_as_fraction" ? "Count how many denominator-sized groups fit in the numerator."
                : spec.op === "add" || spec.op === "mixed" ? "Add only after both amounts use equal-sized parts."
                  : spec.op === "multiply" || spec.op === "multiply_whole" || spec.op === "unit_by_whole" || spec.op === "scaling"
                    ? "Multiplication combines equal groups or takes a fraction of a quantity."
                    : spec.op === "divide" || spec.op === "divide_whole" || spec.op === "whole_by_unit"
                      ? "Division asks how many groups of the chosen size fit."
                      : spec.op === "decimal" || spec.op === "tenths_hundredths"
                        ? "Tenths and hundredths use place value; 10 hundredths make 1 tenth."
                        : "Use the operation to find the amount."),
        beat("fraction-result", `${expressionFor(demo)} = ${demoAnswer}.`, makeState(a, demoB, true, whole)),
      ],
      guided: task(segmentId, spec.kind, "fraction-ops-guided", promptFor(guided), choicesFor(guided, answer), 0, rightFor(guided), guided),
      misconception: {
        id: "fraction-operation-misread",
        prompt: misconceptionPrompt,
        state: misconception,
        claimHolds: fractionOpsClaimHolds(misconception as never),
        feedbackYes,
        feedbackNo,
        reteach: [beat("fraction-reteach", misconceptionReteach, { ...misconception, showResult: true },
          misconceptionKind === "add-denominators" ? "Use a common denominator before adding."
            : misconceptionKind === "divide-unit-shrinks" ? "Count how many unit fractions fit inside the amount."
              : misconceptionKind === "equivalent-scale" ? "Scale the numerator and denominator together."
                : "Multiply the numerators and denominators, then compare the product." )],
        fresh: task(segmentId, spec.kind, "fraction-ops-fresh", promptFor(fresh), choicesFor(fresh, freshAnswer), 0, rightFor(fresh), fresh),
      },
    });
  }

  if (spec.kind === "area_model") {
    if (![spec.rows, spec.columns].every((value) => Number.isInteger(value) && value >= 1 && value <= 1000)) return null;
    const makeState = (rows: number, columns: number, showResult = false, claim?: "perimeter-area" | "visible-cubes" | "triangle-base-height") => ({
      view: spec.view, rows, columns, ...(spec.depth !== undefined ? { depth: spec.depth } : {}),
      ...(spec.view === "square_root" ? { area: rows * columns } : {}),
      ...(spec.split !== undefined && spec.split < columns ? { split: spec.split } : {}),
      ...(spec.unitDen ? { unitNumerator: spec.unitDen[0], unitDenominator: spec.unitDen[1] } : {}),
      showResult, ...(claim ? { claim } : {}),
    });
    const demo = makeState(spec.rows, spec.columns);
    const guided = makeState(spec.rows + 1, spec.columns + 1);
    const fresh = makeState(spec.rows + 2, spec.columns + 2);
    const answer = areaModelResult(guided as never);
    const freshAnswer = areaModelResult(fresh as never);
    const claimState = spec.view === "triangle"
      ? { view: "triangle", rows: 4, columns: 6, claim: "triangle-base-height" as const }
      : spec.view === "volume" || spec.view === "volume_composite"
        ? { view: "volume" as const, rows: 2, columns: 3, depth: 4, claim: "visible-cubes" as const }
          : { view: "perimeter" as const, rows: 3, columns: 5, claim: "perimeter-area" as const };
    const result = areaModelResult(demo as never);
    const displayAnswer = (value: number) => value;
    const labelsFor = (value: number, state: ReturnType<typeof makeState>) => {
      const answer = displayAnswer(value);
      const wrong = spec.view === "triangle"
        ? [state.rows * state.columns, state.rows + state.columns]
        : spec.view === "perimeter"
          ? [state.rows * state.columns, state.rows + state.columns]
          : spec.view === "volume" || spec.view === "volume_composite"
            ? [state.rows * state.columns, state.rows * state.columns * Math.max(1, (state.depth ?? 1) - 1)]
            : spec.view === "fraction_sides"
              ? [state.rows * state.columns, state.rows * state.columns / (state.unitDenominator ?? 1)]
              : spec.view === "square_root"
                ? [answer - 1, answer + 1]
                : [2 * (state.rows + state.columns), state.rows + state.columns];
      const values = [answer, ...wrong].filter((candidate, index, all) =>
        Number.isFinite(candidate) && all.findIndex((other) => Math.abs(other - candidate) < 1e-9) === index);
      let offset = 1;
      while (values.length < 3) {
        const candidate = answer + offset++;
        if (!values.includes(candidate)) values.push(candidate);
      }
      return values.slice(0, 3).map((candidate) => ({ label: nlabel(candidate), state }));
    };
    const resultCaption = (state: ReturnType<typeof makeState>) => {
      const value = areaModelResult(state as never);
      if (spec.view === "perimeter") return `The perimeter is ${value} units.`;
      if (spec.view === "triangle") return `The triangle's area is ${value} square units.`;
      if (spec.view === "volume" || spec.view === "volume_composite") return `The volume is ${value} cubic units.`;
      if (spec.view === "square_root") return `The square covers ${state.area ?? state.rows * state.columns} square units; each side is ${displayAnswer(value)} units.`;
      return `The area is ${value} square units.`;
    };
    const promptFor = (state: ReturnType<typeof makeState>) => {
      if (spec.view === "perimeter") return `What is the perimeter of a ${state.rows} by ${state.columns} rectangle?`;
      if (spec.view === "triangle") return `A triangle has base ${state.rows} and height ${state.columns}. What is its area?`;
      if (spec.view === "square_root") return `A square has area ${state.area ?? state.rows * state.columns} square units. What is its side length?`;
      if (spec.view === "volume" || spec.view === "volume_composite") return `How many unit cubes fill a ${state.rows} by ${state.columns} by ${state.depth} box?`;
      if (spec.view === "fraction_sides") return `What is the area of a ${state.rows} by ${state.columns} grid scaled by ${state.unitNumerator ?? 1}/${state.unitDenominator ?? 1}?`;
      return `What is the area of ${state.rows} rows with ${state.columns} squares in each row?`;
    };
    const rightFor = (state: ReturnType<typeof makeState>) => {
      const value = areaModelResult(state as never);
      if (spec.view === "perimeter") return `Two sides of ${state.rows} and two of ${state.columns}: 2 × (${state.rows} + ${state.columns}) = ${value} units.`;
      if (spec.view === "triangle") return `${state.rows} × ${state.columns} ÷ 2 = ${value} square units.`;
      if (spec.view === "volume" || spec.view === "volume_composite") return `${state.rows} × ${state.columns} × ${state.depth} = ${value} cubes.`;
      if (spec.view === "square_root") return `${displayAnswer(value)} × ${displayAnswer(value)} = ${state.area ?? state.rows * state.columns}, so each side is ${displayAnswer(value)} units.`;
      if (spec.view === "fraction_sides") return `${state.rows} × ${state.columns} × ${state.unitNumerator ?? 1}/${state.unitDenominator ?? 1} = ${value} square units.`;
      return `${state.rows} × ${state.columns} = ${value} square units.`;
    };
    const areaWhy = spec.view === "perimeter"
      ? "Perimeter measures the outside edge: add the four side lengths."
      : spec.view === "triangle"
        ? "A triangle is half of a matching rectangle, so divide base times height by 2."
        : spec.view === "volume" || spec.view === "volume_composite"
          ? "Find the cubes in one layer, then multiply by the number of layers."
          : spec.view === "square_root"
            ? "A square's side length times itself gives the square's area."
            : spec.view === "fraction_sides"
              ? "Scale the grid's area by the stated fraction."
              : "Multiply rows by columns to count the unit squares inside.";
    const areaHints: [string, string] = spec.view === "perimeter"
      ? ["Trace all four outside sides.", "Add two lengths and two widths."]
      : spec.view === "triangle"
        ? ["Multiply the base by the height.", "A triangle is half of its matching rectangle."]
        : spec.view === "volume" || spec.view === "volume_composite"
          ? ["Count the cubes in one layer.", "Multiply by the number of layers."]
          : spec.view === "square_root"
            ? ["A square's side times itself gives its area.", "Find the number whose square is the area."]
            : ["Count rows and columns inside the shape.", "Multiply the side lengths to count square units."];
    return segment(segmentId, {
      kind: spec.kind,
      construct: "area_model",
      beats: [
        beat("area-grid", spec.view === "volume" || spec.view === "volume_composite"
          ? `Build ${spec.rows} rows of ${spec.columns} cubes in ${spec.depth} layers.`
          : spec.view === "triangle" ? `Mark a base of ${spec.rows} units and a height of ${spec.columns} units.`
            : spec.view === "perimeter" ? `A rectangle is ${spec.rows} units by ${spec.columns} units.`
              : spec.view === "square_root" ? `A ${spec.rows} by ${spec.columns} square has ${spec.rows * spec.columns} square units.`
                : `Build ${spec.rows} rows with ${spec.columns} squares in each row.`, demo),
        beat("area-parts", spec.view === "distributive" && spec.split
          ? `${spec.rows} × ${spec.split} + ${spec.rows} × ${spec.columns - spec.split} = ${result}.`
          : spec.view === "composite" && spec.split
            ? `${spec.rows} × ${spec.split} + ${spec.rows} × ${spec.columns - spec.split} = ${result}.`
            : spec.view === "volume_composite" && spec.split
              ? `${spec.rows} × ${spec.split} × ${spec.depth} + ${spec.rows} × ${spec.columns - spec.split} × ${spec.depth} = ${result}.`
          : spec.view === "fraction_sides"
                ? `${spec.rows} × ${spec.columns} × ${spec.unitDen?.[0] ?? 1}/${spec.unitDen?.[1] ?? 1} = ${result}.`
          : spec.view === "square_root" ? `${spec.rows} × ${spec.columns} = ${demo.area} square units, so each side is ${result} units.`
          : spec.view === "triangle" ? `${spec.rows} × ${spec.columns} ÷ 2 = ${result} square units.`
            : spec.view === "perimeter" ? `Two sides of ${spec.rows} and two of ${spec.columns}: 2 × (${spec.rows} + ${spec.columns}) = ${result}.`
              : `${spec.rows} × ${spec.columns}${spec.depth ? ` × ${spec.depth}` : ""} = ${result}.`, demo, "Use the rule for the quantity being measured."),
        beat("area-result", resultCaption(demo), makeState(spec.rows, spec.columns, true), areaWhy),
      ],
      guided: task(segmentId, spec.kind, "area-guided", promptFor(guided), labelsFor(answer, guided), 0, rightFor(guided), guided, areaHints),
      misconception: {
        id: "area-measure-misread",
        prompt: claimState.claim === "triangle-base-height"
          ? "A triangle has base 4 and height 6. Is its area 24 square units?"
          : claimState.claim === "visible-cubes"
            ? "A box is 2 by 3 by 4 cubes. Are the 6 front cubes the whole volume?"
            : "A 3 by 5 rectangle has area 15. Is its perimeter also 15?",
        state: claimState,
        claimHolds: areaModelClaimHolds(claimState as never),
        feedbackYes: claimState.claim === "triangle-base-height" ? "A triangle is half of its 4 by 6 rectangle, so its area is 12, not 24."
          : claimState.claim === "visible-cubes" ? "There are 4 layers of 6 cubes: 6 × 4 = 24 cubes."
            : "The perimeter is 2 × (3 + 5) = 16 units; area counts 15 square units inside.",
        feedbackNo: claimState.claim === "triangle-base-height" ? "Right. Divide 4 × 6 by 2 to get 12 square units."
          : claimState.claim === "visible-cubes" ? "Right. Count all 4 layers: 2 × 3 × 4 = 24 cubes."
            : "Right. Perimeter is 16 outside units; area is 15 square units inside.",
        reteach: [beat("area-count", claimState.claim === "triangle-base-height" ? "4 × 6 ÷ 2 = 12 square units."
          : claimState.claim === "visible-cubes" ? "The front has 6 cubes; four layers make 6 × 4 = 24 cubes."
            : "Two 3-unit sides and two 5-unit sides make 2 × (3 + 5) = 16 units.", claimState as never, "Use the formula for the quantity in this example.")],
        fresh: task(segmentId, spec.kind, "area-fresh", promptFor(fresh), labelsFor(freshAnswer, fresh), 0, rightFor(fresh), fresh, areaHints),
      },
    });
  }

  return null;
}

export function topicModelAnswer(segment: TeachingSegment): string | null {
  const model = segment.model;
  if (model.kind === "fraction_area") {
    const last = model.beats[model.beats.length - 1];
    const [left, right] = last?.wholes ?? [];
    if (left && right) {
      const leftNumerator = left.shaded.length;
      const rightNumerator = right.shaded.length;
      const leftLabel = topicFraction(leftNumerator, left.parts);
      const rightLabel = topicFraction(rightNumerator, right.parts);
      const comparison = leftNumerator * right.parts - rightNumerator * left.parts;
      if (comparison === 0) return "They show the same amount.";
      return comparison > 0 ? `${leftLabel} is larger.` : `${rightLabel} is larger.`;
    }
    const whole = left ?? right;
    return whole ? `${whole.shaded.length}/${whole.parts}` : null;
  }
  const state = model.beats[model.beats.length - 1]?.state as Record<string, unknown> | undefined;
  if (!state) return null;
  if ((BATCH_TWO_KINDS as readonly string[]).includes(model.kind)) {
    return batchTwoResult(model.kind, state as BatchTwoState);
  }
  switch (model.kind) {
    case "number_line": return numberLineLabel(state as never);
    case "angle": return nlabel(angleCombinedMeasure(state as never));
    case "balance": return nlabel(balanceX(state as never));
    case "coordinate": {
      const points = state.points as { x: number; y: number }[] | undefined;
      const point = points?.at(-1);
      return point ? `(${point.x}, ${point.y})` : null;
    }
    case "linear_function": return lineEquationLabel(state as never);
    case "count_bond": return bondLabel(state as never);
    case "count_compare": return String(countCompareCount(state as never, "left"));
    case "array": return nlabel(arrayAnswer(state as never));
    case "shape_attributes": {
      const facts = shapeFacts(state.shape as never);
      if (state.focus === "equal_shares") return `1/${String(state.shares ?? 2)}`;
      if (state.focus === "flat_solid") return facts.solid ? "solid" : "flat";
      if (state.focus === "name" || state.focus === "classify" || state.focus === "definitions") return String(state.shape);
      if (state.focus === "symmetry") return String(facts.symmetryAxes);
      if (state.focus === "lines") return String(facts.parallelPairs);
      return String(state.focus === "sides_vertices" ? facts.sides : facts.vertices);
    }
    case "measurement": {
      const measurement = state as never as { tool?: string; value: number };
      return measurement.tool === "clock" ? clockLabel(measurement.value) : nlabel(measurementValue(state as never));
    }
    case "data_display": {
      const val = dataDisplayAnswer(state as never);
      if ((state as { focus?: string }).focus === "fraction_difference") {
        const eighths = Math.round(Math.abs(val) * 8);
        const whole = Math.floor(eighths / 8);
        const rem = eighths % 8;
        if (rem === 0) return String(whole);
        const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
        const d = gcd(rem, 8);
        const frac = `${rem / d}/${8 / d}`;
        return whole > 0 ? `${whole} ${frac}` : frac;
      }
      return nlabel(val);
    }
    case "pattern": {
      const pattern = state as { view?: string; start?: number };
      return pattern.view === "odd_even" ? (Number(pattern.start) % 2 === 0 ? "even" : "odd") : String(patternAnswer(state as never));
    }
    case "open_line": return nlabel(openLineAnswer(state as never));
    case "place_value": {
      const placeState = state as { focus?: string; places?: { power: number; count: number }[]; otherPlaces?: { power: number; count: number }[] };
      if (placeState.focus === "sci_notation") return placeValueScientificNotation(placeState as never);
      if (placeState.focus === "repeating_decimal") return placeValueRepeatingDecimal(placeState as never);
      if (placeState.focus === "compare" || placeState.focus === "decimal_compare") {
        return nlabel(Math.max(
          placeValueNumber((placeState.places ?? []) as never),
          placeValueNumber((placeState.otherPlaces ?? []) as never),
        ));
      }
      return nlabel(placeValueNumber((state.places ?? []) as never));
    }
    case "tape_diagram": return nlabel(tapeDiagramResult(state as never));
    case "fraction_ops": {
      const result = fractionOperationResult(state as never);
      const operation = (state as { op?: string }).op;
      if (operation === "decimal" || operation === "tenths_hundredths") return nlabel(result.numerator / result.denominator);
      return result.denominator === 1 ? String(result.numerator) : fractionLabel(result.numerator, result.denominator);
    }
    case "area_model": return nlabel(areaModelResult(state as never));
    default: return null;
  }
}
