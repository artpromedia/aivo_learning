import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { generateSparkSegment } from "../../../../../../../../packages/lesson-shell/src/teaching/domains/spark";
import { getTeachingStudioForKind } from "../../registry";
import type { SparkModel } from "../FairTestViewNative";
import type { MeasurementState } from "../MeasurementViewNative";
import type { MatterState } from "../MatterViewNative";
import type { ReactionState } from "../ReactionViewNative";
import type { WaveState, CircuitState } from "./../SignalViewNative";
import type { ForceState, EnergyState } from "../PhysicsViewNative";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
describe("SparkStudioNative registry", () => {
  it("renders the engine waveform and completes its guided check", () => {
    const teaching = generateSparkSegment({ focus: "wave", scenario: "2-m-wavelength-at-3-hz", gradeBand: "68" }, { segmentId: "native-waveform" })!;
    const model = teaching.model as unknown as SparkModel<WaveState>;
    const { getByTestId, props } = setup({ segment: teaching, interestSlug: undefined });
    expect(getByTestId("waveform")).toBeTruthy();
    fireEvent.press(getByTestId("teaching-skip")); fireEvent.press(getByTestId(`teaching-choice-${(model.guided.correct + 1) % 3}`));
    expect(getByTestId("teaching-hint")).toBeTruthy(); fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-misconception")).toBeTruthy(); expect(props.onDone).not.toHaveBeenCalled();
  });
  it("renders the engine ray-diagram and completes its guided check", () => {
    const teaching = generateSparkSegment({ focus: "reflection", scenario: "thirty-degree-ray", gradeBand: "68" }, { segmentId: "native-ray-diagram" })!;
    const model = teaching.model as unknown as SparkModel<WaveState>;
    const { getByTestId, props } = setup({ segment: teaching, interestSlug: undefined });
    expect(getByTestId("ray-diagram")).toBeTruthy();
    fireEvent.press(getByTestId("teaching-skip")); fireEvent.press(getByTestId(`teaching-choice-${(model.guided.correct + 1) % 3}`));
    expect(getByTestId("teaching-hint")).toBeTruthy(); fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-misconception")).toBeTruthy(); expect(props.onDone).not.toHaveBeenCalled();
  });
  it("renders the engine circuit-diagram and completes its guided check", () => {
    const teaching = generateSparkSegment({ focus: "parallel", scenario: "six-volt-parallel-branches", gradeBand: "68" }, { segmentId: "native-circuit-diagram" })!;
    const model = teaching.model as unknown as SparkModel<CircuitState>;
    const { getByTestId, props } = setup({ segment: teaching, interestSlug: undefined });
    expect(getByTestId("circuit-diagram")).toBeTruthy();
    fireEvent.press(getByTestId("teaching-skip")); fireEvent.press(getByTestId(`teaching-choice-${(model.guided.correct + 1) % 3}`));
    expect(getByTestId("teaching-hint")).toBeTruthy(); fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-misconception")).toBeTruthy(); expect(props.onDone).not.toHaveBeenCalled();
  });
  it("renders the supplied motion graph and its static distance-time record", () => {
    const teaching = generateSparkSegment({ focus: "motion_graph", scenario: "cart-speeding-up-record", gradeBand: "35" }, { segmentId: "native-graph" })!;
    const { getByTestId, getAllByText } = setup({ segment: teaching, interestSlug: undefined });
    expect(getByTestId("motion-graph")).toBeTruthy(); expect(getAllByText("3 s, 6 m").length).toBeGreaterThan(0);
  });
  it("renders scaled force arrows and completes the force guided check", () => {
    const teaching = generateSparkSegment({ focus: "free_body", scenario: "two-opposing-forces-on-a-cart", gradeBand: "35" }, { segmentId: "native-force" })!;
    const model = teaching.model as unknown as SparkModel<ForceState>;
    expect(getTeachingStudioForKind("force_motion")).toBeTruthy();
    const { getByTestId, getAllByTestId, props } = setup({ segment: teaching, interestSlug: undefined });
    expect(getAllByTestId("force-arrow")).toHaveLength(model.beats[0]!.state.derived.display.arrows.length);
    fireEvent.press(getByTestId("teaching-skip")); fireEvent.press(getByTestId(`teaching-choice-${(model.guided.correct + 1) % 3}`));
    expect(getByTestId("teaching-hint")).toBeTruthy(); fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-misconception")).toBeTruthy(); expect(props.onDone).not.toHaveBeenCalled();
  });
  it("renders energy bars from the engine and completes the energy guided check", () => {
    const teaching = generateSparkSegment({ focus: "stores", scenario: "cart-motion-to-thermal-energy-ledger", gradeBand: "912" }, { segmentId: "native-energy" })!;
    const model = teaching.model as unknown as SparkModel<EnergyState>;
    expect(getTeachingStudioForKind("energy_bar")).toBeTruthy();
    const { getByTestId, getAllByTestId, props } = setup({ segment: teaching, interestSlug: undefined });
    expect(getAllByTestId("energy-bar")).toHaveLength(model.beats[0]!.state.derived.display.bars.length);
    fireEvent.press(getByTestId("teaching-skip")); fireEvent.press(getByTestId(`teaching-choice-${(model.guided.correct + 1) % 3}`));
    expect(getByTestId("teaching-hint")).toBeTruthy(); fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-misconception")).toBeTruthy(); expect(props.onDone).not.toHaveBeenCalled();
  });
  it("renders engine particle points and completes the matter guided check", () => {
    const teaching = generateSparkSegment({ focus: "particle_model", scenario: "water-ice-liquid-and-vapor", gradeBand: "68" }, { segmentId: "native-matter" })!;
    expect(getTeachingStudioForKind("particle_matter")).toBeTruthy();
    const model = teaching.model as unknown as SparkModel<MatterState>;
    const { getByTestId, getAllByTestId, props } = setup({ segment: teaching, interestSlug: undefined });
    expect(getAllByTestId("matter-particle")).toHaveLength(model.beats[0]!.state.derived.display.points.length);
    fireEvent.press(getByTestId("teaching-skip"));
    fireEvent.press(getByTestId(`teaching-choice-${(model.guided.correct + 1) % 3}`));
    expect(getByTestId("teaching-hint")).toBeTruthy();
    fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-misconception")).toBeTruthy(); expect(props.onDone).not.toHaveBeenCalled();
  });
  it("renders an equation ledger and completes the reaction guided check", () => {
    const teaching = generateSparkSegment({ focus: "balance", scenario: "hydrogen-plus-oxygen-to-water", gradeBand: "912" }, { segmentId: "native-reaction" })!;
    expect(getTeachingStudioForKind("reaction_ledger")).toBeTruthy();
    const model = teaching.model as unknown as SparkModel<ReactionState>;
    const { getByTestId, getAllByText, getAllByTestId, props } = setup({ segment: teaching, interestSlug: undefined });
    expect(getByTestId("science-ledger")).toBeTruthy(); expect(getAllByText(/2H₂ \+ O₂ → 2H₂O/).length).toBeGreaterThan(0);
    expect(getAllByTestId("chemical-subscript").length).toBeGreaterThanOrEqual(6);
    fireEvent.press(getByTestId("teaching-skip"));
    fireEvent.press(getByTestId(`teaching-choice-${(model.guided.correct + 1) % 3}`)); expect(getByTestId("teaching-hint")).toBeTruthy();
    fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-misconception")).toBeTruthy(); expect(props.onDone).not.toHaveBeenCalled();
  });
  const segment = () => generateSparkSegment({ focus: "variables", scenario: "ramp-car", gradeBand: "35" }, { segmentId: "native-spark" })!;
  function setup(extra = {}) {
    const teaching = segment();
    const model = teaching.model as unknown as SparkModel;
    const Studio = getTeachingStudioForKind("fair_test")!;
    const props = { segment: teaching, tutorName: "Spark", tutorColor: "currentColor", interestSlug: "trains", large: false, awaitingNext: false, onDone: jest.fn(), ...extra };
    return { ...render(<Studio {...props} />), props, model };
  }
  it("walks guided, misconception, alternate representation, fresh, and Done without scoring", () => {
    const { getByTestId, queryByTestId, props, model } = setup();
    expect(getByTestId("spark-fair-test")).toBeTruthy(); expect(queryByTestId("teaching-choice-0")).toBeNull();
    fireEvent.press(getByTestId("teaching-next")); fireEvent.press(getByTestId("teaching-skip"));
    fireEvent.press(getByTestId(`teaching-choice-${(model.guided.correct + 1) % 3}`)); expect(getByTestId("teaching-hint")).toBeTruthy();
    fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`)); expect(getByTestId("teaching-guided-right")).toBeTruthy();
    fireEvent.press(getByTestId("teaching-guided-next")); expect(getByTestId("teaching-studio-misconception")).toBeTruthy();
    fireEvent.press(getByTestId("teaching-claim-no")); fireEvent.press(getByTestId("teaching-reteach"));
    expect(getByTestId("teaching-studio-reteach-notebook-check")).toBeTruthy(); fireEvent.press(getByTestId("teaching-your-turn"));
    expect(getByTestId("teaching-studio-fresh-fresh")).toBeTruthy();
    fireEvent.press(getByTestId(`teaching-choice-${model.misconception.fresh.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-done")).toBeTruthy(); expect(props.onDone).not.toHaveBeenCalled();
    fireEvent.press(getByTestId("teaching-done")); fireEvent.press(getByTestId("teaching-done")); expect(props.onDone).toHaveBeenCalledTimes(1);
  });
  it("switches to plain copy and offers a static equivalent", () => {
    const { getByTestId, getByText, getAllByText } = setup({ large: true });
    expect(getAllByText(/Toy trains/).length).toBeGreaterThan(0);
    fireEvent.press(getByTestId("teaching-use-plain")); expect(getAllByText(/Toy cars/).length).toBeGreaterThan(0);
    fireEvent.press(getByText("See all steps")); expect(getByTestId("teaching-static")).toBeTruthy();
    fireEvent.press(getByText("Back to one step at a time")); expect(getByTestId("teaching-next")).toBeTruthy();
  });
  it("resumes the cursor on remount", () => {
    const a = setup({ cursorKey: "native-resume" }); fireEvent.press(a.getByTestId("teaching-next")); a.unmount();
    const b = setup({ cursorKey: "native-resume" }); expect(b.getByTestId("teaching-studio-model-compare")).toBeTruthy();
  });
  it("shows the claim alongside evidence during the guided claim check", () => {
    const teaching = generateSparkSegment({ focus: "evidence", scenario: "ramp-car", gradeBand: "35" }, { segmentId: "native-claim" })!;
    const model = teaching.model as unknown as SparkModel;
    const { getByTestId, getByText } = setup({ segment: teaching, interestSlug: undefined });
    fireEvent.press(getByTestId("teaching-skip"));
    expect(getByText(model.guided.state.claimText)).toBeTruthy();
    expect(getByText(model.guided.state.evidence[0]!.text)).toBeTruthy();
  });
  it("renders engine-derived instrument ticks and walks the measurement guided task", () => {
    const teaching = generateSparkSegment({ focus: "read_cylinder", scenario: "water-volume-in-a-cylinder", gradeBand: "68" }, { segmentId: "native-measurement" })!;
    const model = teaching.model as unknown as SparkModel<MeasurementState>;
    const { getByTestId, getAllByTestId, getByText, props } = setup({ segment: teaching, interestSlug: undefined });
    expect(getByTestId("measurement-instrument")).toBeTruthy();
    expect(getAllByTestId("measurement-tick")).toHaveLength(model.beats[0]!.state.derived.ticks.length);
    fireEvent.press(getByTestId("teaching-skip"));
    const wrong = (model.guided.correct + 1) % 3;
    fireEvent.press(getByTestId(`teaching-choice-${wrong}`));
    expect(getByText(new RegExp(model.guided.choices[wrong]!.feedback!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))).toBeTruthy();
    fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`));
    fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-misconception")).toBeTruthy();
    expect(props.onDone).not.toHaveBeenCalled();
  });
});
