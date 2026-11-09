import * as React from "react";
import { render } from "@testing-library/react-native";
import Svg from "react-native-svg";
import { describe, expect, it } from "@jest/globals";
import { MATH_TOPIC_MAP, topicTeachingSpec } from "@aivo/lesson-shell";
import { generateTeachingSegment } from "@aivo/lesson-shell/client";
import { BATCH_TWO_NATIVE_SCENES } from "../../components/teaching-scenes";

const KINDS = [
  "ratio_table", "expression", "function_family", "probability", "transformation",
  "solid_figure", "circle_measure", "right_triangle", "proof_steps", "unit_circle",
  "vector_plane", "matrix_grid", "rate_of_change",
] as const;
const PRIMITIVES: Record<(typeof KINDS)[number], RegExp> = {
  ratio_table: /"type":"RNSVG(?:Rect|Line)"/,
  expression: /"type":"RNSVGRect"/,
  function_family: /"type":"RNSVGPath"/,
  probability: /"type":"RNSVG(?:Circle|Rect|Line)"/,
  transformation: /"type":"RNSVG(?:Polygon|Line)"/,
  solid_figure: /"type":"RNSVG(?:Path|Rect|Polygon|Ellipse)"/,
  circle_measure: /"type":"RNSVGCircle"/,
  right_triangle: /"type":"RNSVGPath"/,
  proof_steps: /"type":"RNSVGRect"/,
  unit_circle: /"type":"RNSVGCircle"/,
  vector_plane: /"type":"RNSVGLine"/,
  matrix_grid: /"type":"RNSVG(?:Rect|Line|Path)"/,
  rate_of_change: /"type":"RNSVG(?:Path|Rect|Line)"/,
};
const fixtures = new Map<string, { kind: (typeof KINDS)[number]; focus: string; state: unknown; choice: unknown }>();
for (const row of MATH_TOPIC_MAP) {
  if (!KINDS.includes(row.kind as (typeof KINDS)[number])) continue;
  const spec = topicTeachingSpec(row);
  if (!spec) continue;
  const segment = generateTeachingSegment(spec, { segmentId: `native-scene-test-${row.key}` });
  if (!segment || segment.model.kind === "fraction_area") continue;
  const model = segment.model as unknown as {
    beats: { state: Record<string, unknown> }[];
    guided: { choices: { state?: unknown }[] };
  };
  const state = model.beats[0]?.state;
  if (!state) continue;
  const focus = String(state.focus ?? state.view ?? state.op ?? state.theorem ?? "default");
  const key = `${row.kind}/${focus}`;
  if (!fixtures.has(key)) fixtures.set(key, {
    kind: row.kind as (typeof KINDS)[number], focus, state,
    choice: model.guided.choices[0]?.state ?? model.guided.choices[0],
  });
}

describe("native batch-two SVG workspaces", () => {
  it.each([...fixtures.values()].map((fixture) => [fixture.kind, fixture.focus, fixture] as const))(
    "%s / %s renders a mini workspace without revealing the first-beat answer",
    (_kind, _focus, fixture) => {
      const Scene = BATCH_TWO_NATIVE_SCENES[fixture.kind];
      const guardedState = { ...(fixture.state as object), showAnswer: false, answer: "UNRELEASED_SECRET" };
      const api = render(<Svg viewBox="0 0 320 180"><Scene state={guardedState} mini /></Svg>);
      expect(api.getByTestId(`${fixture.kind.replaceAll("_", "-")}-scene`)).toBeTruthy();
      expect(JSON.stringify(api.toJSON())).toMatch(PRIMITIVES[fixture.kind]);
      expect(api.queryByText("Answer:")).toBeNull();
      expect(api.queryByText("UNRELEASED_SECRET")).toBeNull();
      expect((fixture.state as { showAnswer?: boolean }).showAnswer).not.toBe(true);
      const choiceState = { ...((fixture.choice ?? {}) as object), showAnswer: false, answer: "UNRELEASED_SECRET" };
      const choiceApi = render(<Svg viewBox="0 0 320 180"><Scene state={choiceState} mini /></Svg>);
      expect(choiceApi.queryByText("UNRELEASED_SECRET")).toBeNull();
      expect((fixture.choice as { showAnswer?: boolean } | undefined)?.showAnswer).not.toBe(true);
    },
  );

  it("draws the unit-circle circle, ray, and point", () => {
    const fixture = fixtures.get("unit_circle/coordinates")!;
    const api = render(<Svg viewBox="0 0 320 180"><BATCH_TWO_NATIVE_SCENES.unit_circle state={fixture.state} /></Svg>);
    expect(api.getByTestId("unit-circle-ray")).toBeTruthy();
    expect(api.getByTestId("unit-circle-point")).toBeTruthy();
  });
});
