import { describe, expect, it } from "vitest";
import { deriveAdaptationProfile } from "../src/adaptation.js";
import { composeLesson } from "../src/compose.js";
import { getAllTemplates } from "../src/templates/index.js";
import { lessonSchema } from "../src/types.js";
import { NOVA_BAND_TEMPLATES } from "../src/templates/nova-band.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";
import { ALL_TUTORS_TEMPLATES } from "../src/templates/all-tutors.js";
import { HANDOFF_TEMPLATES } from "../src/templates/handoff.js";
import {
  areaModelResult,
  angleKind,
  arrayAnswer,
  arrayLabel,
  batchTwoResult,
  balanceTilt,
  balanceX,
  bondLabel,
  countCompareCount,
  countCompareLeftover,
  countComparePairs,
  dataDisplayAnswer,
  dataDisplayStats,
  fractionLabel,
  fractionOperationResult,
  isRenderableTeachingSegment,
  lineEquationLabel,
  lineIntercept,
  lineSlope,
  measurementValue,
  numberLineLanding,
  numberLineLabel,
  openLineLanding,
  openLineRound,
  patternTerms,
  placeValueNumber,
  placeValueRepeatingDecimal,
  placeValueScientificNotation,
  shapeFacts,
  slopeLabel,
  tapeDiagramResult,
  teachingSegmentSchema,
  type BatchTwoState,
  type MathSceneModel,
} from "../src/teaching-segment.js";
import { topicModelAnswer } from "../src/teaching-topic-generators.js";
import {
  attachTeachingSegments,
  deriveTeachingSpec,
  generateTeachingSegment,
  normalizeTeachingAnswerToken,
  scoredAnswerTokens,
} from "../src/teaching-generators.js";
import type { Lesson } from "../src/types.js";
import type { TeachingSpec } from "../src/teaching-generators.js";
import { MATH_TOPIC_MAP, resolveMathTopic, topicTeachingSpec } from "../src/math-topic-map.js";

const ADAPTATION = deriveAdaptationProfile({
  learnerTenantId: "teaching-test",
  tutorSlug: "nova",
  brain: { mastery_levels: { math: 0.7 } },
});

const specs: TeachingSpec[] = [
  { kind: "fraction_area", numerator: 2, denominator: 5, compareTo: { numerator: 3, denominator: 5 } },
  { kind: "number_line", denominator: 8, scoredNumerator: 3 },
  { kind: "angle", scoredTarget: 60 },
  { kind: "balance", scored: { leftUnits: 3, rightUnits: 10 } },
  { kind: "coordinate", point: { x: 4, y: 5 }, scoredPoint: { x: 2, y: 3 }, givenPoints: [{ x: 1, y: 1 }] },
  { kind: "linear_function", points: [[0, 1], [2, 4]], scoredPoints: [[-1, 1], [1, 2]] },
  { kind: "count_bond", total: 6, left: 2, right: 4, scored: { total: 6, left: 1, right: 5 } },
  { kind: "array", rows: 3, columns: 4, scored: { rows: 3, columns: 4 } },
];

const TOPIC_KINDS = [
  "count_compare", "shape_attributes", "measurement", "data_display", "pattern",
  "open_line", "place_value", "tape_diagram", "fraction_ops", "area_model",
] as const;

function modelFor(spec: TeachingSpec): MathSceneModel | null {
  const result = generateTeachingSegment(spec, { segmentId: `test-${spec.kind}` });
  if (!result || result.model.kind === "fraction_area") return null;
  return result.model;
}

function expectNoUnpluralizedOnes(segment: NonNullable<ReturnType<typeof generateTeachingSegment>>) {
  const model = segment.model;
  const copy = [
    ...model.beats.map((beat) => beat.caption),
    model.guided.prompt,
    model.guided.right,
    ...(model.misconception ? [
      model.misconception.prompt,
      model.misconception.fresh.prompt,
      model.misconception.fresh.right,
    ] : []),
  ];
  for (const text of copy) expect(text).not.toMatch(/\b1 (hops|counters|ones|rows)\b/);
}

type TaskForTest = {
  prompt: string;
  correct: number;
  choices: { label: string; state?: unknown }[];
  state?: unknown;
  hints: string[];
};

