import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { getTemplateById, MATH_TOPIC_MAP, NOVA_PROPOSED_TOPICS, proposedTopicTeachingSpec, topicTeachingSpec, type Step } from "@aivo/lesson-shell";
import { generateTeachingSegment, sceneGeometryForState } from "@aivo/lesson-shell/client";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { BATCH_TWO_NATIVE_SCENES } from "../../components/teaching-scenes";
import type { BatchTwoSceneKind } from "../../components/teaching-scenes/types";
import { tutor } from "./band-native-test-utils";

jest.mock("@mobile/crashReport", () => ({ reportError: jest.fn(), reportBoundaryError: jest.fn(), noteScreenContext: jest.fn() }));

const n4 = getTemplateById("nova.comparing-fractions.v1")!.lesson.steps.find((s: Step) => s.id === "n4")!;
const TOPIC_KINDS = ["count_compare", "shape_attributes", "measurement", "data_display", "pattern", "open_line", "place_value", "tape_diagram", "fraction_ops", "area_model", "ratio_table", "expression", "function_family", "probability", "transformation", "solid_figure", "circle_measure", "right_triangle", "proof_steps", "unit_circle", "vector_plane", "matrix_grid", "rate_of_change", "logic_graph", "finance_ledger"] as const;

function teachingForKind(kind: (typeof TOPIC_KINDS)[number], segmentId: string) {
  const row = MATH_TOPIC_MAP.find((candidate) => candidate.kind === kind);
  const proposal = row ? null : NOVA_PROPOSED_TOPICS.find((candidate) => candidate.kind === kind);
  const spec = row ? topicTeachingSpec(row) : proposal
    ? { kind: proposal.kind, focus: proposal.focus, ...proposal.spec } as Parameters<typeof generateTeachingSegment>[0]
    : null;
  if (!spec) throw new Error(`Missing teaching spec for ${kind}`);
  const teaching = generateTeachingSegment(spec, { segmentId });
  if (!teaching || teaching.model.kind === "fraction_area") throw new Error(`Could not generate ${kind} teaching segment`);
  return teaching;
}

function renderTeach(overrides: Partial<StepActivityProps> = {}) {
  const props = {
    step: n4,
    lesson: {},
    renderProfile: null,
    tutor,
    phase: "idle",
    awaitingNext: false,
    onAnswer: jest.fn(async () => null),
    onNext: jest.fn(),
    onExit: jest.fn(),
    onVoiceUnsupported: jest.fn(),
    online: true,
    sessionId: "sess-1",
    ...overrides,
  } as unknown as StepActivityProps;
  return { ...render(<StepActivity {...props} />), props };
}

