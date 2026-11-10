import { describe, expect, it } from "vitest";
import {
  MATH_TOPIC_MAP,
  NOVA_PROPOSED_TOPICS,
  generateTeachingSegment,
  proposedTopicTeachingSpec,
  sceneGeometryForState,
  topicTeachingSpec,
  teachingSegmentSchema,
} from "../src/index.js";
import type { MathSceneModel } from "../src/teaching-segment.js";
import { formatCoefficientTerm, formatExactRatio, formatMathExpression, formatMathTextExpression, formatRatioCoefficientTerm } from "../src/teaching-math-format.js";

const topics = [
  ...MATH_TOPIC_MAP.map((row) => ({ id: row.key, kind: row.kind, spec: topicTeachingSpec(row) })),
  ...NOVA_PROPOSED_TOPICS.map((topic) => ({ id: topic.id, kind: topic.kind, spec: proposedTopicTeachingSpec(topic) })),
].filter((topic): topic is typeof topic & { spec: NonNullable<typeof topic.spec> } => topic.spec !== null);
const sceneKinds = new Set([
  "ratio_table", "expression", "function_family", "probability", "transformation",
  "solid_figure", "circle_measure", "right_triangle", "proof_steps", "unit_circle",
  "vector_plane", "matrix_grid", "rate_of_change", "logic_graph", "finance_ledger",
]);

function overlaps(a: { left: number; right: number; top: number; bottom: number }, b: { left: number; right: number; top: number; bottom: number }) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function rateFunction(state: Record<string, unknown>, x: number) {
  const values = state.values as number[];
  if (state.view === "definite" || state.view === "antiderivative" || (state.view === "derivative_rule" && state.rule !== "chain")) {
    return (values[0] ?? 0) * x * x + (values[1] ?? 0) * x + (values[2] ?? 0);
  }
  return (values[0] ?? 0) * x ** 3 + (values[1] ?? 0) * x * x + (values[2] ?? 0) * x;
}

function familyFunction(state: Record<string, unknown>, x: number) {
  const a = Number(state.a ?? 1), b = Number(state.b ?? 0), c = Number(state.c ?? 0);
  const base = Number(state.second ?? 2);
  if (state.focus === "system") return a * x + c;
  if (state.focus === "compare") return state.family === "quadratic" ? a * (x - b) ** 2 + c : a * x + b;
  if (state.family === "quadratic") return a * (x - b) ** 2 + c;
  if (state.family === "absolute") return a * Math.abs(x - b) + c;
  if (state.family === "exponential") return a * base ** (x - b) + c;
  if (state.family === "logarithmic") return a * Math.log(Math.max(1, x - b)) / Math.log(Math.max(2, base)) + c;
  if (state.family === "sine") return a * Math.sin(Number(state.second ?? 1) * x * Math.PI / 180) + c;
  if (state.family === "cubic") return a * (x - b) ** 3 + c;
  if (state.family === "sqrt") return Math.sqrt(Math.max(0, x));
  return a * (x - b) + c;
}

