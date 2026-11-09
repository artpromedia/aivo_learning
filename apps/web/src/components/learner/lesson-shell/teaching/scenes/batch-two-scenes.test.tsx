import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MATH_TOPIC_MAP, topicTeachingSpec } from "@aivo/lesson-shell";
import { generateTeachingSegment } from "@aivo/lesson-shell/client";
import { BATCH_TWO_SCENES } from "./index";

const KINDS = [
  "ratio_table", "expression", "function_family", "probability", "transformation",
  "solid_figure", "circle_measure", "right_triangle", "proof_steps", "unit_circle",
  "vector_plane", "matrix_grid", "rate_of_change",
] as const;
const PRIMITIVES: Record<(typeof KINDS)[number], RegExp> = {
  ratio_table: /<(?:rect|line)\b/,
  expression: /<rect\b/,
  function_family: /<polyline\b/,
  probability: /<(?:circle|rect|line)\b/,
  transformation: /<(?:polygon|line)\b/,
  solid_figure: /<(?:path|rect|ellipse)\b/,
  circle_measure: /<circle\b/,
  right_triangle: /<polygon\b/,
  proof_steps: /<rect\b/,
  unit_circle: /<circle\b/,
  vector_plane: /<line\b/,
  matrix_grid: /<(?:rect|line)\b/,
  rate_of_change: /<polyline\b/,
};

const fixtures = new Map<string, { kind: (typeof KINDS)[number]; focus: string; state: unknown; choice: unknown }>();
for (const row of MATH_TOPIC_MAP) {
  if (!KINDS.includes(row.kind as (typeof KINDS)[number])) continue;
  const spec = topicTeachingSpec(row);
  if (!spec) continue;
  const segment = generateTeachingSegment(spec, { segmentId: `scene-test-${row.key}` });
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
    kind: row.kind as (typeof KINDS)[number],
    focus,
    state,
    choice: model.guided.choices[0]?.state ?? model.guided.choices[0],
  });
}

describe("dedicated batch-two SVG workspaces", () => {
  it.each([...fixtures.values()].map((fixture) => [fixture.kind, fixture.focus, fixture] as const))(
    "%s / %s renders its workspace without revealing the first-beat answer",
    (_kind, _focus, fixture) => {
      const Scene = BATCH_TWO_SCENES[fixture.kind];
      const guardedState = { ...(fixture.state as object), showAnswer: false, answer: "UNRELEASED_SECRET" };
      const html = renderToStaticMarkup(React.createElement(Scene, { state: guardedState, mini: true }));
      expect(html).toContain(`data-testid="${fixture.kind.replaceAll("_", "-")}-scene"`);
      expect(html).toMatch(PRIMITIVES[fixture.kind]);
      expect(html).toContain("aria-label=");
      expect(html).not.toContain("Answer:");
      expect(html).not.toContain("UNRELEASED_SECRET");
      expect((fixture.state as { showAnswer?: boolean }).showAnswer).not.toBe(true);
      const choiceState = { ...((fixture.choice ?? {}) as object), showAnswer: false, answer: "UNRELEASED_SECRET" };
      const choiceHtml = renderToStaticMarkup(React.createElement(Scene, { state: choiceState, mini: true }));
      expect(choiceHtml).not.toContain("Answer:");
      expect(choiceHtml).not.toContain("UNRELEASED_SECRET");
      expect((fixture.choice as { showAnswer?: boolean } | undefined)?.showAnswer).not.toBe(true);
    },
  );

  it("draws the unit circle, ray, and point", () => {
    const fixture = fixtures.get("unit_circle/coordinates")!;
    const html = renderToStaticMarkup(React.createElement(BATCH_TWO_SCENES.unit_circle, { state: fixture.state }));
    expect(html).toContain("<circle");
    expect(html).toContain("unit-circle-ray");
    expect(html).toContain("unit-circle-point");
  });
});
