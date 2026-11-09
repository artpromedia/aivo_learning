import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { SEED_SCENES } from "@aivo/content-pack";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { sceneBandActivitySchema } from "@aivo/content-pack/scene-spec";
import { getAllTemplates, projectLessonForClient } from "@aivo/lesson-shell";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { BAND_ACTIVITY_KINDS } from "../../components/stage/band/BandActivityNative";
import { tutor } from "./band-native-test-utils";

const mockReportError = jest.fn();
jest.mock("@mobile/crashReport", () => ({
  reportError: (...args: unknown[]) => mockReportError(...args),
  reportBoundaryError: jest.fn(),
  noteScreenContext: jest.fn(),
}));

beforeEach(() => mockReportError.mockClear());

function renderStep(step: unknown, overrides: Partial<StepActivityProps> = {}) {
  const props = {
    step,
    lesson: {},
    renderProfile: null,
    tutor,
    phase: "practice",
    awaitingNext: false,
    onAnswer: jest.fn(async () => null),
    onNext: jest.fn(),
    onExit: jest.fn(),
    onVoiceUnsupported: jest.fn(),
    onStuck: jest.fn(),
    online: true,
    ...overrides,
  } as unknown as StepActivityProps;
  return { ...render(<StepActivity {...props} />), props };
}

const seedScene = (kind: string) => projectSceneForClient(SEED_SCENES.find((s) => s.answer.kind === kind)!);

describe("unknown kinds never render blank (FE-S1)", () => {
  it("an unknown step kind with choices keeps the answer input and reports the kind only", () => {
    const { getByText, props } = renderStep({ id: "s-secret-learner-step", kind: "hologram", prompt: "Which is bigger?", choices: [{ t: "3" }, { t: "7" }] });
    expect(getByText("Which is bigger?")).toBeTruthy();
    fireEvent.press(getByText("7"));
    expect(props.onAnswer).toHaveBeenCalledWith({ choiceIndex: 1 }, "tap", undefined);
    expect(mockReportError).toHaveBeenCalledTimes(1);
    const [error, opts] = mockReportError.mock.calls[0] as [Error, { scope: string }];
    expect(error.name).toBe("UnknownLessonActivity");
    expect(error.message).toBe("unknown_step_kind kind=hologram");
    expect(opts.scope).toBe("lesson-shell");
  });

  it("an unknown scored step without an input offers Save & exit, never an empty answer", () => {
    const { getByTestId, props } = renderStep({ id: "s1", kind: "hologram2", prompt: "Build the tower." });
    fireEvent.press(getByTestId("lesson-scene-save-exit"));
    expect(props.onExit).toHaveBeenCalledTimes(1);
    expect(props.onAnswer).not.toHaveBeenCalled();
  });

  it("an unknown band kind on an unscored scene offers Next and reports the band kind", () => {
    const scene = { ...seedScene("none"), bandActivity: { kind: "hologram3" } };
    const { getByTestId, props } = renderStep({ id: "s2", kind: "manipulate", prompt: "Look around.", scene });
    fireEvent.press(getByTestId("lesson-scene-attest"));
    expect(props.onAnswer).toHaveBeenCalledWith({ sceneResponse: {} }, "tap", undefined);
    expect((mockReportError.mock.calls[0]?.[0] as Error).message).toMatch(/^unknown_band_kind kind=hologram3 scene=/);
  });

  it("an unknown band kind on a numeric scene keeps the entry input", () => {
    const scene = { ...seedScene("count"), bandActivity: { kind: "hologram4" } };
    const { getByLabelText, getByText, props } = renderStep({ id: "s3", kind: "manipulate", prompt: "How many?", scene });
    fireEvent.changeText(getByLabelText("My answer"), "12");
    fireEvent.press(getByText("Check my answer"));
    expect(props.onAnswer).toHaveBeenCalledWith({ sceneResponse: { value: "12" } }, "tap", undefined);
  });

  it("reports each unknown kind once per app run", () => {
    renderStep({ id: "s4", kind: "hologram5", prompt: "Hi" }).unmount();
    renderStep({ id: "s5", kind: "hologram5", prompt: "Hi" }).unmount();
    expect(mockReportError).toHaveBeenCalledTimes(1);
  });
});

it("every content-pack band kind has a native renderer the gate accepts", () => {
  const schemaKinds = (sceneBandActivitySchema.options as ReadonlyArray<{ shape: { kind: { value: string } } }>).map((o) => o.shape.kind.value);
  expect([...BAND_ACTIVITY_KINDS].sort()).toEqual([...schemaKinds].sort());
});

/** Welcome is acknowledged by the lesson shell's own Next CTA, not the step body. */
const SHELL_CTA_KINDS = new Set<string>(["welcome"]);

describe("template smoke (FE-S1)", () => {
  const steps = getAllTemplates().flatMap((t) =>
    projectLessonForClient(t.lesson).steps.map((step) => [`${t.id} › ${step.id} (${step.kind})`, step, projectLessonForClient(t.lesson)] as const),
  );

  it("covers the registered templates", () => {
    expect(steps.length).toBeGreaterThan(0);
  });

  it.each(steps)("%s renders with a focusable action", (_label, step, lesson) => {
    const view = renderStep(step, { lesson });
    expect(view.toJSON()).not.toBeNull();
    const actions = [...view.UNSAFE_queryAllByProps({ accessibilityRole: "button" }), ...view.UNSAFE_queryAllByType(require("react-native").TextInput)];
    if (!SHELL_CTA_KINDS.has(step.kind)) expect(actions.length).toBeGreaterThan(0);
    expect(mockReportError).not.toHaveBeenCalled();
    view.unmount();
  });
});
