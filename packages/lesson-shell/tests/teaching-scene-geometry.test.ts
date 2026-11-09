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
        expect(geometry.labels.find((label) => label.id === "count-1-0")?.text).toBe("—");
        expect(geometry.labels.find((label) => label.id === "count-1-1")?.text).toBe("—");
      }
      if (segment.model.kind === "probability" && state.focus === "tree") {
        const p = Number(state.b) / Number(state.a), q = Number(state.b) / Number(state.second);
        expect(geometry.labels.find((label) => label.id === "p-a")?.text).toContain(p.toFixed(2));
        expect(geometry.labels.find((label) => label.id === "p-b1")?.text).toContain(q.toFixed(2));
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