describe("platform-neutral lesson scene geometry", () => {
  it("formats signed coefficients consistently for numeric and fractional terms", () => {
    expect(formatCoefficientTerm(1, "x")).toBe("x");
    expect(formatCoefficientTerm(-1, "y")).toBe("−y");
    expect(formatMathExpression([{ coefficient: 1, variable: "x" }, { coefficient: -1, variable: "y" }])).toBe("x − y");
    expect(formatMathTextExpression([{ coefficient: "1/3", variable: "x", exponent: 3 }, { coefficient: "−1/2", variable: "x" }])).toBe("1/3x³ − 1/2x");
  });

  it("keeps ratio values exact when their decimal expansion repeats or needs more than three places", () => {
    expect(formatExactRatio(2, 3)).toBe("2/3");
    expect(formatExactRatio(0.5, 0.3)).toBe("5/3");
    expect(formatExactRatio(1, 8)).toBe("0.125");
    expect(formatExactRatio(1, 16)).toBe("0.0625");
    expect(formatRatioCoefficientTerm(2, 3, "x")).toBe("2/3x");
    expect(formatRatioCoefficientTerm(2, 5, "x")).toBe("0.4x");
  });

  it("generates state-bound geometry for every canonical map row and proposed topic", () => {
    expect(topics.length).toBeGreaterThanOrEqual(563);
    for (const topic of topics) {
      if (!sceneKinds.has(topic.kind)) continue;
      const segment = generateTeachingSegment(topic.spec, { segmentId: `scene-geometry-${topic.id}` });
      expect(segment, topic.id).not.toBeNull();
      expect(teachingSegmentSchema.safeParse(segment).success, topic.id).toBe(true);
      if (!segment || segment.model.kind === "fraction_area") throw new Error(`Missing scene model for ${topic.id}`);
      const model = segment.model as MathSceneModel;
      for (const beat of model.beats) {
        const state = beat.state as unknown as Record<string, unknown>;
        const geometry = sceneGeometryForState(model.kind, state);
        expect(geometry.shapes.length, `${topic.id}/${state.focus}: shapes`).toBeGreaterThan(0);
        const textBoxes = [
          ...geometry.labels.map((label) => ({ id: label.id, bounds: label.bounds })),
          ...geometry.ticks.map((tick) => ({ id: `tick-${tick.axis}-${tick.value}`, bounds: tick.bounds })),
        ];
        for (const textBox of textBoxes) {
          expect(textBox.bounds.left, `${topic.id}/${textBox.id} left`).toBeGreaterThanOrEqual(0);
          expect(textBox.bounds.right, `${topic.id}/${textBox.id} right`).toBeLessThanOrEqual(320);
          expect(textBox.bounds.top, `${topic.id}/${textBox.id} top`).toBeGreaterThanOrEqual(0);
          expect(textBox.bounds.bottom, `${topic.id}/${textBox.id} bottom`).toBeLessThanOrEqual(180);
        }
        for (let i = 0; i < textBoxes.length; i++) {
          for (let j = i + 1; j < textBoxes.length; j++) {
            expect(overlaps(textBoxes[i]!.bounds, textBoxes[j]!.bounds), `${topic.id}: ${textBoxes[i]!.id} overlaps ${textBoxes[j]!.id}`).toBe(false);
          }
        }
      }
      const first = model.beats[0]!.state as unknown as Record<string, unknown>;
      expect(first.showAnswer, topic.id).not.toBe(true);
      const guarded = sceneGeometryForState(model.kind, { ...first, answer: "UNREVEALED_SECRET" });
      expect(JSON.stringify(guarded.labels)).not.toContain("UNREVEALED_SECRET");
    }
  });

  it("keeps derivative rows equal to prompt terms across generator seeds", () => {
    let cases = 0;
    for (const topic of topics.filter((item) => item.kind === "rate_of_change")) {
      for (let seed = 0; seed < 12; seed += 1) {
        const segment = generateTeachingSegment(topic.spec, { segmentId: `derivative-property-${topic.id}-${seed}` });
        if (!segment || segment.model.kind === "fraction_area") continue;
        const model = segment.model as MathSceneModel;
        for (const beat of model.beats) {
          const state = beat.state as unknown as Record<string, unknown>;
          if (state.focus !== "derivative_rule" || state.rule === "chain") continue;
          const values = state.values as number[];
          const source = formatMathExpression([
            { coefficient: values[0] ?? 0, variable: "x", exponent: 2 },
            { coefficient: values[1] ?? 0, variable: "x" },
            { coefficient: values[2] ?? 0 },
          ]);
          expect(model.guided.prompt, topic.id).toContain(source);
          const expectedRows = values.slice(0, 3).map((coefficient, index) => ({ coefficient, index })).filter(({ coefficient }) => coefficient !== 0).map(({ coefficient, index }) => {
            const exponent = 2 - index;
            const term = formatCoefficientTerm(coefficient, exponent ? "x" : "", exponent);
            const derivative = exponent
              ? formatCoefficientTerm(coefficient * exponent, exponent > 1 ? "x" : "", exponent - 1)
              : "0";
            return `${term} → ${derivative}`;
          });
          const geometry = sceneGeometryForState(model.kind, state);
          expect(geometry.shapes.some(({ id }) => id.startsWith("grid-") || id === "x-axis" || id === "y-axis")).toBe(false);
          expect(geometry.ticks).toHaveLength(0);
          const rows = geometry.labels
            .filter((item) => item.id.startsWith("derivative-row-"))
            .map((item) => item.text);
          expect(rows, topic.id).toEqual(expectedRows);
          cases += 1;
        }
      }
    }
    expect(cases).toBeGreaterThan(0);
  });

  it("renders tree fractions from prompt counts and never highlights empty table cells", () => {
    const tree = sceneGeometryForState("probability", { focus: "tree", a: 2, b: 1, second: 3 });
    expect(tree.labels.find((item) => item.id === "p-a")?.text).toBe("A 1/2");
    expect(tree.labels.find((item) => item.id === "p-not-a")?.text).toBe("not A 1/2");
    expect(tree.labels.find((item) => item.id === "p-b1")?.text).toBe("B 1/3");
    expect(tree.labels.find((item) => item.id === "p-not-b1")?.text).toBe("not B 2/3");
    const table = sceneGeometryForState("probability", { focus: "two_way", tableCounts: [3, 2, null, null] });
    expect(table.labels.some((item) => item.id === "row-1")).toBe(false);
    for (const label of table.labels.filter((item) => item.text === "—")) {
      const shape = table.shapes.find((item) => item.id === `table-${label.id.split("-")[1]}-${label.id.split("-")[2]}`);
      expect(shape?.fill).not.toBe("#dbeafe");
    }
    const generatedTree = topics.filter((topic) => topic.kind === "probability").map((topic) => {
      const segment = generateTeachingSegment(topic.spec, { segmentId: `tree-prompt-${topic.id}` });
      if (!segment || segment.model.kind === "fraction_area") return null;
      const model = segment.model as MathSceneModel;
      const beat = model.beats.find((item) => {
        const state = item.state as unknown as Record<string, unknown>;
        return state.view === "tree" || state.focus === "tree";
      });
      return beat ? { model, state: model.guided.state as unknown as Record<string, unknown> } : null;
    }).find((item) => item !== null);
    expect(generatedTree).not.toBeNull();
    const state = generatedTree!.state;
    const prompt = generatedTree!.model.guided.prompt;
    expect(state.view).toBe("tree");
    expect(prompt).toContain(`${state.b}/${state.a}`);
    expect(prompt).toContain(`1/${state.second}`);
    const generatedLabels = sceneGeometryForState("probability", state).labels;
    expect(generatedLabels.find((item) => item.id === "p-a")?.text).toBe(`A ${state.b}/${state.a}`);
    expect(generatedLabels.find((item) => item.id === "p-b1")?.text).toBe(`B 1/${state.second}`);
  });

  it("labels every prism net face with dimensions proportional to the prism", () => {
    const geometry = sceneGeometryForState("solid_figure", { focus: "net", values: [3, 2, 4] });
    const faces = geometry.shapes.filter((shape) => shape.type === "rect" && shape.role === "net-face");
    const expected = [[3, 4], [2, 4], [2, 4], [3, 4], [3, 2], [3, 2]];
    expect(faces).toHaveLength(expected.length);
    const scale = faces[0]!.type === "rect" ? faces[0]!.width / expected[0]![0]! : 0;
    faces.forEach((face, index) => {
      if (face.type !== "rect") return;
      expect(face.width / face.height).toBeCloseTo(expected[index]![0]! / expected[index]![1]!);
      expect(face.width / scale).toBeCloseTo(expected[index]![0]!);
      expect(face.height / scale).toBeCloseTo(expected[index]![1]!);
    });
    expect(geometry.labels.filter((item) => item.id.endsWith("-dimensions")).map((item) => item.text)).toEqual([
      "3 × 4", "2 × 4", "2 × 4", "3 × 4", "3 × 2", "3 × 2",
    ]);
  });

  it("keeps transformation and triangle-scene label boxes separate", () => {
    const states = [
      ...topics.filter((topic) => topic.kind === "transformation" || topic.kind === "proof_steps")
        .flatMap((topic) => {
          const segment = generateTeachingSegment(topic.spec, { segmentId: `label-overlap-${topic.id}` });
          if (!segment || segment.model.kind === "fraction_area") return [];
          return segment.model.beats.map((beat) => ({ kind: segment.model.kind, state: beat.state as unknown as Record<string, unknown> }));
        }),
      { kind: "transformation", state: { focus: "reflect", points: [[-3, 1], [-1, 3], [1, 1]], imagePoints: [[3, 1], [1, 3], [-1, 1]] } },
      { kind: "proof_steps", state: { focus: "triangle_sum", a: 53, b: 62, c: 65, proofSteps: [] } },
    ];
    for (const item of states) {
      const geometry = sceneGeometryForState(item.kind, item.state);
      for (let i = 0; i < geometry.labels.length; i += 1) {
        for (let j = i + 1; j < geometry.labels.length; j += 1) {
          expect(overlaps(geometry.labels[i]!.bounds, geometry.labels[j]!.bounds), `${item.kind}: ${geometry.labels[i]!.id}/${geometry.labels[j]!.id}`).toBe(false);
        }
      }
    }
  });

  it("copy-lints the generated math-topic and proposal dump", () => {
    const forbidden = [/(?<![\d.])1x\b/i, /-1x\b/i, /−1x\b/i, /(?<![\d.])1y\b/i, /-1y\b/i, /−1y\b/i, /\+\s+[−-]/, /[−-]\s+[−-]/, /(?<![\w.])1\(/, /x¹(?![⁰¹²³⁴⁵⁶⁷⁸⁹])/];
    const algebraicVariable = /\b\d*[xy]\b/i;
    // Numeric prompts in these scenes still need x/y notation for coordinates, inequalities, graph rules, or equations; unit-circle identity explanations use x/y for the point's coordinates.
    const variableNotationContexts = new Set([
      "coordinate/default",
      "open_line/inequality",
      "ratio_table/proportional_graph",
      "linear_function/default",
      "function_family/key_features",
      "data_display/fit",
      "unit_circle/coordinates",
      "unit_circle/identity",
      "circle_measure/equation",
    ]);
    const strings = (value: unknown): string[] => typeof value === "string"
      ? [value]
      : Array.isArray(value)
        ? value.flatMap(strings)
        : value && typeof value === "object"
          ? Object.values(value).flatMap(strings)
          : [];
    const states = (value: unknown): Record<string, unknown>[] => {
      if (Array.isArray(value)) return value.flatMap(states);
      if (!value || typeof value !== "object") return [];
      return Object.entries(value).flatMap(([key, child]) => [
        ...(key === "state" && child && typeof child === "object" && !Array.isArray(child) ? [child as Record<string, unknown>] : []),
        ...states(child),
      ]);
    };
    expect(MATH_TOPIC_MAP).toHaveLength(550);
    expect(NOVA_PROPOSED_TOPICS).toHaveLength(14);
    expect(topics).toHaveLength(564);
    for (const topic of topics) {
      const segment = generateTeachingSegment(topic.spec, { segmentId: `copy-lint-${topic.id}` });
      if (!segment) continue;
      const copies = [
        ...strings(segment.model),
        ...(segment.model.kind === "fraction_area" ? [] : states(segment.model).flatMap((state) =>
          sceneGeometryForState(segment.model.kind, state).labels.map((label) => label.text))),
      ];
      for (const text of copies) {
        for (const pattern of forbidden) expect(text, `${topic.id}: ${text}`).not.toMatch(pattern);
      }
      const topicFocus = String((topic.spec as { focus?: unknown }).focus ?? "");
      if (!["decimal_add", "decimal_compare", "repeating_decimal"].includes(topicFocus)) {
        for (const text of copies) {
          expect(text, `${topic.id} has a three-place decimal outside an explicit decimal focus: ${text}`)
            .not.toMatch(/\d+\.\d{3,}/);
        }
      }
      if (topic.id === "6.RP.A.3a") {
        expect(copies.join("\n")).toContain("2/3x");
        expect(copies.join("\n")).not.toContain("0.667");
      }
      if (segment.model.kind === "fraction_area") continue;
      const model = segment.model;
      const guidedState = model.guided.state as unknown as Record<string, unknown>;
      const numericDistribute = model.kind === "expression" && guidedState.focus === "distribute" && !guidedState.variable;
      if (algebraicVariable.test(model.guided.prompt) && !numericDistribute) continue;
      const focus = String(guidedState.focus ?? "default");
      if (!numericDistribute && variableNotationContexts.has(`${model.kind}/${focus}`)) continue;
      const learnerCopy = [
        ...model.beats.flatMap((beat) => [beat.caption, beat.why ?? ""]),
        ...model.guided.choices.map((choice) => choice.label),
        ...(model.misconception ? [
          model.misconception.prompt,
          model.misconception.feedbackYes,
          model.misconception.feedbackNo,
          ...model.misconception.reteach.flatMap((beat) => [beat.caption, beat.why ?? ""]),
          model.misconception.fresh.prompt,
          ...model.misconception.fresh.choices.map((choice) => choice.label),
        ] : []),
      ];
      for (const text of learnerCopy) {
        expect(text, `${topic.id}: variable-free prompt introduced a variable: ${text}`).not.toMatch(algebraicVariable);
      }
    }
  });

  it("binds curves, tangents, algebra tiles, probability data, triangle geometry, nets, transforms, and proofs to state", () => {
    for (const topic of topics) {
      const segment = generateTeachingSegment(topic.spec, { segmentId: `math-binding-${topic.id}` });
      if (!segment || segment.model.kind === "fraction_area") continue;
      const state = segment.model.beats[0]!.state as unknown as Record<string, unknown>;
      const geometry = sceneGeometryForState(segment.model.kind, state);
      if (segment.model.kind === "vector_plane") {
        expect(geometry.shapes.find((shape) => shape.id === "vector-a-arrowhead")?.role).toBe("arrowhead");
        expect(geometry.shapes.find((shape) => shape.id === "vector-b-arrowhead")?.role).toBe("arrowhead");
      }
      if (segment.model.kind === "function_family") {
        const pieces = state.pieces as number[][] | undefined;
        for (const point of geometry.samples ?? []) {
          if (state.family === "piecewise" && pieces) {
            const piece = pieces.find(([x1, , x2]) => point.x >= x1! - 1e-9 && point.x <= x2! + 1e-9);
            if (piece) {
              const [, y1, x2, y2] = piece;
              const x1 = piece[0]!;
              expect(point.y).toBeCloseTo(y1! + (y2! - y1!) * (point.x - x1) / (x2! - x1), 8);
            }
          } else expect(point.y).toBeCloseTo(familyFunction(state, point.x), 8);
        }
        if (state.focus === "shift") {
          const sample = geometry.samples?.find((point) => point.x === 2);
          expect(sample?.y).toBeCloseTo(1, 8);
        }
        if (state.focus === "system" || state.focus === "compare") {
          const second = geometry.samples2?.[50];
          expect(second?.y).toBeCloseTo(state.focus === "system"
            ? Number(state.b ?? 0) * second!.x + Number(state.second ?? 0)
            : state.family === "quadratic" ? Number(state.second ?? 0) * second!.x
              : Number(state.c ?? 0) * second!.x + Number(state.second ?? 0), 8);
        }
      }
      if (segment.model.kind === "rate_of_change") {
        for (const point of geometry.samples ?? []) expect(point.y).toBeCloseTo(rateFunction(state, point.x), 8);
        if (state.focus === "tangent") {
          const values = state.values as number[];
          const x = Number(state.a), y = rateFunction(state, x);
          const slope = 3 * (values[0] ?? 0) * x * x + 2 * (values[1] ?? 0) * x + (values[2] ?? 0);
          expect(geometry.tangent?.x).toBe(x);
          expect(geometry.tangent?.y).toBeCloseTo(y, 8);
          expect(geometry.tangent?.slope).toBeCloseTo(slope, 8);
          const tangentShape = geometry.shapes.find((shape) => shape.id === "tangent-line");
          expect(tangentShape?.type).toBe("line");
          if (tangentShape?.type === "line") {
            const pixelSlope = (tangentShape.y2 - tangentShape.y1) / (tangentShape.x2 - tangentShape.x1);
            expect(pixelSlope).toBeCloseTo(-slope * (112 / 10) / (268 / 10), 5);
          }
        }
      }
      if (segment.model.kind === "expression" && state.focus === "distribute" && state.variable) {
        expect(geometry.shapes.filter((shape) => shape.role === "x-tile")).toHaveLength(Math.abs(Number(state.a)));
        expect(geometry.shapes.filter((shape) => shape.role === "unit-tile")).toHaveLength(Math.abs(Number(state.a) * Number(state.b)));
      }
      if (segment.model.kind === "probability" && state.focus === "two_way") {
        const counts = state.tableCounts as (number | null)[];
        expect(geometry.labels.find((label) => label.id === "count-0-0")?.text).toBe(String(counts[0]));
        expect(geometry.labels.find((label) => label.id === "count-0-1")?.text).toBe(String(counts[1]));
        expect(geometry.labels.some((label) => label.id === "count-1-0" || label.id === "count-1-1")).toBe(false);
        for (const label of geometry.labels.filter((item) => item.text === "—")) {
          const shape = geometry.shapes.find((item) => item.id === `table-${label.id.split("-")[1]}-${label.id.split("-")[2]}`);
          expect(shape?.fill).not.toBe("#dbeafe");
        }
      }
      if (segment.model.kind === "probability" && state.focus === "tree") {
        expect(geometry.labels.find((label) => label.id === "p-a")?.text).toBe(`A ${state.b}/${state.a}`);
        expect(geometry.labels.find((label) => label.id === "p-not-a")?.text).toBe(`not A ${Number(state.a) - Number(state.b)}/${state.a}`);
        expect(geometry.labels.find((label) => label.id === "p-b1")?.text).toBe(`B 1/${state.second}`);
        expect(geometry.labels.find((label) => label.id === "p-not-b1")?.text).toBe(`not B ${Number(state.second) - 1}/${state.second}`);
        expect(geometry.labels.some((label) => label.id.startsWith("leaf-product"))).toBe(false);
      }
      if (segment.model.kind === "right_triangle") {
        const triangle = geometry.shapes.find((shape) => shape.id === "triangle");
        expect(triangle?.type).toBe("polygon");
        expect(geometry.shapes.some((shape) => shape.id === "right-angle")).toBe(Number(state.degree) === 90);
        if (triangle?.type === "polygon") {
          const [a, b, c] = triangle.points;
          const ab = Math.hypot(b!.x - a!.x, b!.y - a!.y);
          const ac = Math.hypot(c!.x - a!.x, c!.y - a!.y);
          expect(ab / ac).toBeCloseTo(Number(state.a) / Number(state.b), 6);
          const cosine = ((b!.x - a!.x) * (c!.x - a!.x) + (b!.y - a!.y) * (c!.y - a!.y)) / (ab * ac);
          expect(cosine).toBeCloseTo(Math.cos(Number(state.degree) * Math.PI / 180), 6);
        }
      }
      if (segment.model.kind === "transformation") {
        const source = geometry.shapes.find((shape) => shape.id === "pre-image");
        const image = geometry.shapes.find((shape) => shape.id === "image");
        expect(source?.type).toBe("polygon");
        expect(image?.type).toBe("polygon");
        if (image?.type === "polygon") {
          const imagePoints = state.imagePoints as number[][];
          expect(image.points).toHaveLength(imagePoints.length);
          for (let i = 0; i < imagePoints.length; i++) {
            expect(image.points[i]!.x).toBeCloseTo(30 + ((imagePoints[i]![0]! + 7) / 14) * 270, 8);
            expect(image.points[i]!.y).toBeCloseTo(158 - ((imagePoints[i]![1]! + 7) / 14) * 136, 8);
          }
        }
      }
      if (segment.model.kind === "solid_figure" && state.focus === "net") {
        const faces = geometry.shapes.filter((shape) => shape.role === "net-face");
        expect(faces).toHaveLength(6);
        const [length, width, height] = state.values as number[];
        const faceAreas = faces.flatMap((shape) => shape.type === "rect" ? [shape.width * shape.height] : []);
        const scale = Math.sqrt(faceAreas[0]! / (length * height));
        const expectedAreas = [
          length * width * scale ** 2, length * width * scale ** 2,
          length * height * scale ** 2, length * height * scale ** 2,
          width * height * scale ** 2, width * height * scale ** 2,
        ].sort((a, b) => a - b);
        faceAreas.sort((a, b) => a - b).forEach((area, i) => expect(area).toBeCloseTo(expectedAreas[i]!, 7));
      }
      if (segment.model.kind === "proof_steps") {
        const proof = state.proofSteps as { statement: string; reason: string }[];
        for (let i = 0; i < proof.length; i++) {
          const statement = geometry.labels.filter((label) => label.id.startsWith(`proof-statement-${i}`)).map((label) => label.text).join(" ");
          const reason = geometry.labels.filter((label) => label.id.startsWith(`proof-reason-${i}`)).map((label) => label.text).join(" ");
          expect(statement, `${topic.id} proof statement ${i}`).toBe(proof[i]!.statement);
          expect(reason, `${topic.id} proof reason ${i}`).toBe(proof[i]!.reason);
        }
      }
    }
  });
});
