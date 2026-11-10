import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { generateForgeSegment } from "../../../../../../../../packages/lesson-shell/src/teaching/domains/forge";
import type { ForgeModel } from "../../../../../../../../packages/lesson-shell/src/teaching/domains/forge-schema";
import { getTeachingStudioForKind } from "../../registry";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
const SPECS = {
  forge_design_cycle: { focus: "iterate", scenario: "water-filter", gradeBand: "68" },
  forge_structure: { focus: "truss", scenario: "king-post-60", gradeBand: "912" },
  forge_mechanism: { focus: "lever", scenario: "crowbar", gradeBand: "68" },
  forge_circuit: { focus: "led_resistor", scenario: "red-led-5v", gradeBand: "68" },
} as const;
function setup(kind: keyof typeof SPECS, extra: Record<string, unknown> = {}) {
  const segment = generateForgeSegment(SPECS[kind], { segmentId: `native-${kind}` })!;
  const Studio = getTeachingStudioForKind(kind)!;
  const props = { segment, tutorName: "Forge", tutorColor: "currentColor", interestSlug: null, large: false, awaitingNext: false, onDone: jest.fn(), ...extra };
  return { ...render(<Studio {...props} />), props, model: (props.segment as typeof segment).model as unknown as ForgeModel };
}
describe("ForgeStudioNative", () => {
  for (const kind of Object.keys(SPECS) as (keyof typeof SPECS)[]) it(`renders ${kind} from the engine and completes its guided check`, () => {
    const { getByTestId, getAllByTestId, queryByTestId, props, model } = setup(kind);
    expect(getByTestId("teaching-caption").props.children).toBe(model.beats[0]!.caption);
    expect(getByTestId("forge-figure").props.accessibilityLabel).toBe(model.beats[0]!.state.derived.figure.alt);
    expect(getAllByTestId("forge-row")).toHaveLength(model.beats[0]!.state.derived.rows.length);
    expect(queryByTestId("teaching-choice-0")).toBeNull();
    fireEvent.press(getByTestId("teaching-skip"));
    expect(queryByTestId("forge-verdict")).toBeNull();
    fireEvent.press(getByTestId(`teaching-choice-${(model.guided.correct + 1) % 3}`));
    expect(getByTestId("teaching-hint")).toBeTruthy();
    fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`));
    expect(getByTestId("teaching-guided-right")).toBeTruthy();
    fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-misconception")).toBeTruthy();
    expect(props.onDone).not.toHaveBeenCalled();
  });
  it("walks misconception, reteach, fresh and Done once without scoring, with large text and a static view", () => {
    const { getByTestId, getByText, props, model } = setup("forge_circuit", { large: true });
    fireEvent.press(getByText("See all steps"));
    expect(getByTestId("teaching-static")).toBeTruthy();
    fireEvent.press(getByText("Back to one step at a time"));
    fireEvent.press(getByTestId("teaching-skip")); fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
    fireEvent.press(getByTestId("teaching-claim-no")); fireEvent.press(getByTestId("teaching-reteach"));
    for (let i = 1; i < model.misconception.reteach.length; i++) fireEvent.press(getByTestId("teaching-next"));
    fireEvent.press(getByTestId("teaching-your-turn")); fireEvent.press(getByTestId(`teaching-choice-${model.misconception.fresh.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
    fireEvent.press(getByTestId("teaching-done")); fireEvent.press(getByTestId("teaching-done"));
    expect(props.onDone).toHaveBeenCalledTimes(1);
  });
});
