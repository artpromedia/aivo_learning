import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { countCompareLeftover, countComparePairs, isRenderableTeachingSegment } from "../src/teaching-segment.js";
import { generateTeachingSegment } from "../src/teaching-generators.js";
import { MATH_TOPIC_MAP, resolveMathTopic, topicTeachingSpec } from "../src/math-topic-map.js";

function copyFrom(segment: NonNullable<ReturnType<typeof generateTeachingSegment>>): string[] {
  const model = segment.model as unknown as {
    beats: { caption: string; why?: string }[];
    guided: { prompt: string; right: string; hints: string[]; choices?: { label: string }[] };
    misconception?: {
      prompt: string; feedbackYes: string; feedbackNo: string;
      reteach: { caption: string; why?: string }[];
      fresh: { prompt: string; right: string; hints: string[]; choices?: { label: string }[] };
    };
  };
  return [
    ...model.beats.flatMap((beat) => [beat.caption, beat.why ?? ""]),
    model.guided.prompt, model.guided.right, ...model.guided.hints, ...(model.guided.choices ?? []).map((choice) => choice.label),
    ...(model.misconception ? [
      model.misconception.prompt, model.misconception.feedbackYes, model.misconception.feedbackNo,
      ...model.misconception.reteach.flatMap((beat) => [beat.caption, beat.why ?? ""]),
      model.misconception.fresh.prompt, model.misconception.fresh.right, ...model.misconception.fresh.hints,
      ...(model.misconception.fresh.choices ?? []).map((choice) => choice.label),
    ] : []),
  ];
}

function numericTokens(value: string): string[] {
  return value.match(/[-−]?\d+(?:\.\d+)?(?:\/\d+)?/g)?.map((token) => token.replace("−", "-")) ?? [];
}

function stateNumbers(value: unknown): number[] {
  if (typeof value === "number" && Number.isFinite(value)) return [value];
  if (Array.isArray(value)) return value.flatMap(stateNumbers);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const placeValue = (places: unknown) => Array.isArray(places)
      ? places.reduce((sum, place) => {
        const entry = place as { power?: number; count?: number };
        return sum + Number(entry.count ?? 0) * 10 ** Number(entry.power ?? 0);
      }, 0)
      : null;
    const fractionValue = typeof record.numerator === "number" && typeof record.denominator === "number" && record.denominator !== 0
      ? record.numerator / record.denominator
      : null;
    const partValue = typeof record.numerator === "number" && typeof record.parts === "number" && record.parts !== 0
      ? record.numerator / record.parts
      : null;
    const unitValue = typeof record.unitNumerator === "number" && typeof record.unitDenominator === "number" && record.unitDenominator !== 0
      ? record.unitNumerator / record.unitDenominator
      : null;
    const shadedValue = typeof record.parts === "number" && record.parts > 0 && Array.isArray(record.shaded)
      ? record.shaded.length / record.parts
      : null;
    const treeProbabilities = record.view === "tree" && typeof record.a === "number" && typeof record.b === "number" &&
      typeof record.second === "number" && record.a !== 0 && record.second !== 0
      ? [record.b / record.a, 1 / record.second]
      : [];
    const rationalExponent = record.focus === "rational_exponent" && typeof record.b === "number" &&
      typeof record.c === "number" && record.c !== 0
      ? [record.b / record.c]
      : [];
    const rationalDivide = record.focus === "rational_divide" && typeof record.a === "number" &&
      typeof record.b === "number" && record.b !== 0
      ? [record.a / record.b]
      : [];
    return [
      ...Object.values(record).flatMap(stateNumbers),
      ...[placeValue(record.places), placeValue(record.otherPlaces)].filter((number): number is number => number !== null),
      ...(fractionValue !== null ? [fractionValue] : []),
      ...(partValue !== null ? [partValue] : []),
      ...(unitValue !== null ? [unitValue] : []),
      ...(shadedValue !== null ? [shadedValue] : []),
      ...treeProbabilities,
      ...rationalExponent,
      ...rationalDivide,
      ...(record.focus === "ten_more" || record.focus === "ten_times" ? [10] : []),
    ];
  }
  return [];
}