function taskStateNumbers(value: unknown): number[] {
  if (typeof value === "number" && Number.isFinite(value)) return [value];
  if (Array.isArray(value)) return value.flatMap(taskStateNumbers);
  if (!value || typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  const ratios = [
    ["numerator", "denominator"],
    ["numerator", "parts"],
    ["unitNumerator", "unitDenominator"],
  ].flatMap(([top, bottom]) => {
    const numerator = record[top!];
    const denominator = record[bottom!];
    return typeof numerator === "number" && typeof denominator === "number" && denominator !== 0
      ? [numerator / denominator]
      : [];
  });
  if (record.focus === "rational_exponent" && typeof record.b === "number" &&
    typeof record.c === "number" && record.c !== 0) ratios.push(record.b / record.c);
  if (record.focus === "rational_divide" && typeof record.a === "number" &&
    typeof record.b === "number" && record.b !== 0) ratios.push(record.a / record.b);
  const treeProbabilities = record.view === "tree" && typeof record.a === "number" && typeof record.b === "number" &&
    typeof record.second === "number" && record.a !== 0 && record.second !== 0
    ? [record.b / record.a, 1 / record.second]
    : [];
  return [...Object.values(record).flatMap(taskStateNumbers), ...ratios, ...treeProbabilities];
}

function promptNumberValues(prompt: string): number[] {
  return [...prompt.matchAll(/([-−]?\d+(?:\.\d+)?)(?:\/(\d+))?/g)].map((match) => {
    const numerator = Number(match[1]!.replace("−", "-"));
    return match[2] ? numerator / Number(match[2]) : numerator;
  });
}

function expectEngineCorrectChoice(model: MathSceneModel | { kind: "fraction_area" }, task: TaskForTest) {
  const choice = task.choices[task.correct]!;
  if (model.kind === "fraction_area") {
    const state = task.state as { parts: number; numerator: number };
    const expected = fractionLabel({
      parts: state.parts,
      shaded: Array.from({ length: state.numerator }, (_, index) => index),
    });
    expect(choice.label).toBe(expected);
    return;
  }
  const batchTwoKinds = [
    "ratio_table", "expression", "function_family", "probability", "transformation",
    "solid_figure", "circle_measure", "right_triangle", "proof_steps", "unit_circle",
    "vector_plane", "matrix_grid", "rate_of_change",
  ];
  if (batchTwoKinds.includes(model.kind)) {
    const state = task.state as BatchTwoState;
    if (model.kind === "transformation" && state.op === "dilate") {
      const dilation = state as unknown as {
        points: [number, number][];
        imagePoints: [number, number][];
        scale: number;
      };
      expect(dilation.imagePoints).toEqual(dilation.points.map(([x, y]) => [x * dilation.scale, y * dilation.scale]));
    }
    if (model.kind === "function_family" && state.focus === "compare") {
      const x = state.degree ?? 2;
      const first = state.family === "quadratic"
        ? Number(state.a) * (x - Number(state.b)) ** 2 + Number(state.c)
        : Number(state.a) * x + Number(state.b);
      const second = state.family === "quadratic"
        ? Number(state.second) * x
        : Number(state.c) * x + Number(state.second);
      expect(choice.label).toBe(String(Math.max(first, second)));
    } else if (model.kind === "expression" && state.focus === "evaluate") {
      expect(Number(choice.label)).toBe(Number(state.a) * Number(state.c) + Number(state.b));
    } else if (model.kind === "expression" && state.focus === "order_ops") {
      expect(Number(choice.label)).toBe(Number(state.a) + Number(state.b) * Number(state.c));
    } else if (model.kind === "expression" && state.focus === "exponent") {
      expect(Number(choice.label)).toBe(Number(state.a) ** Number(state.b));
    } else if (model.kind === "matrix_grid" && state.op === "table") {
      expect(Number(choice.label)).toBe((state.a as number[][])[0]![1]);
    } else {
      expect(choice.label).toBe(batchTwoResult(model.kind, state));
    }
    return;
  }
  switch (model.kind) {
    case "number_line": {
      const hops = Number(/after (\d+) hops?/.exec(task.prompt)?.[1]);
      const state = task.state as { start: number; end: number; partitions: number; hops: number };
      expect(numberLineLanding(state)).toBeCloseTo(state.start + hops * (state.end - state.start) / state.partitions);
      expect(choice.label).toBe(numberLineLabel(state));
      break;
    }
    case "angle": {
      const state = task.state as { degrees: number; otherDegrees?: number };
      if (state.otherDegrees !== undefined) {
        expect(Number(choice.label)).toBe(state.degrees + state.otherDegrees);
      } else if (task.prompt.includes("acute")) {
        expect(angleKind(state.degrees)).toBe("acute");
        expect(choice.label).toBe("Yes");
      } else {
        expect(angleKind(state.degrees)).toBe("right");
        // The parallel right-angle task shows unlabelled pictures: the
        // correct choice is the one whose own picture is the right angle.
        if (/^Picture [ABC]$/.test(choice.label)) {
          expect(angleKind((choice.state as { degrees: number }).degrees)).toBe("right");
          expect(task.choices.filter((other) => angleKind((other.state as { degrees: number }).degrees) === "right")).toHaveLength(1);
          expect(task.choices.every((other) => (other.state as { showMeasure?: boolean }).showMeasure === false)).toBe(true);
        } else expect(Number(choice.label.replace("°", ""))).toBe(state.degrees);
      }
      break;
    }
    case "balance":
      expect(balanceTilt(task.state as never)).toBe(0);
      break;
    case "coordinate": {
      const [, rawX, rawY] = /Which dot is \(([-−]?\d+), ([-−]?\d+)\)/.exec(task.prompt) ?? [];
      const x = rawX?.replace("−", "-");
      const y = rawY?.replace("−", "-");
      const point = (task.state as { points: { x: number; y: number }[] }).points.at(-1)!;
      expect(point).toEqual({ x: Number(x), y: Number(y) });
      break;
    }
    case "linear_function":
      expect(choice.state).toBeUndefined();
      expect(choice.label).toBe(slopeLabel(task.state as never));
      break;
    case "count_bond": {
      const answer = bondLabel(task.state as never);
      expect(answer).not.toBeNull();
      expect(choice.label).toBe(answer!.split(" = ")[0]!.replace(" + ", " and "));
      break;
    }
    case "array":
      expect(Number(choice.label)).toBe(arrayAnswer(task.state as never));
      break;
    case "count_compare": {
      const state = task.state as { leftCount: number; rightCount: number; focus: string };
      if (choice.label === "Left group") expect(countCompareCount(state as never, "left")).toBeGreaterThan(countCompareCount(state as never, "right"));
      else if (choice.label === "Right group") expect(countCompareCount(state as never, "right")).toBeGreaterThan(countCompareCount(state as never, "left"));
      else if (choice.label === "The same number") expect(countCompareCount(state as never, "left")).toBe(countCompareCount(state as never, "right"));
      else expect(Number(choice.label)).toBe(state.focus === "match"
        ? Math.min(state.leftCount, state.rightCount)
        : state.focus === "one_more"
          ? state.leftCount + 1
          : state.focus === "one_less"
            ? state.leftCount - 1
            : state.leftCount);
      break;
    }
    case "shape_attributes": {
      const state = task.state as { shape: Parameters<typeof shapeFacts>[0]; focus?: string; shares?: number };
      const facts = shapeFacts(state.shape);
      if (choice.label === "Solid" || choice.label === "Flat" || choice.label === "Both") {
        expect(choice.label).toBe(facts.solid ? "Solid" : "Flat");
      } else if (state.focus === "hierarchy") {
        expect(choice.label).toBe("Yes");
        expect(state.shape).toBe("square");
      } else if (["triangle", "square", "rectangle", "rhombus", "trapezoid", "pentagon", "hexagon", "circle", "cube"].includes(choice.label.toLowerCase())) {
        const targetShape = /is a (triangle|pentagon)/.exec(task.prompt)?.[1];
        expect(state.shape).toBe(targetShape);
        expect(choice.label.toLowerCase()).toBe(state.shape);
      } else {
        const result = state.focus === "equal_shares" ? 1
          : state.focus === "lines" ? facts.parallelPairs
            : state.focus === "symmetry" ? facts.symmetryAxes
              : state.focus === "sides_vertices" && task.prompt.includes("sides") ? facts.sides
                : task.prompt.includes("sides") ? facts.sides : facts.vertices;
        expect(Number(choice.label)).toBe(result);
      }
      break;
    }
    case "measurement": {
      const state = task.state as { tool: string; value: number; start?: number; coins?: { denomination: number; count: number }[] };
      if (state.tool === "compare_length") {
        const compareState = task.state as { value: number; other?: number };
        if (compareState.value === compareState.other) expect(choice.label).toBe("They are equal");
        else expect(choice.label).toContain(String(Math.max(compareState.value, compareState.other ?? 0)));
        break;
      }
      if (state.tool === "clock") {
        const minutes = ((Math.round(state.value) % 720) + 720) % 720;
        const hour = Math.floor(minutes / 60) % 12 || 12;
        expect(choice.label).toBe(`${hour}:${String(minutes % 60).padStart(2, "0")}`);
      } else {
        const numericLabel = Number(choice.label.match(/-?\d+(?:\.\d+)?/)?.[0]);
        expect(numericLabel).toBeCloseTo(measurementValue(state as never));
      }
      break;
    }
    case "data_display": {
      const state = task.state as Parameters<typeof dataDisplayAnswer>[0];
      if (state.focus === "compare") {
        const left = state.other?.length ? dataDisplayStats(state).median : (state.values[0] ?? 0);
        const right = state.other?.length
          ? dataDisplayStats({ ...state, values: state.other }).median
          : (state.values[1] ?? state.values[0] ?? 0);
        if (left === right) expect(choice.label).toBe("They are equal");
        else expect(Number(choice.label)).toBe(Math.max(left, right));
      } else {
        const value = dataDisplayAnswer(state);
        const fracMatch = choice.label.trim().match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
        const parsed = fracMatch
          ? Number(fracMatch[1] ?? 0) + Number(fracMatch[2]) / Number(fracMatch[3])
          : Number(choice.label);
        expect(parsed).toBeCloseTo(value);
      }
      break;
    }
    case "pattern": {
      const state = task.state as { view?: string; start: number };
      expect(choice.label).toBe(state.view === "odd_even"
        ? state.start % 2 === 0 ? "even" : "odd"
        : String(patternTerms(state as never, 6)[5]));
      break;
    }
    case "open_line": {
      const state = task.state as {
        focus: string;
        start: number;
        other?: number;
        irrational?: string;
        step: number;
        jumps: number[];
        roundTo?: number;
        comparisonDirection?: "greater" | "less";
        ray?: { direction: "greater" | "less"; closed: boolean };
      };
      if (state.focus === "compare") {
        expect(task.prompt).toContain(state.comparisonDirection ?? "greater");
        const expected = state.start === state.other
          ? "They are equal"
          : String(state.comparisonDirection === "less"
            ? Math.min(state.start, state.other ?? state.start)
            : Math.max(state.start, state.other ?? state.start));
        expect(choice.label).toBe(expected);
        break;
      }
      if (state.focus === "inequality") {
        const symbol = state.ray?.direction === "less"
          ? state.ray.closed ? "≤" : "<"
          : state.ray?.closed ? "≥" : ">";
        expect(choice.label).toBe(`x ${symbol} ${state.start}`);
        break;
      }
      const value = state.focus === "round" && state.roundTo
        ? openLineRound(state.start, state.roundTo)
        : state.focus === "absolute" ? Math.abs(state.start)
          : state.focus === "signed" ? Math.max(state.start, state.other ?? state.start)
            : state.focus === "irrational"
              ? Math.round((state.irrational === "sqrt2_plus" ? Math.sqrt(2) + 1 : Math.sqrt(2)) * 10) / 10
          : openLineLanding(state);
      expect(Number(choice.label)).toBe(value);
      break;
    }
    case "place_value": {
      const state = task.state as { focus: string; places: { power: number; count: number }[]; otherPlaces?: { power: number; count: number }[] };
      if (state.focus === "decimal_compare" || state.focus === "compare") {
        const value = placeValueNumber(state.places);
        const other = placeValueNumber(state.otherPlaces ?? []);
        expect(choice.label).toBe(value === other ? "They are equal" : String(Math.max(value, other)));
        break;
      }
      if (state.focus === "sci_notation") {
        expect(choice.label).toBe(placeValueScientificNotation(state as never));
        break;
      }
      if (state.focus === "repeating_decimal") {
        expect(choice.label).toBe(placeValueRepeatingDecimal(state as never));
        break;
      }
      const value = placeValueNumber(state.places);
      const other = state.otherPlaces ? placeValueNumber(state.otherPlaces) : undefined;
      const result = state.focus === "decimal_compare" || state.focus === "compare" ? Math.max(value, other ?? 0)
        : state.focus === "ten_more" ? value + 10
        : state.focus === "add_regroup" || state.focus === "decimal_add" ? value + (other ?? 0)
          : state.focus === "subtract_regroup" ? value - (other ?? 0)
            : ["multiply_tens", "ten_times", "power_shift"].includes(state.focus) ? value * (other ?? 10)
              : value;
      expect(Number(choice.label)).toBeCloseTo(result);
      break;
    }
    case "tape_diagram":
      expect(Number(choice.label)).toBe(tapeDiagramResult(task.state as never));
      break;
    case "fraction_ops": {
      const state = task.state as { op: string; a: { numerator: number; denominator: number }; b?: { numerator: number; denominator: number } };
      if (state.op === "compare_benchmark") {
        const value = state.a.numerator / state.a.denominator;
        expect(choice.label).toBe(value < 0.5 ? "less than 1/2" : value > 0.5 ? "greater than 1/2" : "equal to 1/2");
      } else if (state.op === "equivalent" && state.b) {
        expect(choice.label).toBe(
          state.a.numerator / state.a.denominator === state.b.numerator / state.b.denominator ? "Yes" : "No",
        );
      } else {
        const result = fractionOperationResult(state as never);
        const expected = state.op === "decimal" || state.op === "tenths_hundredths"
          ? String(Number((result.numerator / result.denominator).toFixed(4)))
          : result.denominator === 1 ? String(result.numerator) : `${result.numerator}/${result.denominator}`;
        expect(choice.label).toBe(expected);
      }
      break;
    }
    case "area_model":
      expect(Number(choice.label)).toBe(areaModelResult(task.state as never));
      break;
  }
}

function expectNoTaskReveal(model: MathSceneModel, task: TaskForTest) {
  const flags = ["showEquation", "showSlope", "showIntercept", "showSolution", "showLanding", "showNumeral", "rightMark", "showResult", "showCounts"];
  for (const state of [task.state, ...task.choices.map((choice) => choice.state)]) {
    if (!state) continue;
    const record = state as Record<string, unknown>;
    expect(flags.some((flag) => record[flag] === true)).toBe(false);
    if (model.kind === "coordinate") {
      expect(((record.points as { label?: boolean }[] | undefined) ?? []).some((point) => point.label === true)).toBe(false);
    }
  }
}

describe("teaching segment generators", () => {
  it("recomputes guided, fresh, and demo results from state for all mapped topics", () => {
    for (const row of MATH_TOPIC_MAP) {
      const spec = topicTeachingSpec(row)!;
      const segment = generateTeachingSegment(spec, { segmentId: `independent:${row.key}` })!;
      const model = segment.model as unknown as {
        kind: MathSceneModel["kind"] | "fraction_area";
        guided: TaskForTest;
        misconception?: {
          fresh: TaskForTest;
          prompt: string;
          feedbackYes: string;
          feedbackNo: string;
          reteach: { caption: string }[];
        };
        beats: { caption: string; state?: unknown }[];
      };
      const mathModel = segment.model as MathSceneModel | { kind: "fraction_area" };
      const tasks = [model.guided, ...(model.misconception ? [model.misconception.fresh] : [])];
      for (const task of tasks) {
        expectEngineCorrectChoice(mathModel, task);
        const state = task.state ?? task.choices[task.correct]?.state ?? {};
        const stateNumbers = taskStateNumbers(state);
        for (const number of promptNumberValues(task.prompt)) {
          expect(stateNumbers.some((value) => Math.abs(Math.abs(value) - Math.abs(number)) < 1e-9),
            `${row.key} prompt number ${number} is absent from task state`).toBe(true);
        }
      }
      const finalAnswer = topicModelAnswer(segment);
      const finalBeat = model.beats.at(-1);
      expect(finalAnswer, `${row.key} must have an engine-derived demo result`).not.toBeNull();
      const demoCopy = model.beats.map((beat) => beat.caption).join(" ");
      if (model.kind === "count_compare" && finalBeat?.caption.includes("pairs form")) {
        const state = finalBeat?.state as { leftCount: number; rightCount: number } | undefined;
        expect(state, `${row.key} final beat must carry both counted groups`).toBeDefined();
        const pairs = countComparePairs({ ...state!, focus: "more_fewer" } as never);
        const leftovers = countCompareLeftover({ ...state!, focus: "more_fewer" } as never);
        expect(finalBeat?.caption).toContain(`${pairs} ${pairs === 1 ? "pair" : "pairs"} form`);
        expect(finalBeat?.caption).toContain(`${leftovers} ${leftovers === 1 ? "counter is" : "counters are"} left over`);
      } else {
        expect(demoCopy, `${row.key} demo must state its engine result`).toContain(finalAnswer!);
      }
      if (mathModel.kind === "fraction_area") {
        const wholes = (finalBeat as { wholes?: { parts: number; shaded: number[] }[] } | undefined)?.wholes ?? [];
        expect(wholes.length, `${row.key} final beat must carry its fraction picture state`).toBeGreaterThan(0);
        const [left, right] = wholes;
        const label = (whole: { parts: number; shaded: number[] }) => fractionLabel(whole as never)!;
        if (left && right) {
          const comparison = left.shaded.length * right.parts - right.shaded.length * left.parts;
          expect(finalAnswer).toBe(comparison === 0
            ? "They show the same amount."
            : `${comparison > 0 ? label(left) : label(right)} is larger.`);
        } else {
          expect(finalAnswer).toBe(`${left!.shaded.length}/${left!.parts}`);
        }
      } else {
        expect(finalBeat?.state, `${row.key} final beat must carry its structured model state`).toBeDefined();
      }
      if (row.key === "HSA-SSE.A.2") {
        const ledgerBeats = model.beats.filter((beat) => beat.id.startsWith("algebra-step-"));
        expect(ledgerBeats).toHaveLength(2);
        expect(ledgerBeats[0]?.caption).toContain("x² − 9");
        expect(ledgerBeats[0]?.caption).not.toMatch(/x²\s*−\s*4²/);
      }
      if (row.key === "HSN-CN.A.2") {
        const misconceptionCopy = [
          model.misconception?.prompt,
          model.misconception?.feedbackYes,
          model.misconception?.feedbackNo,
          ...model.misconception?.reteach.map((beat) => beat.caption) ?? [],
        ].join(" ");
        expect(misconceptionCopy).toContain("i² = 1");
        expect(misconceptionCopy).toContain("(2 + 3i)(1 − i)");
        expect(misconceptionCopy).toContain("not 2 − 3i");
        expect(misconceptionCopy).not.toMatch(/\+\s*-/);
      }
    }
  });

  it("derives the more-fewer pair and leftover captions from both counted groups", () => {
    const row = MATH_TOPIC_MAP.find((topic) => topic.key === "K.CC.C.6")!;
    const spec = topicTeachingSpec(row)!;
    const segment = generateTeachingSegment(spec, { segmentId: "topic-K.CC.C.6" })!;
    expect(segment.model.kind).toBe("count_compare");
    if (segment.model.kind !== "count_compare") return;
    const left = segment.model.beats.find((beat) => beat.id === "touch-once")!;
    const right = segment.model.beats.find((beat) => beat.id === "touch-second-group")!;
    const pairs = segment.model.beats.find((beat) => beat.id === "match-lines")!;
    const leftCount = countCompareCount(left.state as never, "left");
    const rightCount = countCompareCount(right.state as never, "right");
    expect(leftCount).toBe(6);
    expect(rightCount).toBe(4);
    expect(pairs.caption).toContain(`${countComparePairs(pairs.state as never)} pairs`);
    expect(pairs.caption).toContain(`${countCompareLeftover(pairs.state as never)} counters`);
    expect(pairs.caption).toContain("4 pairs");
    expect(pairs.caption).toContain("2 counters");
  });

  it("uses shared engine labels and preserves the old renderer fallback contract", () => {
    expect(numberLineLanding({ start: 0, end: 1, partitions: 4, hops: 3 })).toBe(0.75);
    expect(numberLineLabel({ start: 0, end: 10, partitions: 3, hops: 1 })).toBe("3.3333");
    expect(angleKind(45)).toBe("acute");
    expect(angleKind(90)).toBe("right");
    expect(angleKind(135)).toBe("obtuse");
    expect(angleKind(180)).toBe("straight");
    expect(angleKind(225)).toBe("reflex");
    expect(lineEquationLabel({ points: [[0, 0], [1, 1]] })).toBe("y = x");
    expect(lineEquationLabel({ points: [[0, 0], [1, -1]] })).toBe("y = −x");
    expect(lineEquationLabel({ points: [[0, -1], [1, 1]] })).toBe("y = 2x − 1");
    expect(lineEquationLabel({ points: [[0, 0], [3, 4]] })).toBe("y = 4/3x");
    expect(lineSlope({ points: [[0, -1], [1, 1]] })).toBe(2);
    expect(lineIntercept({ points: [[0, -1], [1, 1]] })).toBe(-1);
    expect(slopeLabel({ points: [[0, 0], [3, 4]] })).toBe("4/3");
    expect(slopeLabel({ points: [[0, 0], [2, -1]] })).toBe("−1/2");
    const levelBalance = { xCount: 1, leftUnits: 3, rightUnits: 8, removedLeft: 3, removedRight: 3 };
    expect(balanceX(levelBalance)).toBe(5);
    expect(balanceTilt(levelBalance)).toBe(0);
    expect(balanceTilt({ ...levelBalance, removedRight: 0 })).toBe(-1);
    expect(bondLabel({ total: 5, left: 3, right: 2 })).toBe("3 + 2 = 5");
    expect(bondLabel({ total: 5, left: 3, right: 1 })).toBeNull();
    expect(arrayLabel({ rows: 3, columns: 4, filledRows: 3 })).toBe("3 × 4 = 12");
    expect(arrayLabel({ rows: 3, columns: 4, filledRows: 2 })).toBeNull();
    const segment = generateTeachingSegment({ kind: "number_line", denominator: 8, scoredNumerator: 3 }, { segmentId: "fallback" })!;
    expect(isRenderableTeachingSegment(segment)).toBe(true);
    expect(isRenderableTeachingSegment(segment, ["fraction_area"])).toBe(false);
  });

  it("rejects invalid guided indexes, strict-state extras, and checkable claim mismatches", () => {
    const numberLine = generateTeachingSegment({ kind: "number_line", denominator: 8, scoredNumerator: 3 }, { segmentId: "schema-line" })!;
    const extraState = structuredClone(numberLine);
    if (extraState.model.kind !== "fraction_area") (extraState.model.beats[0]!.state as Record<string, unknown>).unexpected = true;
    expect(() => teachingSegmentSchema.parse(extraState)).toThrow();
    const count = generateTeachingSegment({
      kind: "count_bond",
      total: 6,
      left: 2,
      right: 4,
      scored: { total: 6, left: 1, right: 5 },
    }, { segmentId: "schema-count" })!;
    const badIndex = structuredClone(count);
    (badIndex.model as MathSceneModel).guided.correct = 99;
    expect(() => teachingSegmentSchema.parse(badIndex)).toThrow();
    const badClaim = structuredClone(count);
    if (badClaim.model.kind !== "fraction_area") badClaim.model.misconception!.claimHolds = true;
    expect(() => teachingSegmentSchema.parse(badClaim)).toThrow();
    const array = generateTeachingSegment({
      kind: "array",
      rows: 3,
      columns: 4,
      scored: { rows: 3, columns: 4 },
    }, { segmentId: "schema-array" })!;
    const badArrayClaim = structuredClone(array);
    if (badArrayClaim.model.kind !== "fraction_area") badArrayClaim.model.misconception!.claimHolds = true;
    expect(() => teachingSegmentSchema.parse(badArrayClaim)).toThrow();
  });

  it.each(specs)("%s generates a schema-valid model and engine-derived labels", (spec) => {
    const segment = generateTeachingSegment(spec, { segmentId: `test-${spec.kind}` });
    expect(segment).not.toBeNull();
    expect(teachingSegmentSchema.parse(segment)).toEqual(segment);
    if (!segment) return;
    if (spec.kind === "fraction_area") {
      expect(segment.model.kind).toBe("fraction_area");
      if (segment.model.kind === "fraction_area") {
        expect(fractionLabel({ parts: 5, weights: [1, 1, 1, 1, 1], shaded: [0, 1] })).toBe("2/5");
        expect(segment.model.beats.map((beat) => beat.id)).toEqual(["whole", "split", "shade", "second-whole", "align"]);
        expect(segment.model.variants.map((variant) => variant.variant)).toEqual(["plain", "train_cargo", "orange", "apple"]);
      }
      return;
    }
    const model = segment.model as MathSceneModel;
    expect(model.beats.length).toBeGreaterThanOrEqual(2);
    expect(model.beats.length).toBeLessThanOrEqual(8);
    expect(model.guided.correct).toBeGreaterThanOrEqual(0);
    expect(model.guided.correct).toBeLessThan(model.guided.choices.length);
    expect(model.misconception?.claimHolds).toBe(false);

    switch (model.kind) {
      case "number_line": {
        expect(model.beats.map((beat) => beat.id)).toEqual(["whole-line", "equal-hops", "hop", "landing"]);
        expect(model.beats[0]?.state.partitions).toBe(1);
        expect(model.beats.find((beat) => beat.id === "hop")?.state.hops).toBeGreaterThanOrEqual(2);
        const guidedState = model.guided.choices[model.guided.correct]?.state as { start: number; end: number; partitions: number; hops: number };
        expect(model.guided.choices).toHaveLength(3);
        expect(model.misconception?.fresh.choices).toHaveLength(3);
        expect(numberLineLabel(guidedState)).toBe(model.guided.choices[model.guided.correct]?.label);
        break;
      }
      case "angle":
        expect(model.beats.map((beat) => beat.id)).toEqual(["ray", "right-angle", "acute-angle", "obtuse-angle"]);
        expect(angleKind((model.guided.choices[model.guided.correct]?.state as { degrees: number }).degrees)).toBe("right");
        expect(model.misconception?.state.rayScale).toBe(0.55);
        expect(model.misconception?.state.overlayScale).toBe(1);
        expect(model.misconception?.reteach[0]?.state.rayScale).toBe(0.55);
        expect(model.misconception?.reteach[0]?.state.overlayScale).toBe(1);
        expect(model.beats[3]?.why).toBe("90° is the benchmark: smaller turns are acute, wider turns are obtuse.");
        expect(model.guided.choices.every((choice) => choice.state?.rightMark === false)).toBe(true);
        expect(model.misconception?.claimHolds).toBe(false);
        break;
      case "balance":
        expect(model.beats.map((beat) => beat.id)).toEqual(["level-scale", "one-side", "both-sides", "solve-x"]);
        expect(balanceTilt(model.guided.choices[model.guided.correct]?.state as never)).toBe(0);
        expect(balanceTilt(model.misconception!.state as never)).not.toBe(0);
        expect(model.guided.choices).toHaveLength(3);
        expect(model.misconception!.fresh.choices).toHaveLength(3);
        expect((model.guided.choices[model.guided.correct]!.state as { leftUnits: number }).leftUnits).toBeGreaterThanOrEqual(2);
        expect((model.misconception!.fresh.choices[model.misconception!.fresh.correct]!.state as { leftUnits: number }).leftUnits).toBeGreaterThanOrEqual(2);
        const pairs = [
          model.beats[0]!.state,
          model.guided.choices[model.guided.correct]!.state!,
          model.misconception!.fresh.choices[model.misconception!.fresh.correct]!.state!,
        ] as { leftUnits: number; rightUnits: number }[];
        expect(new Set(pairs.map((pair) => `${pair.leftUnits},${pair.rightUnits}`)).size).toBe(3);
        expect(pairs.every((pair) => pair.rightUnits - pair.leftUnits >= 2)).toBe(true);
        break;
      case "coordinate": {
        expect(model.beats.map((beat) => beat.id)).toEqual(["grid", "across", "up", "plot-point"]);
        const correctPoint = (model.guided.choices[model.guided.correct]?.state as { points: { x: number; y: number }[] }).points[0];
        const demoPoint = (model.beats[3]?.state as { points: { x: number; y: number }[] }).points[0];
        expect(demoPoint?.x).toBeGreaterThanOrEqual(2);
        expect(demoPoint?.y).toBeGreaterThanOrEqual(2);
        expect((model.beats[3]?.state as { points: { label?: boolean }[] }).points[0]?.label).toBe(true);
        expect(model.guided.choices.every((choice) => choice.state?.points[0]?.label !== true)).toBe(true);
        expect(model.guided.prompt).toContain(`(${correctPoint?.x}, ${correctPoint?.y})`);
        expect(model.misconception?.state.points[0]?.x).toBe(demoPoint?.y);
        expect(model.misconception?.state.points[0]?.y).toBe(demoPoint?.x);
        break;
      }
      case "linear_function": {
        expect(model.beats.map((beat) => beat.id)).toEqual(["plot-points", "rise-run", "slope", "line", "intercept-equation"]);
        expect(model.guided.choices[model.guided.correct]?.label).toBe(slopeLabel(model.guided.state as never));
        expect(model.guided.choices.every((choice) => choice.state === undefined)).toBe(true);
        expect(model.guided.state?.showSlope).toBeUndefined();
        expect(model.guided.state?.showEquation).toBeUndefined();
        expect(model.guided.state?.showIntercept).toBeUndefined();
        expect(model.beats[2]?.state.showSlope).toBe(true);
        expect(model.beats[3]?.state.showSlope).toBeUndefined();
        expect(model.beats[4]?.state.showSlope).toBe(true);
        expect(lineEquationLabel(model.beats[4]!.state as never)).toContain(String(lineIntercept(model.beats[4]!.state as never)));
        expect(model.misconception?.claimHolds).toBe(false);
        break;
      }
      case "count_bond": {
        expect(model.beats.map((beat) => beat.id)).toEqual(["empty-frame", "first-group", "count-on", "bond-equation"]);
        expect(bondLabel(model.guided.choices[model.guided.correct]?.state as never)).not.toBeNull();
        expect(model.guided.choices.every((choice) => choice.state?.showEquation === false)).toBe(true);
        expect(model.guided.choices).toHaveLength(3);
        expect(model.misconception!.fresh.choices).toHaveLength(3);
        for (const task of [model.guided, model.misconception!.fresh]) {
          const state = task.choices[task.correct]!.state!;
          if (state.total >= 3) {
            expect(state.left).toBeGreaterThan(0);
            expect(state.right).toBeGreaterThan(0);
          }
        }
        expect(bondLabel(model.misconception!.state as never)).toBeNull();
        break;
      }
      case "array":
        expect(model.beats.at(-1)?.id).toBe("array-equation");
        expect(arrayLabel(model.guided.choices[model.guided.correct]?.state as never)).not.toBeNull();
        expect(model.guided.choices.every((choice) => choice.state?.showEquation === false)).toBe(true);
        expect(model.guided.choices).toHaveLength(3);
        expect(model.misconception!.fresh.choices).toHaveLength(3);
        expect(model.beats[0]!.state.rows).toBeGreaterThanOrEqual(2);
        expect(model.beats[0]!.state.columns).toBeGreaterThanOrEqual(2);
        expect(model.beats[0]!.state.rows).toBe(3);
        expect(model.beats[0]!.state.columns).toBe(3);
        expect(model.guided.choices.every((choice) =>
          (choice.state?.rows ?? 0) >= 2 && (choice.state?.columns ?? 0) >= 2,
        )).toBe(true);
        expect(model.misconception?.claimHolds).toBe((model.misconception!.state.rows * model.misconception!.state.columns) === (model.misconception!.state.rows + model.misconception!.state.columns));
        break;
    }
  });

  it.each(TOPIC_KINDS)("generates deterministic, checkable %s topic lessons", (kind) => {
    const row = MATH_TOPIC_MAP.find((candidate) => candidate.kind === kind);
    expect(row, `topic row for ${kind}`).toBeDefined();
    const spec = topicTeachingSpec(row!);
    expect(spec).not.toBeNull();
    const segment = generateTeachingSegment(spec!, { segmentId: `topic-kind-${kind}` });
    expect(segment, `generated ${kind} segment`).not.toBeNull();
    if (!segment) return;
    expect(teachingSegmentSchema.parse(segment)).toEqual(segment);
    expect(generateTeachingSegment(spec!, { segmentId: `topic-kind-${kind}` })).toEqual(segment);
    expect(isRenderableTeachingSegment(segment)).toBe(true);
    expect(segment.model.kind).toBe(kind);
    if (segment.model.kind === "fraction_area") throw new Error(`${kind} unexpectedly generated fraction_area`);

    const model = segment.model;
    expect(model.beats.length).toBeGreaterThanOrEqual(3);
    expect(model.beats.length).toBeLessThanOrEqual(5);
    expect(model.beats.some((item) => item.why)).toBe(true);
    expect(model.guided.choices).toHaveLength(3);
    expect(model.guided.hints).toHaveLength(2);
    expect(model.misconception).toBeDefined();
    expect(model.misconception?.fresh.choices).toHaveLength(3);
    expect(model.misconception?.fresh.hints).toHaveLength(2);
    expect(model.misconception?.claimHolds).toBe(false);

    const tasks: TaskForTest[] = [model.guided, model.misconception!.fresh];
    for (const task of tasks) {
      expect(task.correct).toBeGreaterThanOrEqual(0);
      expect(task.correct).toBeLessThan(task.choices.length);
      expectEngineCorrectChoice(model, task);
      expectNoTaskReveal(model, task);
    }
    expect(model.guided.state).not.toEqual(model.misconception!.fresh.state);

    const invalidClaim = structuredClone(segment);
    if (invalidClaim.model.kind !== "fraction_area") invalidClaim.model.misconception!.claimHolds = true;
    expect(() => teachingSegmentSchema.parse(invalidClaim)).toThrow();
  });

  it("uses the place-value engine for scientific and repeating decimal scripts", () => {
    expect(placeValueScientificNotation({
      places: [{ power: 6, count: 3 }, { power: 5, count: 2 }],
    })).toBe("3.2 × 10^6");
    expect(placeValueRepeatingDecimal({
      places: [{ power: 0, count: 2 }],
      otherPlaces: [{ power: 0, count: 3 }],
    })).toBe("0.(6)");

    const repeatingRow = MATH_TOPIC_MAP.find((row) => row.key === "7.NS.A.2d")!;
    const repeatingSpec = topicTeachingSpec(repeatingRow)!;
    const repeating = generateTeachingSegment(repeatingSpec, { segmentId: "repeat-decimal-copy" })!;
    if (repeating.model.kind !== "place_value") throw new Error("expected place_value");
    expect(repeating.model.guided.prompt).toContain("divide 1 by 6");
    expect(repeating.model.guided.choices[repeating.model.guided.correct]?.label).toBe("0.1(6)");
    expect(repeating.model.misconception?.claimHolds).toBe(false);
    expect(repeating.model.misconception?.feedbackYes).toContain("0.(6)");
    expect(repeating.model.misconception?.reteach[0]?.caption).toContain("0.(6)");

    const scientificRow = MATH_TOPIC_MAP.find((row) => row.key === "8.EE.A.3")!;
    const scientific = generateTeachingSegment(topicTeachingSpec(scientificRow)!, { segmentId: "scientific-copy" })!;
    if (scientific.model.kind !== "place_value") throw new Error("expected place_value");
    expect(scientific.model.guided.prompt).toContain("3300000");
    expect(scientific.model.guided.choices[scientific.model.guided.correct]?.label).toBe("3.3 × 10^6");
    expect(scientific.model.misconception?.claimHolds).toBe(false);
    expect(scientific.model.misconception?.feedbackYes).toContain("3.2 × 10^6");
  });

  it("rotates correct choices deterministically and keeps guided/fresh pictures answer-safe", () => {
    const models: MathSceneModel[] = [];
    const add = (segment: ReturnType<typeof generateTeachingSegment> | undefined | null) => {
      if (segment && segment.model.kind !== "fraction_area") models.push(segment.model);
    };
    for (const template of NOVA_BAND_TEMPLATES) {
      const lesson = composeLesson({ template, adaptation: ADAPTATION, mode: "lesson" }).lesson;
      add(lesson.steps.find((step) => step.stage === "learn" && step.kind === "teach")?.teaching);
    }
    for (const template of [...HANDOFF_TEMPLATES, ...ALL_TUTORS_TEMPLATES]) {
      add(template.lesson.steps.find((step) => step.kind === "teach")?.teaching);
    }
    for (let denominator = 2; denominator <= 12; denominator++) {
      for (let scoredNumerator = 1; scoredNumerator <= denominator; scoredNumerator++) {
        add(generateTeachingSegment({ kind: "number_line", denominator, scoredNumerator }, { segmentId: `rotate-line-${denominator}-${scoredNumerator}` }));
      }
    }
    for (let leftUnits = 1; leftUnits <= 9; leftUnits++) {
      for (let rightUnits = leftUnits + 1; rightUnits <= 20; rightUnits++) {
        add(generateTeachingSegment({ kind: "balance", scored: { leftUnits, rightUnits } }, { segmentId: `rotate-balance-${leftUnits}-${rightUnits}` }));
      }
    }
    for (let total = 3; total <= 10; total++) {
      for (let left = 1; left < total; left++) {
        add(generateTeachingSegment({ kind: "count_bond", total, left, right: total - left, scored: { total, left, right: total - left } }, { segmentId: `rotate-bond-${total}-${left}` }));
      }
    }
    for (let rows = 2; rows <= 6; rows++) {
      for (let columns = 2; columns <= 6; columns++) {
        add(generateTeachingSegment({ kind: "array", rows, columns, scored: { rows, columns } }, { segmentId: `rotate-array-${rows}-${columns}` }));
      }
    }
    for (const kind of TOPIC_KINDS) {
      const row = MATH_TOPIC_MAP.find((candidate) => candidate.kind === kind)!;
      const spec = topicTeachingSpec(row);
      if (spec) add(generateTeachingSegment(spec, { segmentId: `rotate-topic-${kind}` }));
    }
    for (const spec of specs) add(generateTeachingSegment(spec, { segmentId: `rotate-${spec.kind}` }));

    const correctPositions: number[] = [];
    for (const model of models) {
      const tasks: TaskForTest[] = [model.guided];
      if (model.misconception?.fresh) tasks.push(model.misconception.fresh);
      for (const task of tasks) {
        correctPositions.push(task.correct);
        expect(task.hints).toHaveLength(2);
        expectEngineCorrectChoice(model, task);
        expectNoTaskReveal(model, task);
      }
    }
    expect(new Set(correctPositions).size).toBeGreaterThan(1);

    const repeated = generateTeachingSegment({ kind: "number_line", denominator: 8, scoredNumerator: 3 }, { segmentId: "stable-rotation" })!;
    const repeatedAgain = generateTeachingSegment({ kind: "number_line", denominator: 8, scoredNumerator: 3 }, { segmentId: "stable-rotation" })!;
    expect(repeated.model.kind === "fraction_area" ? null : repeated.model.guided.correct)
      .toBe(repeatedAgain.model.kind === "fraction_area" ? null : repeatedAgain.model.guided.correct);
  });

  it("perturbs scored-answer collisions and returns null when no safe answer remains", () => {
    const spec: TeachingSpec = { kind: "count_compare", focus: "count_touch", left: 3, right: 2 };
    const baseline = generateTeachingSegment(spec, { segmentId: "avoid-topic-answer" });
    expect(baseline?.model.kind).toBe("count_compare");
    if (!baseline || baseline.model.kind !== "count_compare") return;
    const scoredAnswer = baseline.model.guided.choices[baseline.model.guided.correct]!.label;
    const avoid = new Set([normalizeTeachingAnswerToken(scoredAnswer)]);
    const perturbed = generateTeachingSegment(spec, { segmentId: "avoid-topic-answer", avoid });
    expect(perturbed?.model.kind).toBe("count_compare");
    if (perturbed?.model.kind === "count_compare") {
      expect(normalizeTeachingAnswerToken(perturbed.model.guided.choices[perturbed.model.guided.correct]!.label)).not.toBe(avoid.values().next().value);
    }
    const everySmallAnswer = new Set(Array.from({ length: 101 }, (_, value) => String(value)));
    expect(generateTeachingSegment(spec, { segmentId: "avoid-topic-answer", avoid: everySmallAnswer })).toBeNull();
  });

  it("keeps fraction captions and part prompts noun-ready and uses a safe scored sibling", () => {
    const segment = generateTeachingSegment({
      kind: "fraction_area", numerator: 2, denominator: 5, scoredNumerator: 2,
    }, { segmentId: "safe-fraction" })!;
    expect(segment.model.kind).toBe("fraction_area");
    if (segment.model.kind !== "fraction_area") return;
    expect(segment.model.beats.find((beat) => beat.id === "shade")?.caption).toContain("equal {parts}");
    expect(segment.model.beats.find((beat) => beat.id === "shade")?.caption).toContain("That is");
    expect(segment.model.guided.prompt).toBe("Your turn. This {whole} has 5 equal {parts}. Choose one {part} to show 1/5.");
    expect(segment.model.guided.right).toContain("1/5");
    expect(segment.model.misconception!.fresh.prompt).toContain("equal {parts}. Choose one {part} to show 1/");
    const shadeState = segment.model.beats.find((beat) => beat.id === "shade")!.wholes[0]!;
    expect(shadeState.shaded.length).not.toBe(2);
  });

  it("pluralizes one-count copy across generated math-scene segments", () => {
    const segments: NonNullable<ReturnType<typeof generateTeachingSegment>>[] = [];
    const add = (segment: ReturnType<typeof generateTeachingSegment> | undefined) => {
      if (segment) segments.push(segment);
    };
    for (const spec of specs) add(generateTeachingSegment(spec, { segmentId: `plural-${spec.kind}` }));
    for (const template of NOVA_BAND_TEMPLATES) {
      const lesson = composeLesson({ template, adaptation: ADAPTATION, mode: "lesson" }).lesson;
      add(lesson.steps.find((step) => step.stage === "learn" && step.kind === "teach")?.teaching ?? null);
    }
    for (const template of [...HANDOFF_TEMPLATES, ...ALL_TUTORS_TEMPLATES].filter((item) => item.tutorSlug === "nova")) {
      add(template.lesson.steps.find((step) => step.kind === "teach")?.teaching ?? null);
    }
    for (let denominator = 2; denominator <= 12; denominator++) {
      for (let numerator = 1; numerator <= denominator; numerator++) {
        add(generateTeachingSegment({ kind: "number_line", denominator, scoredNumerator: numerator }, { segmentId: `plural-line-${denominator}-${numerator}` }));
      }
    }
    for (let total = 2; total <= 10; total++) {
      for (let left = 0; left <= total; left++) {
        add(generateTeachingSegment({
          kind: "count_bond", total, left, right: total - left,
          scored: { total, left, right: total - left },
        }, { segmentId: `plural-bond-${total}-${left}` }));
      }
    }
    for (let rows = 2; rows <= 6; rows++) {
      for (let columns = 2; columns <= 6; columns++) {
        add(generateTeachingSegment({ kind: "array", rows, columns, scored: { rows, columns } }, { segmentId: `plural-array-${rows}-${columns}` }));
      }
    }
    for (const segment of segments) expectNoUnpluralizedOnes(segment);
  });

  it("prefers safe number-line neighbors and avoids zero distractors when possible", () => {
    const model = modelFor({ kind: "number_line", denominator: 4, scoredNumerator: 3 });
    expect(model?.kind).toBe("number_line");
    if (!model || model.kind !== "number_line") return;
    for (const task of [model.guided, model.misconception!.fresh]) {
      const states = task.choices.map((choice) => choice.state as { hops: number });
      const target = states[task.correct]!.hops;
      const distractors = states.filter((_, index) => index !== task.correct).map((state) => state.hops);
      expect(distractors).not.toContain(0);
      const safeNeighbors = [target - 1, target + 1].filter((value) => value >= 0 && value <= 4 && value !== 3);
      if (safeNeighbors.length > 0) expect(distractors.some((value) => safeNeighbors.includes(value))).toBe(true);
    }
  });

  it("keeps number-line demo, guided, and fresh landings away from the scored answer", () => {
    const zeroLine = generateTeachingSegment({ kind: "number_line", denominator: 4, scoredNumerator: 0 }, { segmentId: "zero-line" });
    expect(zeroLine?.model.kind).toBe("number_line");
    for (let denominator = 2; denominator <= 12; denominator++) {
      for (let numerator = 1; numerator <= denominator; numerator++) {
        const model = modelFor({ kind: "number_line", denominator, scoredNumerator: numerator });
        if (!model || model.kind !== "number_line") continue;
        expect(model.beats[0]?.state.partitions).toBe(1);
        expect(model.beats.find((beat) => beat.id === "hop")?.state.hops).toBeGreaterThanOrEqual(2);
        const landings = [
          ...model.beats.map((beat) => beat.state.hops),
          model.guided.state?.hops,
          ...model.guided.choices.map((choice) => (choice.state as { hops: number } | undefined)?.hops),
          model.misconception?.fresh.state?.hops,
          ...(model.misconception?.fresh.choices.map((choice) => (choice.state as { hops: number } | undefined)?.hops) ?? []),
        ];
        expect(landings.filter((value) => value !== undefined)).not.toContain(numerator);
      }
    }
  });

  it("uses the matching frame name for count-bond totals", () => {
    const five = generateTeachingSegment({
      kind: "count_bond", total: 5, left: 4, right: 1,
      scored: { total: 5, left: 4, right: 1 },
    }, { segmentId: "five-frame-caption" });
    const ten = generateTeachingSegment({
      kind: "count_bond", total: 6, left: 2, right: 4,
      scored: { total: 6, left: 2, right: 4 },
    }, { segmentId: "ten-frame-caption" });
    expect(five?.model.kind).toBe("count_bond");
    expect(ten?.model.kind).toBe("count_bond");
    if (five?.model.kind === "count_bond") expect(five.model.beats[0]?.caption).toBe("The five-frame will hold 5 counters.");
    if (ten?.model.kind === "count_bond") expect(ten.model.beats[0]?.caption).toBe("The ten-frame will hold 6 counters.");
  });

  it("keeps balance demos away from the scored solution across the supported sweep", () => {
    for (let leftUnits = 1; leftUnits <= 9; leftUnits++) {
      for (let rightUnits = leftUnits + 1; rightUnits <= 20; rightUnits++) {
        const model = modelFor({ kind: "balance", scored: { leftUnits, rightUnits } });
        if (!model || model.kind !== "balance") continue;
        const scoredX = rightUnits - leftUnits;
        const demo = model.beats[0]!.state;
        expect(demo.rightUnits - demo.leftUnits).not.toBe(scoredX);
        const taskStates = [
          ...model.guided.choices.map((choice) => choice.state),
          ...model.misconception!.fresh.choices.map((choice) => choice.state),
        ].filter(Boolean) as { leftUnits: number; rightUnits: number }[];
        expect(taskStates.some((state) => state.rightUnits - state.leftUnits === scoredX)).toBe(false);
        expect(model.guided.choices).toHaveLength(3);
      }
    }
  });

  it("keeps every generated linear-function point and intercept inside the renderer grid", () => {
    const models: Extract<MathSceneModel, { kind: "linear_function" }>[] = [];
    const add = (model: MathSceneModel | null | undefined) => {
      if (model?.kind === "linear_function") models.push(model);
    };
    for (const spec of specs) {
      if (spec.kind === "linear_function") add(modelFor(spec));
    }
    for (const template of NOVA_BAND_TEMPLATES) {
      const lesson = composeLesson({ template, adaptation: ADAPTATION, mode: "lesson" }).lesson;
      add(lesson.steps.find((step) => step.stage === "learn" && step.kind === "teach")?.teaching?.model);
    }
    const scoredLines: [[number, number], [number, number]][] = [
      [[-1, 1], [1, 2]],
      [[-2, 0], [0, 4]],
      [[0, 0], [2, -4]],
      [[0, -1], [2, 5]],
      [[-2, 1], [0, 4]],
    ];
    for (const points of scoredLines) {
      const segment = generateTeachingSegment(
        { kind: "linear_function", points, scoredPoints: points },
        { segmentId: `linear-grid-${points[0][0]}-${points[0][1]}` },
      );
      expect(segment).not.toBeNull();
      add(segment?.model ?? null);
    }
    expect(models.length).toBeGreaterThan(0);
    expect([2, -2, 3, 0.5]).toContain(lineSlope(models[0]!.beats[0]!.state as never));
    for (const model of models) {
      const states = [
        ...model.beats.map((beat) => beat.state),
        model.guided.state,
        model.misconception?.state,
        model.misconception?.fresh.state,
        ...(model.misconception?.reteach.map((beat) => beat.state) ?? []),
      ];
      for (const state of states) {
        if (!state) continue;
        for (const [x, y] of state.points) {
          expect(x).toBeGreaterThanOrEqual(-4);
          expect(x).toBeLessThanOrEqual(4);
          expect(y).toBeGreaterThanOrEqual(-4);
          expect(y).toBeLessThanOrEqual(4);
        }
        expect(lineIntercept(state)).toBeGreaterThanOrEqual(-4);
        expect(lineIntercept(state)).toBeLessThanOrEqual(4);
      }
    }
  });

  it("keeps angle, coordinate, line, bond and array generated states away from scored answers", () => {
    expect(generateTeachingSegment({ kind: "angle", scoredTarget: 0 }, { segmentId: "zero-angle" })?.model.kind).toBe("angle");
    for (let scoredTarget = 0; scoredTarget <= 360; scoredTarget++) {
      const model = generateTeachingSegment(
        { kind: "angle", scoredTarget },
        { segmentId: `angle-${scoredTarget}`, avoid: new Set([String(scoredTarget)]) },
      )?.model;
      if (!model || model.kind !== "angle" || scoredTarget === 90) continue;
      const states = [
        ...model.guided.choices.map((choice) => choice.state),
        ...model.misconception!.fresh.choices.map((choice) => choice.state),
      ];
      expect(states.map((state) => state?.degrees)).not.toContain(scoredTarget);
    }
    const coordinate = modelFor({ kind: "coordinate", point: { x: 5, y: 6 }, scoredPoint: { x: 2, y: 3 }, givenPoints: [{ x: 1, y: 2 }] });
    if (coordinate?.kind === "coordinate") {
      const states = [
        ...coordinate.beats.map((beat) => beat.state),
        ...coordinate.guided.choices.map((choice) => choice.state),
        ...coordinate.misconception!.fresh.choices.map((choice) => choice.state),
      ];
      expect(states.flatMap((state) => state?.points ?? []).map(({ x, y }) => `${x},${y}`)).not.toContain("2,3");
    }
    const line = modelFor({ kind: "linear_function", points: [[0, 1], [2, 4]], scoredPoints: [[-1, 1], [1, 2]] });
    if (line?.kind === "linear_function") {
      const scoredSlope = 0.5;
      const scoredIntercept = 1.5;
      const states = [
        ...line.beats.map((beat) => beat.state),
        ...line.guided.choices.map((choice) => choice.state),
        ...line.misconception!.fresh.choices.map((choice) => choice.state),
      ];
      for (const state of states) {
        if (!state) continue;
        expect(lineSlope(state as never)).not.toBe(scoredSlope);
        expect(lineIntercept(state as never)).not.toBe(scoredIntercept);
      }
    }
    for (let total = 2; total <= 10; total++) {
      for (let scoredLeft = 0; scoredLeft <= total; scoredLeft++) {
        const bond = modelFor({
          kind: "count_bond",
          total,
          left: scoredLeft,
          right: total - scoredLeft,
          scored: { total, left: scoredLeft, right: total - scoredLeft },
        });
        if (bond?.kind !== "count_bond") continue;
        const states = [
          ...bond.beats.map((beat) => beat.state),
          ...bond.guided.choices.map((choice) => choice.state),
          ...bond.misconception!.fresh.choices.map((choice) => choice.state),
        ];
        expect(states.some((state) =>
          state?.total === total &&
          ((state.left === scoredLeft && state.right === total - scoredLeft) ||
            (state.left === total - scoredLeft && state.right === scoredLeft)),
        )).toBe(false);
      }
    }
    const bondWithSeparateDemo = modelFor({
      kind: "count_bond",
      total: 6,
      left: 2,
      right: 4,
      scored: { total: 6, left: 1, right: 5 },
    });
    if (bondWithSeparateDemo?.kind === "count_bond") {
      const states = [
        ...bondWithSeparateDemo.beats.map((beat) => beat.state),
        ...bondWithSeparateDemo.guided.choices.map((choice) => choice.state),
        ...bondWithSeparateDemo.misconception!.fresh.choices.map((choice) => choice.state),
      ];
      expect(states.some((state) => state?.total === 6 && (
        (state.left === 1 && state.right === 5) || (state.left === 5 && state.right === 1)
      ))).toBe(false);
    }
    for (let rows = 1; rows <= 10; rows++) {
      for (let columns = 1; columns <= 10; columns++) {
        const array = modelFor({ kind: "array", rows, columns, scored: { rows, columns } });
        if (array?.kind !== "array") continue;
        const states = [
          ...array.beats.map((beat) => beat.state),
          ...array.guided.choices.map((choice) => choice.state),
          ...array.misconception!.fresh.choices.map((choice) => choice.state),
        ];
        expect(states.some((state) => state !== undefined && (
          (state.rows === rows && state.columns === columns) ||
          state.rows * state.columns === rows * columns
        ))).toBe(false);
      }
    }
  });
});

describe("Nova teaching derivation", () => {
  it.each([
    ["nova.fractions-number-line.v1", "number_line"],
    ["nova.right-angles.v1", "angle"],
    ["nova.balance-equations.v1", "balance"],
    ["nova.coordinate-plane.v1", "coordinate"],
    ["nova.linear-functions.v1", "linear_function"],
  ])("composes %s with a safe %s demonstration or fails closed on collisions", (templateId, kind) => {
    const template = NOVA_BAND_TEMPLATES.find((item) => item.id === templateId)!;
    const composed = composeLesson({ template, adaptation: ADAPTATION, mode: "lesson" }).lesson;
    const teaching = composed.steps.find((step) => step.stage === "learn" && step.kind === "teach")?.teaching;
    const teachStep = template.lesson.steps.find((step) => step.stage === "learn" && step.kind === "teach")!;
    const spec = deriveTeachingSpec(template.lesson);
    const expected = spec
      ? generateTeachingSegment(spec, {
        segmentId: `${template.id}#${teachStep.id}/auto`.slice(0, 80),
        avoid: scoredAnswerTokens(template.lesson),
      })
      : null;
    expect(teaching).toEqual(expected ?? undefined);
    if (teaching) expect(teaching.model.kind).toBe(kind);
  });

  it("derives a single-bar fraction, a novaMath array, and no data safely", () => {
    const base = NOVA_TEMPLATES[0]!.lesson;
    const teach = base.steps.find((step) => step.stage === "learn" && step.kind === "teach")!;
    const bars = { ...base, steps: [{ ...teach, visual: { type: "bars" as const, bars: [{ den: 5, fill: 2, label: "2/5" }] } }] } as Lesson;
    expect(deriveTeachingSpec(bars)).toEqual({ kind: "fraction_area", numerator: 2, denominator: 5 });
    const compareBars = {
      ...base,
      steps: [{
        ...teach,
        visual: {
          type: "bars" as const,
          bars: [{ den: 4, fill: 3, label: "3/4" }, { den: 4, fill: 2, label: "2/4" }],
        },
      }],
    } as Lesson;
    expect(deriveTeachingSpec(compareBars)).toEqual({
      kind: "fraction_area", numerator: 3, denominator: 4, compareTo: { numerator: 1, denominator: 2 },
    });
    const laterBars = {
      ...base,
      steps: [
        { ...teach, visual: undefined },
        { ...teach, id: "later-teach", visual: { type: "bars" as const, bars: [{ den: 5, fill: 2, label: "2/5" }] } },
      ],
    } as Lesson;
    expect(deriveTeachingSpec(laterBars)).toEqual({ kind: "fraction_area", numerator: 2, denominator: 5 });
    const numberLineBars = {
      ...base,
      steps: [{
        ...teach,
        visual: {
          type: "bars" as const,
          bars: [{ den: 4, fill: 3, label: "3/4" }],
          numberline: { fromLabel: "0", toLabel: "1", points: [{ at: 0.75, label: "3/4" }] },
        },
      }],
    } as Lesson;
    expect(deriveTeachingSpec(numberLineBars)).toEqual({ kind: "number_line", denominator: 4, scoredNumerator: 3 });
    const array = { ...base, steps: [{
      ...teach,
      stage: "practice",
      scene: { bandActivity: { kind: "novaMath", density: "g35", model: { tool: "array", view: "multiply", rows: 3, columns: 4, remainder: 0 } } },
    }] } as unknown as Lesson;
    expect(deriveTeachingSpec(array)).toMatchObject({ kind: "array", rows: 3, columns: 4 });
    const noData = { ...base, steps: [{ ...teach, visual: undefined, scene: undefined }] };
    expect(deriveTeachingSpec(noData)).toBeNull();
  });

  it("derives only supported Nova math-scene source shapes", () => {
    const base = NOVA_TEMPLATES[0]!.lesson;
    const teach = base.steps.find((step) => step.stage === "learn" && step.kind === "teach")!;
    const fromScene = (bandActivity: Record<string, unknown>, answer?: Record<string, unknown>) => ({
      ...base,
      steps: [{ ...teach, stage: "practice", scene: { bandActivity, answer } }],
    } as unknown as Lesson);
    expect(deriveTeachingSpec(fromScene({ kind: "fracline", denominator: 8, numerator: 3 }))).toEqual({
      kind: "number_line", denominator: 8, scoredNumerator: 3,
    });
    expect(deriveTeachingSpec(fromScene({ kind: "angle", start: 0 }, { kind: "range", target: 90 }))).toEqual({
      kind: "angle", scoredTarget: 90,
    });
    expect(deriveTeachingSpec(fromScene({ kind: "balance", leftUnits: 3, rightUnits: 9 }))).toEqual({
      kind: "balance", scored: { leftUnits: 3, rightUnits: 9 },
    });
    expect(deriveTeachingSpec(fromScene({
      kind: "coordplot", given: [[1, 1], [2, 1], [1, 2]], missing: [2, 2],
    }))).toMatchObject({ kind: "coordinate", scoredPoint: { x: 2, y: 2 } });
    expect(deriveTeachingSpec(fromScene({ kind: "funcgraph", points: [[0, 0], [2, 4]] }))).toMatchObject({
      kind: "linear_function", scoredPoints: [[0, 0], [2, 4]],
    });
    expect(deriveTeachingSpec(fromScene({ kind: "novaMath", density: "g35", model: { tool: "count", view: "ten-frame", quantity: 5 } }))).toMatchObject({ kind: "count_bond", total: 5 });
    expect(deriveTeachingSpec(fromScene({ kind: "novaMath", density: "g35", model: { tool: "bond", total: 6 } }))).toMatchObject({ kind: "count_bond", total: 6 });
    expect(deriveTeachingSpec(fromScene({ kind: "novaMath", density: "g35", model: { tool: "array", view: "multiply", rows: 3, columns: 4, remainder: 0 } }))).toMatchObject({ kind: "array", rows: 3, columns: 4 });
    expect(deriveTeachingSpec(fromScene({ kind: "novaMath", density: "g35", model: { tool: "line", view: "track", start: 0, end: 1, step: 0.25, from: 0.5 } }))).toEqual({
      kind: "number_line", denominator: 4, scoredNumerator: 2,
    });
    const fractionSpec = deriveTeachingSpec(fromScene({
      kind: "novaMath", density: "g35",
      model: { tool: "fraction", view: "area", numerator: 50, denominator: 100, secondNumerator: 0, secondDenominator: 1 },
    }));
    expect(fractionSpec).toEqual({
      kind: "fraction_area", numerator: 1, denominator: 2, scoredNumerator: 1,
    });
    if (fractionSpec?.kind === "fraction_area") {
      const fractionDemo = generateTeachingSegment(fractionSpec, { segmentId: "nova-math-fraction-no-leak" });
      expect(fractionDemo?.model.kind).toBe("fraction_area");
      if (fractionDemo?.model.kind === "fraction_area") {
        expect(fractionDemo.model.beats.find((beat) => beat.id === "shade")?.wholes[0]?.shaded.length).not.toBe(fractionSpec.scoredNumerator);
        expect(fractionDemo.model.beats.find((beat) => beat.id === "shade")?.wholes[0]?.parts).toBe(fractionSpec.denominator);
      }
    }
    expect(deriveTeachingSpec(fromScene({
      kind: "mathlab", model: { mode: "function", family: "linear", points: [[0, 0], [2, 4]] }, calculator: "not-allowed", precision: 0,
    }))).toMatchObject({ kind: "linear_function" });
    expect(deriveTeachingSpec(fromScene({
      kind: "mathlab", model: { mode: "equation", leftCoefficient: 1, leftConstant: 3, rightCoefficient: 0, rightConstant: 9 }, calculator: "not-allowed", precision: 0,
    }))).toEqual({ kind: "balance", scored: { leftUnits: 3, rightUnits: 9 } });
    expect(deriveTeachingSpec(fromScene({ kind: "novaMath", density: "g35", model: { tool: "shape", view: "coordinate", rows: 2, columns: 2, given: [] } }))).toBeNull();
    expect(deriveTeachingSpec(fromScene({
      kind: "mathlab", model: { mode: "ratio", first: 2, second: 3 }, calculator: "not-allowed", precision: 0,
    }))).toBeNull();
  });

  it("does not attach to non-Nova lessons or mutate authored teaching", () => {
    const source = NOVA_TEMPLATES.find((template) => template.id === "nova.comparing-fractions.v1")!;
    const originalN4 = structuredClone(source.lesson.steps.find((step) => step.id === "n4")?.teaching);
    const composed = composeLesson({ template: source, adaptation: ADAPTATION, mode: "lesson" }).lesson;
    expect(composed.steps.find((step) => step.id === "n4")?.teaching).toEqual(originalN4);
    const sage = getAllTemplates().find((template) => template.tutorSlug === "sage")!;
    expect(attachTeachingSegments(sage.lesson, { tutorSlug: "sage", templateId: sage.id })).toBe(sage.lesson);
  });

  it("does not attach a second teaching model to the compiled Nova unit-fractions program", () => {
    const source = getAllTemplates().find((template) => template.id === "nova.unit-fractions.v1")!;
    expect(source.lesson.teaching?.programId).toBe("nova.unit-fractions");
    expect(source.lesson.steps.some((step) => step.teachingModel?.mode === "demonstration")).toBe(true);
    expect(attachTeachingSegments(source.lesson, { tutorSlug: "nova", templateId: source.id })).toBe(source.lesson);
    expect(source.lesson.steps.every((step) => !step.teaching || Boolean(step.teachingModel))).toBe(true);
  });

  it("does not attach a teaching segment to a compiled step with a worked model", () => {
    const source = getAllTemplates().find((template) => template.id === "nova.unit-fractions.v1")!;
    const modelStepId = source.lesson.steps.find((step) => step.teachingModel)?.id;
    expect(modelStepId).toBeTruthy();
    const lesson = { ...source.lesson, teaching: undefined };
    const attached = attachTeachingSegments(lesson, { tutorSlug: "nova", templateId: source.id });
    expect(attached.steps.find((step) => step.id === modelStepId)?.teaching).toBeUndefined();
  });

  it("resolves generated Nova lessons from graphSkillIds during shared composition", () => {
    const source = NOVA_TEMPLATES[0]!;
    const lesson = {
      ...source.lesson,
      steps: source.lesson.steps.map((step) => ({ ...step, visual: undefined, scene: undefined, teaching: undefined })),
    };
    const template = {
      ...source,
      id: "gen-topic-map-fraction.v1",
      skillCode: "",
      graphSkillIds: ["ccss-math.4.NF.B.3a"],
      lesson,
    };
    const row = resolveMathTopic(template.graphSkillIds);
    expect(row?.kind).toBe("fraction_ops");
    expect(topicTeachingSpec(row!)?.kind).toBe("fraction_ops");
    const composed = composeLesson({ template, adaptation: ADAPTATION, mode: "lesson" }).lesson;
    expect(composed.steps.find((step) => step.kind === "teach")?.teaching?.model.kind).toBe("fraction_ops");
  });

  it("collects only scored answers and structured targets for answer avoidance", () => {
    const base = NOVA_TEMPLATES[0]!.lesson;
    const scoredBase = base.steps.find((step) => step.kind === "mcq")!;
    const scored = {
      ...scoredBase,
      id: "scored-answer",
      stage: "practice",
      kind: "mcq",
      choices: [{ t: "3/4", correct: true }, { t: "2/3", correct: false }],
      scene: { answer: { target: "3/4", expected: 12, correct: "3/4" } },
    };
    const lesson = {
      ...base,
      steps: [
        { ...scored, id: "learn-answer", stage: "learn", choices: [{ t: "learn-only", correct: true }] },
        { ...scored, id: "teach-answer", kind: "teach", choices: [{ t: "teach-only", correct: true }] },
        { ...scored, id: "n4~reteach-answer", choices: [{ t: "reteach-only", correct: true }] },
        scored,
      ],
    } as unknown as Lesson;
    const tokens = scoredAnswerTokens(lesson);
    expect(tokens).toContain("3/4");
    expect(tokens).toContain("12");
    expect(tokens).not.toContain("learn-only");
    expect(tokens).not.toContain("teach-only");
    expect(tokens).not.toContain("reteach-only");
    expect(tokens).not.toContain("2/3");
  });

  it("perturbs a scored collision when composing a generated Nova lesson from its topic map", () => {
    const row = MATH_TOPIC_MAP.find((candidate) => candidate.kind === "fraction_ops" && candidate.spec.op === "add");
    expect(row).toBeDefined();
    const spec = topicTeachingSpec(row!);
    expect(spec?.kind).toBe("fraction_ops");
    if (spec?.kind !== "fraction_ops") return;

    const templateId = "gen-topic-collision.v1";
    const source = NOVA_TEMPLATES[0]!;
    const steps = source.lesson.steps.map((step) => ({ ...step, visual: undefined, scene: undefined, teaching: undefined }));
    const teachStep = steps.find((step) => step.stage === "learn" && step.kind === "teach")!;
    const segmentId = `${templateId}#${teachStep.id}/auto`.slice(0, 80);
    const baseline = generateTeachingSegment(spec, { segmentId });
    expect(baseline?.model.kind).toBe("fraction_ops");
    if (!baseline || baseline.model.kind !== "fraction_ops") return;
    const collidedLabel = baseline.model.guided.choices[baseline.model.guided.correct]!.label;
    const scoredBase = source.lesson.steps.find((step) => step.kind === "mcq")!;
    steps.push({
      ...scoredBase,
      id: "scored-fraction-operation",
      stage: "practice",
      kind: "mcq",
      choices: [{ t: collidedLabel, correct: true }, { t: "not the result", correct: false }],
      visual: undefined,
      teaching: undefined,
    } as typeof steps[number]);
    expect(scoredAnswerTokens({ ...source.lesson, steps }).has(normalizeTeachingAnswerToken(collidedLabel))).toBe(true);
    const template = {
      ...source,
      id: templateId,
      skillCode: "",
      graphSkillIds: [`ccss-math.${row!.key}`],
      lesson: { ...source.lesson, steps },
    };
    const composed = composeLesson({ template, adaptation: ADAPTATION, mode: "lesson" }).lesson;
    const attached = composed.steps.find((step) => step.id === teachStep.id)?.teaching;
    expect(attached?.model.kind).toBe("fraction_ops");
    if (attached?.model.kind === "fraction_ops") {
      const replacement = attached.model.guided.choices[attached.model.guided.correct]!.label;
      expect(normalizeTeachingAnswerToken(replacement)).not.toBe(normalizeTeachingAnswerToken(collidedLabel));
    }
  });

  it("skips reteach and adaptive teach steps when attaching a generated segment", () => {
    const base = NOVA_TEMPLATES[0]!.lesson;
    const teach = base.steps.find((step) => step.stage === "learn" && step.kind === "teach")!;
    const bars = { type: "bars" as const, bars: [{ den: 5, fill: 2, label: "2/5" }] };
    const lesson = {
      ...base,
      steps: [
        { ...teach, id: "n3~reteach-teach", teaching: undefined, visual: undefined },
        { ...teach, id: "n3~a2-explain", teaching: undefined, visual: undefined },
        { ...teach, id: "n3", teaching: undefined, visual: bars },
      ],
    } as Lesson;
    const attached = attachTeachingSegments(lesson, { tutorSlug: "nova", templateId: "nova.synthetic.v1" });
    expect(attached.steps[0]?.teaching).toBeUndefined();
    expect(attached.steps[1]?.teaching).toBeUndefined();
    expect(attached.steps[2]?.teaching?.segmentId).toBe("nova.synthetic.v1#n3/auto");
  });

  it("adds the explicit Make 5 segment and keeps all Nova templates schema-valid", () => {
    const handoff = HANDOFF_TEMPLATES.find((template) => template.id === "nova.stage-handoff.v1")!;
    const makeFive = handoff.lesson.steps.find((step) => step.stage === "learn" && step.kind === "teach")!;
    expect(makeFive.teaching?.model.kind).toBe("count_bond");
    if (makeFive.teaching?.model.kind === "count_bond") {
      const states = [
        ...makeFive.teaching.model.beats.map((beat) => beat.state),
        ...makeFive.teaching.model.guided.choices.map((choice) => choice.state),
        ...makeFive.teaching.model.misconception!.fresh.choices.map((choice) => choice.state),
      ];
      expect(states.some((state) => state?.total === 5 && (
        (state.left === 4 && state.right === 1) || (state.left === 1 && state.right === 4)
      ))).toBe(false);
    }
    for (const template of getAllTemplates().filter((item) => item.tutorSlug === "nova")) {
      const composed = composeLesson({ template, adaptation: ADAPTATION, mode: "lesson" }).lesson;
      expect(() => lessonSchema.parse(composed)).not.toThrow();
      const automatic = composed.steps.find((step) => step.teaching?.segmentId.endsWith("/auto"));
      const spec = deriveTeachingSpec(template.lesson);
      if (!automatic?.teaching || !spec || automatic.teaching.model.kind === "fraction_area") continue;
      const model = automatic.teaching.model as MathSceneModel;
      if (spec.kind === "number_line" && model.kind === "number_line") {
        const landings = [...model.beats.map((beat) => beat.state.hops), ...model.guided.choices.map((choice) => (choice.state as { hops: number } | undefined)?.hops)];
        expect(landings).not.toContain(spec.scoredNumerator);
      } else if (spec.kind === "angle" && model.kind === "angle" && spec.scoredTarget !== 90) {
        expect([...model.beats.map((beat) => beat.state.degrees), ...model.guided.choices.map((choice) => (choice.state as { degrees: number } | undefined)?.degrees)]).not.toContain(spec.scoredTarget);
      } else if (spec.kind === "balance" && model.kind === "balance") {
        const states = [...model.beats.map((beat) => beat.state), ...model.guided.choices.map((choice) => choice.state), model.misconception?.fresh.state].filter(Boolean) as { leftUnits: number; rightUnits: number }[];
        expect(states.some((state) => state.leftUnits === spec.scored.leftUnits && state.rightUnits === spec.scored.rightUnits)).toBe(false);
        expect(states.map((state) => state.rightUnits - state.leftUnits)).not.toContain(spec.scored.rightUnits - spec.scored.leftUnits);
      } else if (spec.kind === "coordinate" && model.kind === "coordinate") {
        const states = [...model.beats.map((beat) => beat.state), ...model.guided.choices.map((choice) => choice.state), ...model.misconception!.fresh.choices.map((choice) => choice.state)];
        const points = states.flatMap((state) => (state as { points: { x: number; y: number }[] } | undefined)?.points ?? []);
        expect(points).not.toContainEqual(spec.scoredPoint);
        expect(points).not.toContainEqual(spec.point);
        for (const given of spec.givenPoints ?? []) expect(points).not.toContainEqual(given);
      } else if (spec.kind === "linear_function" && model.kind === "linear_function") {
        const states = [...model.beats.map((beat) => beat.state), ...model.guided.choices.map((choice) => choice.state), ...model.misconception!.fresh.choices.map((choice) => choice.state)].filter(Boolean);
        for (const state of states) {
          expect(lineSlope(state as never)).not.toBe((spec.scoredPoints[1][1] - spec.scoredPoints[0][1]) / (spec.scoredPoints[1][0] - spec.scoredPoints[0][0]));
          expect(lineIntercept(state as never)).not.toBe(spec.scoredPoints[0][1] - ((spec.scoredPoints[1][1] - spec.scoredPoints[0][1]) / (spec.scoredPoints[1][0] - spec.scoredPoints[0][0])) * spec.scoredPoints[0][0]);
        }
      } else if (spec.kind === "count_bond" && model.kind === "count_bond") {
        const states = [...model.beats.map((beat) => beat.state), ...model.guided.choices.map((choice) => choice.state), ...model.misconception!.fresh.choices.map((choice) => choice.state)];
        expect(states.some((state) => state?.total === spec.scored.total && state.left === spec.scored.left && state.right === spec.scored.right)).toBe(false);
      } else if (spec.kind === "array" && model.kind === "array") {
        const states = [...model.beats.map((beat) => beat.state), ...model.guided.choices.map((choice) => choice.state), ...model.misconception!.fresh.choices.map((choice) => choice.state)] as ({ rows: number; columns: number } | undefined)[];
        expect(states.some((state) => state?.rows === spec.scored.rows && state.columns === spec.scored.columns)).toBe(false);
      }
    }
    const allTutors = ALL_TUTORS_TEMPLATES.find((template) => template.id === "nova.all-tutors.v1")!;
    const allTutorsTeaching = allTutors.lesson.steps.find((step) => step.kind === "teach")?.teaching;
    expect(allTutorsTeaching?.model.kind).toBe("count_bond");
    if (allTutorsTeaching?.model.kind === "count_bond") {
      expect(allTutorsTeaching.model.beats[0]?.state.total).toBe(5);
      const states = [
        ...allTutorsTeaching.model.beats.map((beat) => beat.state),
        ...allTutorsTeaching.model.guided.choices.map((choice) => choice.state),
        ...allTutorsTeaching.model.misconception!.fresh.choices.map((choice) => choice.state),
      ];
      expect(states.some((state) => state?.total === 5 && (
        (state.left === 3 && state.right === 2) || (state.left === 2 && state.right === 3)
      ))).toBe(false);
    }
  });
});