describe("TeachingStudioNative (teaching-segment/v1)", () => {
  it("renders a state-bound native SVG workspace for every kind and focus", () => {
    const fixtures = new Map<string, { kind: BatchTwoSceneKind; state: Record<string, unknown> }>();
    for (const row of MATH_TOPIC_MAP) {
      const spec = topicTeachingSpec(row);
      if (!spec || !(row.kind in BATCH_TWO_NATIVE_SCENES)) continue;
      const segment = generateTeachingSegment(spec, { segmentId: `native-geometry-${row.key}` });
      if (!segment || segment.model.kind === "fraction_area") continue;
      const state = segment.model.beats[0]!.state as unknown as Record<string, unknown>;
      fixtures.set(`${row.kind}/${String(state.focus ?? state.view ?? state.op)}`, { kind: row.kind as BatchTwoSceneKind, state });
    }
    for (const topic of NOVA_PROPOSED_TOPICS) {
      const segment = generateTeachingSegment(proposedTopicTeachingSpec(topic), { segmentId: `native-geometry-${topic.id}` });
      if (!segment || segment.model.kind === "fraction_area") continue;
      const state = segment.model.beats[0]!.state as unknown as Record<string, unknown>;
      fixtures.set(`${topic.kind}/${String(state.focus)}`, { kind: topic.kind as BatchTwoSceneKind, state });
    }
    for (const fixture of fixtures.values()) {
      const Scene = BATCH_TWO_NATIVE_SCENES[fixture.kind];
      const api = render(<Scene state={{ ...fixture.state, showAnswer: false, answer: "UNREVEALED_SECRET" }} mini />);
      expect(api.getByLabelText(new RegExp(`${fixture.kind.replaceAll("_", " ")} workspace`))).toBeTruthy();
      const firstShape = sceneGeometryForState(fixture.kind, fixture.state, { mini: true }).shapes[0];
      expect(firstShape?.id).toBeTruthy();
      expect(api.getByTestId(firstShape!.id!)).toBeTruthy();
      expect(api.queryByText("UNREVEALED_SECRET")).toBeNull();
      if (fixture.kind === "vector_plane") {
        expect(api.getByTestId("vector-a-arrowhead")).toBeTruthy();
        expect(api.getByTestId("vector-b-arrowhead")).toBeTruthy();
      }
      api.unmount();
    }
    expect(fixtures.size).toBeGreaterThanOrEqual(50);
  });

  it("renders all ten batch-one topic models in the native studio", () => {
    for (const kind of TOPIC_KINDS) {
      const teaching = teachingForKind(kind, `native-studio-${kind}`);
      const step = { ...n4, id: `topic-${kind}`, teaching } as Step;
      const api = renderTeach({ step, sessionId: `topic-${kind}` } as unknown as Partial<StepActivityProps>);
      expect(api.getByTestId("math-scene-view")).toBeTruthy();
    }
  });

  it.each(TOPIC_KINDS)("%s advances through guided practice and only acknowledges on Done", (kind) => {
    const teaching = teachingForKind(kind, `native-guided-${kind}`);
    const model = teaching.model;
    const step = { ...n4, id: `native-guided-${kind}`, teaching } as Step;
    const { getByTestId, queryByTestId, props } = renderTeach({ step, sessionId: `native-guided-${kind}` } as unknown as Partial<StepActivityProps>);
    fireEvent.press(getByTestId("teaching-next"));
    expect(getByTestId(`teaching-studio-model-${model.beats[1]!.id}`)).toBeTruthy();
    fireEvent.press(getByTestId("teaching-skip"));
    expect(getByTestId(`teaching-studio-guided-${model.guided.id}`)).toBeTruthy();
    expect(model.guided.choices).toHaveLength(3);
    fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`));
    expect(getByTestId("teaching-guided-right")).toBeTruthy();
    fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-misconception")).toBeTruthy();
    fireEvent.press(getByTestId("teaching-claim-no"));
    fireEvent.press(getByTestId("teaching-reteach"));
    while (queryByTestId("teaching-next")) fireEvent.press(getByTestId("teaching-next"));
    fireEvent.press(getByTestId("teaching-your-turn"));
    expect(getByTestId(`teaching-studio-fresh-${model.misconception!.fresh.id}`)).toBeTruthy();
    fireEvent.press(getByTestId(`teaching-choice-${model.misconception!.fresh.correct}`));
    fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-done")).toBeTruthy();
    expect(props.onAnswer).not.toHaveBeenCalled();
    fireEvent.press(getByTestId("teaching-done"));
    expect(props.onAnswer).toHaveBeenCalledTimes(1);
    expect((props.onAnswer as jest.Mock).mock.calls[0].slice(0, 2)).toEqual([{ acknowledged: true }, "tap"]);
  });
  it("models before any answer control and reveals 1/4 with the quarter beat", () => {
    const api = renderTeach({ sessionId: "s-model" } as Partial<StepActivityProps>);
    expect(api.getByTestId("teaching-studio-model-whole")).toBeTruthy();
    expect(api.queryByTestId("teaching-check")).toBeNull();
    fireEvent.press(api.getByTestId("teaching-next"));
    fireEvent.press(api.getByTestId("teaching-next"));
    expect(api.getByTestId("teaching-studio-model-quarter")).toBeTruthy();
    expect(api.getByTestId("fraction-label-0").props.children).toBe("1/4");
  });

  it("realizes trains as one cargo panel, and Use plain switches back", () => {
    const api = renderTeach({ teachingInterest: "trains", sessionId: "s-train" } as Partial<StepActivityProps>);
    expect(api.getByTestId("fraction-model-train_cargo")).toBeTruthy();
    expect(api.queryByTestId("fraction-whole-1")).toBeNull();
    fireEvent.press(api.getByTestId("teaching-use-plain"));
    expect(api.getByTestId("fraction-model-plain")).toBeTruthy();
  });

  it("tracks the learner's picture choice and labels an interest picture without server metadata", () => {
    const serverApi = renderTeach({
      teaching: {
        teachingVariant: { variantId: "train_cargo", source: "profile_interest", chosenAt: null },
        teachingCursor: null,
        teachingAssistance: {},
      },
      sessionId: "s-source-server",
    } as Partial<StepActivityProps>);
    expect(serverApi.getByText(/picked from what you like/i)).toBeTruthy();
    fireEvent.press(serverApi.getByText("Change picture"));
    fireEvent.press(serverApi.getByText("Oranges"));
    expect(serverApi.getByText(/you picked this/i)).toBeTruthy();
    serverApi.unmount();

    const interestApi = renderTeach({ teachingInterest: "trains", sessionId: "s-source-interest" } as Partial<StepActivityProps>);
    expect(interestApi.getByText(/picked from what you like/i)).toBeTruthy();
  });

  it("guided participation never submits; only the done CTA acknowledges the teach step", () => {
    const { getByTestId, props } = renderTeach({ sessionId: "s-flow" } as Partial<StepActivityProps>);
    fireEvent.press(getByTestId("teaching-skip"));
    fireEvent.press(getByTestId("teaching-part-0"));
    fireEvent.press(getByTestId("teaching-check"));
    expect(getByTestId("teaching-guided-right")).toBeTruthy();
    fireEvent.press(getByTestId("teaching-guided-next"));
    fireEvent.press(getByTestId("teaching-claim-yes"));
    fireEvent.press(getByTestId("teaching-reteach"));
    fireEvent.press(getByTestId("teaching-next"));
    fireEvent.press(getByTestId("teaching-your-turn"));
    fireEvent.press(getByTestId("teaching-part-3"));
    fireEvent.press(getByTestId("teaching-check"));
    expect(props.onAnswer).not.toHaveBeenCalled();
    fireEvent.press(getByTestId("teaching-guided-next"));
    fireEvent.press(getByTestId("teaching-done"));
    expect((props.onAnswer as jest.Mock).mock.calls[0].slice(0, 2)).toEqual([{ acknowledged: true }, "tap"]);
  });

  it("speak checks hide the expected line until the learner chooses the example", () => {
    const step = { id: "sp", stage: "show", kind: "speak", isCheck: true, prompt: "Say which is bigger.", micSeed: "One third is bigger than one fourth.", hints: [] };
    const api = renderTeach({ step } as unknown as Partial<StepActivityProps>);
    expect(api.queryByTestId("speak-model-caption")).toBeNull();
    fireEvent.press(api.getByTestId("speak-show-example"));
    expect(api.getByTestId("speak-model-caption")).toBeTruthy();
  });

  it("plays a number-line model, guided task, reteach and fresh task without scoring", () => {
    const teaching = generateTeachingSegment(
      { kind: "number_line", denominator: 8, scoredNumerator: 3 },
      { segmentId: "native-number-line" },
    );
    if (!teaching) throw new Error("Could not generate native number-line teaching segment");
    if (teaching.model.kind === "fraction_area") throw new Error("Expected a math-scene teaching segment");
    const model = teaching.model;
    const step = { ...n4, id: "math-scene-teach", teaching } as Step;
    const { getByTestId, queryByText, props } = renderTeach({ step, sessionId: "native-math-scene" } as unknown as Partial<StepActivityProps>);
    expect(getByTestId("teaching-studio-model-whole-line")).toBeTruthy();
    expect(queryByText("Change picture")).toBeNull();
    expect(queryByText("Use plain")).toBeNull();
    expect(getByTestId("math-scene-view").props.accessibilityLabel).not.toContain("landing");
    expect(() => getByTestId("math-landing-label")).toThrow();
    fireEvent.press(getByTestId("teaching-next"));
    fireEvent.press(getByTestId("teaching-next"));
    expect(() => getByTestId("math-landing-label")).toThrow();
    fireEvent.press(getByTestId("teaching-next"));
    expect(getByTestId("math-landing-label")).toBeTruthy();
    expect(getByTestId("math-scene-view").props.accessibilityLabel).toContain("landing");

    const wrongChoice = model.guided.correct === 0 ? 1 : 0;
    fireEvent.press(getByTestId("teaching-your-turn"));
    fireEvent.press(getByTestId(`teaching-choice-${wrongChoice}`));
    expect(getByTestId("teaching-hint")).toBeTruthy();
    fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`));
    expect(getByTestId("teaching-guided-right")).toBeTruthy();
    fireEvent.press(getByTestId("teaching-guided-next"));
    fireEvent.press(getByTestId("teaching-claim-no"));
    fireEvent.press(getByTestId("teaching-reteach"));
    fireEvent.press(getByTestId("teaching-your-turn"));
    fireEvent.press(getByTestId(`teaching-choice-${model.misconception!.fresh.correct}`));
    expect(props.onAnswer).not.toHaveBeenCalled();
    fireEvent.press(getByTestId("teaching-guided-next"));
    fireEvent.press(getByTestId("teaching-done"));
    expect(props.onAnswer).toHaveBeenCalledTimes(1);
    expect((props.onAnswer as jest.Mock).mock.calls[0].slice(0, 2)).toEqual([{ acknowledged: true }, "tap"]);
  });

  it("hides coordinate text in guided pictures and uses a five-counter frame for totals through five", () => {
    const coordinate = generateTeachingSegment({
      kind: "coordinate", point: { x: 5, y: 4 }, scoredPoint: { x: 3, y: 2 },
    }, { segmentId: "native-coordinate-choice" });
    if (!coordinate || coordinate.model.kind !== "coordinate") throw new Error("Could not generate native coordinate teaching segment");
    const coordinateStep = { ...n4, id: "coordinate-teach", teaching: coordinate } as Step;
    const coordinateApi = renderTeach({ step: coordinateStep, sessionId: "native-coordinate-choice" } as unknown as Partial<StepActivityProps>);
    fireEvent.press(coordinateApi.getByTestId("teaching-skip"));
    expect(coordinateApi.getAllByTestId(/^teaching-choice-/)).toHaveLength(3);
    expect(coordinateApi.queryAllByTestId(/^coordinate-label-/)).toHaveLength(0);

    const count = generateTeachingSegment({
      kind: "count_bond", total: 5, left: 4, right: 1, scored: { total: 5, left: 4, right: 1 },
    }, { segmentId: "native-five-frame" });
    if (!count) throw new Error("Could not generate native count-bond teaching segment");
    const countStep = { ...n4, id: "count-bond-teach", teaching: count } as Step;
    const countApi = renderTeach({ step: countStep, sessionId: "native-five-frame" } as unknown as Partial<StepActivityProps>);
    const counters = countApi.getAllByTestId(/^counter-/);
    expect(counters).toHaveLength(5);
    expect(counters.every((circle) => Number(circle.props.cx) + Number(circle.props.r) <= 170)).toBe(true);
    for (const id of ["bond-total-node", "bond-left-node", "bond-right-node"]) {
      const node = countApi.getByTestId(id);
      expect(Number(node.props.cx) - Number(node.props.r)).toBeGreaterThanOrEqual(190);
    }
    expect(countApi.queryByTestId("counter-5")).toBeNull();
    fireEvent.press(countApi.getByTestId("teaching-skip"));
    const views = countApi.getAllByTestId("math-scene-view");
    const miniViews = views.filter((view) => view.props.style.height === 84);
    expect(miniViews).toHaveLength(3);
    expect(views.filter((view) => view.props.style.height !== 84)).toHaveLength(1);
    expect(miniViews.every((view) => view.props.style.height === 84)).toBe(true);
    const totalLabels = countApi.getAllByTestId("bond-total-label");
    expect(totalLabels.filter((label) => label.props.font?.fontSize === 26)).toHaveLength(3);
    expect(totalLabels.filter((label) => label.props.font?.fontSize !== 26)).toHaveLength(1);
  });

  it("keeps a ten-frame left of the count-bond diagram", () => {
    const count = generateTeachingSegment({
      kind: "count_bond", total: 8, left: 4, right: 4, scored: { total: 8, left: 4, right: 4 },
    }, { segmentId: "native-ten-frame" });
    if (!count) throw new Error("Could not generate native ten-frame teaching segment");
    const step = { ...n4, id: "ten-frame-teach", teaching: count } as Step;
    const api = renderTeach({ step, sessionId: "native-ten-frame" } as unknown as Partial<StepActivityProps>);
    const counters = api.getAllByTestId(/^counter-/);
    expect(counters).toHaveLength(10);
    expect(counters.every((circle) => Number(circle.props.cx) + Number(circle.props.r) <= 170)).toBe(true);
    for (const id of ["bond-total-node", "bond-left-node", "bond-right-node"]) {
      const node = api.getByTestId(id);
      expect(Number(node.props.cx) - Number(node.props.r)).toBeGreaterThanOrEqual(190);
    }
  });

  it("renders guided and fresh linear-function prompt pictures at full size", () => {
    const teaching = generateTeachingSegment({
      kind: "linear_function", points: [[0, 0], [2, 3]], scoredPoints: [[0, 1], [2, 2]],
    }, { segmentId: "native-linear-prompt-size" });
    if (!teaching || teaching.model.kind !== "linear_function") throw new Error("Could not generate linear-function teaching segment");
    const step = { ...n4, id: "linear-prompt-size-teach", teaching } as Step;
    const api = renderTeach({ step, sessionId: "native-linear-prompt-size" } as unknown as Partial<StepActivityProps>);
    const expectFullPromptPicture = () => {
      expect(api.getByTestId("math-scene-view").props.style.height).toBe(180);
      expect(api.getByTestId("function-rise-run").props.font?.fontSize).toBe(13);
    };

    fireEvent.press(api.getByTestId("teaching-skip"));
    expectFullPromptPicture();
    fireEvent.press(api.getByTestId(`teaching-choice-${teaching.model.guided.correct}`));
    fireEvent.press(api.getByTestId("teaching-guided-next"));
    fireEvent.press(api.getByTestId("teaching-claim-no"));
    fireEvent.press(api.getByTestId("teaching-reteach"));
    fireEvent.press(api.getByTestId("teaching-your-turn"));
    expectFullPromptPicture();
  });

  // Mobile E2E run 43040626948, iOS shard 1: in the reteach stage the Next
  // button did nothing, 28 taps in a row. The host (TutorStage) hands the
  // shell a teaching handler that is a new function on every render and that
  // stores each event in state; see TeachingTelemetry.tsx for the loop that
  // made. This walks the same studio the device met, under such a host.
  it("the reteach stage advances and reports once under a host that re-renders on every teaching event", () => {
    const events: string[] = [];
    const onAnswer = jest.fn(async () => null);
    function Host() {
      const [, setLedger] = React.useState(0);
      const onTeachingEvent: StepActivityProps["onTeachingEvent"] = (eventType) => {
        events.push(eventType);
        // The cap keeps a regression a failed assertion, not an endless render.
        if (events.length <= 200) setLedger((n) => n + 1);
      };
      const props = {
        step: n4, lesson: {}, renderProfile: null, tutor, phase: "idle", awaitingNext: false,
        onAnswer, onNext: jest.fn(), onExit: jest.fn(), onVoiceUnsupported: jest.fn(), online: true,
        sessionId: "s-reteach-host", onTeachingEvent,
      } as unknown as StepActivityProps;
      return <StepActivity {...props} />;
    }
    const { getByTestId, queryByTestId, getByText } = render(<Host />);
    fireEvent.press(getByTestId("teaching-skip"));
    fireEvent.press(getByTestId("teaching-part-0"));
    fireEvent.press(getByTestId("teaching-check"));
    fireEvent.press(getByTestId("teaching-guided-next"));
    fireEvent.press(getByTestId("teaching-claim-yes"));
    fireEvent.press(getByTestId("teaching-reteach"));
    expect(getByTestId("teaching-studio-reteach-unequal-vs-equal")).toBeTruthy();
    expect(getByText("Step 1 of 2")).toBeTruthy();
    expect(events.filter((e) => e === "teaching_reteach_viewed")).toHaveLength(1);
    const before = events.length;
    fireEvent.press(getByTestId("teaching-next"));
    expect(getByText("Step 2 of 2")).toBeTruthy();
    expect(queryByTestId("teaching-next")).toBeNull();
    fireEvent.press(getByTestId("teaching-your-turn"));
    fireEvent.press(getByTestId("teaching-part-0"));
    fireEvent.press(getByTestId("teaching-check"));
    fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-done")).toBeTruthy();
    fireEvent.press(getByTestId("teaching-done"));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(events.filter((e) => e === "teaching_reteach_viewed")).toHaveLength(1);
    // A handful of events for the rest of the walk, not a flood.
    expect(events.length - before).toBeLessThan(20);
  });
});