function promptNumbers(token: string): number[] {
  if (!token.includes("/")) return [Number(token)];
  const [numerator, denominator] = token.split("/").map(Number);
  return denominator ? [numerator! / denominator] : [];
}

function spokenNumberTokens(value: string): string[] {
  const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  return words.flatMap((word, number) => new RegExp(`\\b${word}\\b`, "i").test(value) ? [String(number)] : []);
}

function numericChoiceValue(value: string): number | null {
  const match = /^\s*[-−]?\d+(?:\.\d+)?(?:\/\d+)?(?:\s+[a-z]+)?\s*$/i.exec(value);
  if (!match) return null;
  const number = match[0].trim().split(/\s+/)[0]!.replace("−", "-");
  if (number.includes("/")) {
    const [numerator, denominator] = number.split("/").map(Number);
    return denominator ? numerator! / denominator : null;
  }
  const result = Number(number);
  return Number.isFinite(result) ? result : null;
}

const PENDING_KINDS = new Set<string>();

describe("math topic map coverage", () => {
  it("resolves every universe entry and generates every Nova math topic model", () => {
    const universe = JSON.parse(readFileSync(fileURLToPath(new URL("../../skill-graphs/data/k12-universe/math.json", import.meta.url)), "utf8")) as {
      entries: { id: string; status?: string }[];
    };
    expect(universe.entries).toHaveLength(549);
    let passing = 0;
    let pending = 0;
    for (const entry of universe.entries) {
      const row = resolveMathTopic([entry.id]);
      expect(row, `universe ID ${entry.id}`).toBeDefined();
      const codeRow = MATH_TOPIC_MAP.find((candidate) => candidate.universeId.toLowerCase() === entry.id.toLowerCase());
      expect(codeRow, `mapped universe ID ${entry.id}`).toBe(row);
      if (!row!.key.toLowerCase().startsWith("u.math.")) {
        expect(resolveMathTopic([`ccss-math.${row!.key}`]), `CCSS ID for ${row!.key}`).toBe(row);
      }
      const spec = topicTeachingSpec(row!);
      expect(spec, `topic spec for ${row!.key}`).not.toBeNull();
      const generated = generateTeachingSegment(spec!, { segmentId: `coverage:${row!.key}` });
      expect(generated, `generated segment for ${row!.key}`).not.toBeNull();
      expect(isRenderableTeachingSegment(generated), `renderable segment for ${row!.key}`).toBe(true);
      const copy = copyFrom(generated!);
      const learnerCopy = copy.join("\n");
      const modelWhys = generated!.model as unknown as {
        beats: { why?: string }[];
        misconception?: { reteach: { why?: string }[] };
      };
      const whys = [
        ...modelWhys.beats.map((beat) => beat.why ?? ""),
        ...(modelWhys.misconception?.reteach.map((beat) => beat.why ?? "") ?? []),
      ];
      for (const why of whys) {
        expect(why, `${row!.key} why must be an explanation, not feedback`).not.toMatch(/^\s*(?:right|no)\b/i);
      }
      expect(learnerCopy, row!.key).not.toMatch(/the model gives|result of|\bundefined\b|\bNaN\b/i);
      expect(learnerCopy, row!.key).not.toMatch(/\(\s*s\s*\)/i);
      expect(learnerCopy, row!.key).not.toMatch(/\+\s*[-−]|[-−]\s*-/);
      for (const [, numerator, denominator] of learnerCopy.matchAll(/\b(\d+)\/(\d+)\b/g)) {
        expect(Number(numerator), `${row!.key} has a numerator above 1000`).toBeLessThanOrEqual(1000);
        expect(Number(denominator), `${row!.key} has a denominator above 1000`).toBeLessThanOrEqual(1000);
      }
      const rowSpec = row!.spec as unknown as Record<string, unknown>;
      const ids = ["focus", "op", "tool", "view"]
        .map((field) => rowSpec[field])
        .filter((value): value is string => typeof value === "string");
      for (const id of ids) {
        const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (id.includes("_")) {
          expect(learnerCopy, `${row!.key} exposes identifier ${id}`).not.toMatch(new RegExp(`\\b${escaped}\\b`, "i"));
        }
        expect(learnerCopy, `${row!.key} exposes ${id} as a label`).not.toMatch(new RegExp(`\\b${escaped}\\s*:`, "i"));
        expect(learnerCopy, `${row!.key} says result of ${id}`).not.toMatch(new RegExp(`\\bresult of\\s+${escaped}\\b`, "i"));
      }
      expect(learnerCopy, `${row!.key} exposes a camelCase identifier`).not.toMatch(/\b[a-z]+[A-Z][a-zA-Z0-9]*\b/);
      const model = generated!.model as unknown as {
        guided: { prompt: string; right: string; correct: number; choices?: { label: string }[]; state?: Record<string, unknown> };
        misconception?: { fresh: { prompt: string; right: string; correct: number; choices?: { label: string }[]; state?: Record<string, unknown> } };
        beats: { id: string; caption: string; state?: Record<string, unknown> }[];
      };
      const tasks = [model.guided, ...(model.misconception ? [model.misconception.fresh] : [])];
      const hasNegativeSpec = /:\s*-\d/.test(JSON.stringify(spec));
      const focus = typeof rowSpec.focus === "string" ? rowSpec.focus : "";
      const hints = [...model.guided.hints, ...(model.misconception?.fresh.hints ?? [])].join(" ");
      for (const task of tasks) {
        expect(task.state, `${row!.key} task must carry structured problem state`).toBeDefined();
        const taskState = task.state ?? {};
        if (taskState.tool === "clock") {
          const [, hourText, minuteText] = /(\d{1,2}):(\d{2})/.exec(task.prompt) ?? [];
          const minutes = Number(taskState.value);
          const hour = Math.floor(minutes / 60) % 12 || 12;
          expect(Number(hourText), `${row!.key} clock hour must derive from state`).toBe(hour);
          expect(Number(minuteText), `${row!.key} clock minute must derive from state`).toBe(minutes % 60);
        } else {
          const values = stateNumbers(taskState);
          for (const token of numericTokens(task.prompt)) {
            for (const value of promptNumbers(token)) {
              expect(values.some((candidate) => Math.abs(Math.abs(candidate) - Math.abs(value)) < 1e-9),
                `${row!.key} prompt number ${value} is absent from task state`).toBe(true);
            }
          }
        }
      }
      if (row!.kind === "area_model" && rowSpec.view === "perimeter") {
        expect(hints, `${row!.key} has area vocabulary in perimeter hints`).not.toMatch(/\barea\b|rows and columns/i);
      }
      if (row!.kind === "area_model" && rowSpec.view !== "perimeter") {
        expect(hints, `${row!.key} has perimeter vocabulary outside perimeter hints`).not.toMatch(/\bperimeter\b/i);
      }
      if (row!.kind === "data_display" && focus === "center") {
        expect(hints, `${row!.key} has spread vocabulary in center hints`).not.toMatch(/\b(?:range|IQR|interquartile)\b/i);
      }
      if (row!.kind === "data_display" && focus === "spread") {
        expect(hints, `${row!.key} has center vocabulary in spread hints`).not.toMatch(/\b(?:mean|median|mode)\b/i);
      }
      const signedFocus = (spec!.kind === "open_line" && ["signed", "signed_add", "signed_multiply"].includes(focus))
        || spec!.kind === "vector_plane"
        || spec!.kind === "function_family" && focus === "perpendicular";
      for (const task of tasks) {
        const labels = (task.choices ?? []).map((choice) => choice.label.trim());
      expect(labels, `${row!.key} must have three answer choices`).toHaveLength(3);
        expect(labels.some((label) => / [+−-] 1$/.test(label)), `${row!.key} has arithmetic-noise choices`).toBe(false);
        expect(new Set(labels.map((label) => label.toLowerCase())).size, `${row!.key} has duplicate choices`).toBe(labels.length);
        const selected = task.choices?.[task.correct]?.label;
        if (task.choices?.length && Number.isInteger(task.correct) && selected && numericTokens(selected).length) {
          for (const number of numericTokens(selected)) {
            expect([...numericTokens(task.right), ...spokenNumberTokens(task.right)], `${row!.key} right text must state ${number}`).toContain(number);
          }
        } else if (task.choices?.length && Number.isInteger(task.correct) && selected) {
          expect(task.right.toLowerCase(), `${row!.key} right text must state the correct label`).toContain(selected?.toLowerCase());
        }
        if (!hasNegativeSpec && !signedFocus) {
          expect(labels.some((label) => /^\s*[-−]\d/.test(label)), `${row!.key} has a negative distractor`).toBe(false);
        }
        const correctValue = selected ? numericChoiceValue(selected) : null;
        const choiceValues = labels.map(numericChoiceValue);
        if (correctValue !== null && Math.abs(correctValue) > 0 && choiceValues.every((value) => value !== null)) {
          for (const value of choiceValues) {
            if (value === correctValue) continue;
            const ratio = Math.abs(value! / correctValue);
            expect(ratio, `${row!.key} distractor ${value} is too far from ${correctValue}`).toBeGreaterThanOrEqual(0.1);
            expect(ratio, `${row!.key} distractor ${value} is too far from ${correctValue}`).toBeLessThanOrEqual(10);
          }
        }
        const numericCompare = ["compare", "decimal_compare"].includes(focus)
          || row!.kind === "measurement" && rowSpec.tool === "compare_length";
        if (numericCompare) {
          expect(labels, `${row!.key} compare choices need an equality option`).toContain("They are equal");
          const comparedValues = labels.flatMap(numericTokens);
          if (["place_value", "open_line", "measurement", "data_display"].includes(row!.kind)) {
            const operands = numericTokens(task.prompt);
            const expectedOperands = operands.slice(0, 2);
            const actualOperands = comparedValues.map(String);
            expect(new Set(actualOperands), `${row!.key} compare choices must be exactly the operands`).toEqual(new Set(expectedOperands));
            const expected = new Set([...expectedOperands, "they are equal"].map((label) => label.toLowerCase()));
            const normalizedLabels = labels.map((label) => label.toLowerCase() === "they are equal"
              ? "they are equal"
              : numericTokens(label)[0] ?? label.toLowerCase());
            expect(new Set(normalizedLabels), `${row!.key} compare choices must be the two operands and equality`).toEqual(expected);
          }
          if (row!.kind === "function_family") {
            const state = task.state as { family?: string; a: number; b: number; c: number; second?: number; degree?: number };
            const x = state.degree ?? 2;
            const outputs = state.family === "quadratic"
              ? [state.a * (x - state.b) ** 2 + state.c, (state.second ?? 0) * x]
              : [state.a * x + state.b, state.c * x + (state.second ?? 0)];
            for (const output of outputs) {
              expect(comparedValues, `${row!.key} choices must include compared output ${output}`).toContain(String(output));
            }
            expect(new Set(labels.map((label) => label.toLowerCase())), `${row!.key} compare choices must be the two outputs and equality`).toEqual(
              new Set([String(outputs[0]), String(outputs[1]), "They are equal"].map((label) => label.toLowerCase())),
            );
          }
        }
        if (row!.kind === "count_compare" && task === model.guided) {
          const demo = model.beats.find((beat) => beat.id === "match-lines")?.state as
            { leftCount: number; rightCount: number } | undefined;
          if (focus === "more_fewer" && demo) {
            const demoCopy = model.beats.map((beat) => beat.caption).join(" ");
            const engineState = { ...demo, focus: "more_fewer" } as never;
            expect(demoCopy).toContain(`${countComparePairs(engineState)} pairs form`);
            expect(demoCopy).toContain(`${countCompareLeftover(engineState)} ${countCompareLeftover(engineState) === 1 ? "counter is" : "counters are"} left over`);
            expect(demoCopy).toMatch(/second group/i);
          }
        }
      }
      const highPrecisionAllowed = ["decimal_add", "decimal_compare", "repeating_decimal"].includes(focus);
      if (!highPrecisionAllowed) expect(learnerCopy, `${row!.key} has more than two decimal places`).not.toMatch(/\d+\.\d{3,}/);
        expect(learnerCopy, `${row!.key} has a singular unit after a plural amount`).not.toMatch(/\b(?:[2-9]\d*|0)(?:\.\d+)?[ \t]+(?:cent|centimeter|meter|inch|cup|block|counter|hop|row|one(?!-)|pair|minute|dime|penny|quarter|dollar)\b/i);
      expect(learnerCopy, `${row!.key} has ungrammatical count words`).not.toMatch(/\b1 (?:hops|counters|ones|rows)\b/i);
      for (const task of tasks) {
        const roundTo = Number(task.state?.roundTo);
        if (Number.isFinite(roundTo) && roundTo > 0) {
          for (const choice of task.choices ?? []) {
            const value = Number(choice.label);
            if (Number.isFinite(value)) {
              expect(Math.abs(value / roundTo - Math.round(value / roundTo)), `${row!.key}: ${choice.label} is not a multiple of ${roundTo}`).toBeLessThan(1e-9);
            }
          }
        }
      }
      const numericKind = row!.kind !== "shape_attributes" && !(row!.kind === "pattern" && rowSpec.view === "repeat");
      const guidedPrompt = model.guided.prompt;
      const freshPrompt = model.misconception?.fresh.prompt ?? "";
      if (numericKind) {
        expect(guidedPrompt, `${row!.key} guided prompt needs the numbers`).toMatch(/\d/);
        expect(freshPrompt, `${row!.key} fresh prompt needs the numbers`).toMatch(/\d/);
        const guidedNumbers = numericTokens(guidedPrompt).join(",");
        const freshNumbers = numericTokens(freshPrompt).join(",");
        const demoNumbers = numericTokens(model.beats.map((beat) => beat.caption).join(" ")).join(",");
        expect(freshNumbers, `${row!.key} reuses guided numbers`).not.toBe(guidedNumbers);
        expect(freshNumbers, `${row!.key} reuses demo numbers`).not.toBe(demoNumbers);
      }
      if (row!.kind === "unit_circle") {
        const degrees = [
          ...model.beats.map((beat) => Number(beat.state?.degree)),
          Number(model.guided.state?.degree),
          Number(model.misconception?.fresh.state?.degree),
        ].filter(Number.isFinite);
        for (const degree of degrees) {
          expect(degree % 30 === 0 || degree % 45 === 0, `${row!.key} uses non-special angle ${degree}`).toBe(true);
        }
      }
      if (row!.key === "8.G.A.3") {
        for (const task of tasks) {
          const state = task.state as unknown as { scale: number; points: [number, number][]; imagePoints: [number, number][] };
          expect(task.prompt).toContain(`dilation by ${state.scale}`);
          expect(state.imagePoints).toEqual(state.points.map(([x, y]) => [x * state.scale, y * state.scale]));
        }
      }
      if (row!.kind === "right_triangle" && focus === "trig_ratio") {
        for (const task of tasks) {
          const correct = task.choices?.[task.correct]?.label ?? "";
          expect(correct, `${row!.key} should use an exact trigonometric form`).toMatch(/^(?:\d+\/\d+|\d*√\d+\/\d+)$/);
        }
      }
      if (row!.kind === "function_family" && focus === "growth") {
        for (const task of tasks) {
          const state = task.state as unknown as { a: number; second: number; degree: number };
          expect([3, 4], `${row!.key} must use three or four growth steps`).toContain(state.degree);
          expect(task.prompt).not.toMatch(/step\(s\)/i);
          const answer = state.a * state.second ** state.degree;
          const additive = state.a + (state.second - 1) * state.degree;
          const nearbyMultiplier = state.a * (state.second + 1) ** state.degree;
          const labels = (task.choices ?? []).map((choice) => Number(choice.label));
          expect(labels).toContain(Number(answer.toFixed(2)));
          expect(labels).toContain(Number(additive.toFixed(2)));
          expect(labels).toContain(Number(nearbyMultiplier.toFixed(2)));
        }
      }
      if (row!.key === "7.SP.C.8b") {
        expect(learnerCopy).toContain("5/6");
        expect(learnerCopy).not.toContain("0.83");
      }
      passing++;
    }
    expect(passing + pending).toBe(universe.entries.length);
    expect(PENDING_KINDS.size).toBe(0);
    expect(pending).toBe(0);
    expect(passing).toBe(549);
    console.info(`Math topic coverage: ${passing} passing; ${pending} pending batch-two topics.`);
  });
});
