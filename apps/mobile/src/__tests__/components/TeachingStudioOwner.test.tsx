import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { getTeachingDomain, type Lesson, type Step, type TeachingSegment } from "@aivo/lesson-shell";
import type { EchoSceneModel } from "@aivo/lesson-shell/client";
import { generateSageSegment, sageModel } from "../../../../../packages/lesson-shell/src/teaching/domains/sage-generators";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { getTeachingStudioForKind, getTeachingStudioForSegment, TEACHING_STUDIO_DOMAINS_BY_TUTOR } from "../../components/teaching/domains/registry";
import { REGISTERED_STUDIO_RENDERER_KEYS } from "@aivo/tutor-surface-protocol";
import { SageStudioNative } from "../../components/teaching/domains/sage/SageStudioNative";
import { EchoTeachingStudio } from "../../components/teaching/domains/echo";
import { tutor } from "./band-native-test-utils";

jest.mock("@mobile/crashReport", () => ({ reportError: jest.fn(), reportBoundaryError: jest.fn(), noteScreenContext: jest.fn() }));

const sageSentence = () => generateSageSegment({ kind: "sentence_builder", family: "WRITE-03", mode: "complete_sentence" }, { segmentId: "sage-sentence" })!;
function echoSentence() {
  const lesson = { steps: [{ id: "t1", stage: "learn", kind: "teach", prompt: "", hints: [] }] } as unknown as Lesson;
  return getTeachingDomain("echo")!.attach!(lesson, { tutorSlug: "echo", templateId: "echo-test", skillCode: "asha.speech.1.grammar" })!.steps[0]!.teaching!;
}
function renderTeach(segment: TeachingSegment, overrides: Partial<StepActivityProps> = {}) {
  const step = { id: "t1", kind: "teach", prompt: "", hints: [], teaching: segment } as unknown as Step;
  const props = {
    step, lesson: {}, renderProfile: null, tutor, phase: "idle", awaitingNext: false,
    onAnswer: jest.fn(async () => null), onNext: jest.fn(), onExit: jest.fn(), onVoiceUnsupported: jest.fn(), online: true, sessionId: "sess-owner",
    ...overrides,
  } as unknown as StepActivityProps;
  return { ...render(<StepActivity {...props} />), props };
}

describe("native studio dispatch follows the segment's owning tutor", () => {
  it("matches the protocol renderer allowlist exactly", () => {
    expect(Object.keys(TEACHING_STUDIO_DOMAINS_BY_TUTOR).sort()).toEqual([...REGISTERED_STUDIO_RENDERER_KEYS].sort());
  });
  it("never resolves the shared sentence_builder kind on its own", () => {
    expect(getTeachingStudioForKind("sentence_builder")).toBeNull();
    expect(getTeachingStudioForSegment(sageSentence())).toBe(SageStudioNative);
    expect(getTeachingStudioForSegment(echoSentence())).toBe(EchoTeachingStudio);
    expect(getTeachingStudioForSegment({ domain: "writing", model: { kind: "aac_board" } })).toBeNull();
  });

  it("mounts Sage for a writing sentence_builder and gives Sage feedback without scoring", async () => {
    const segment = sageSentence();
    const model = sageModel(segment);
    const api = renderTeach(segment);
    await act(async () => {});
    expect(api.queryByTestId("echo-studio")).toBeNull();
    expect(api.getByTestId("sage-scene-view")).toBeTruthy();
    fireEvent.press(api.getByTestId("teaching-skip"));
    fireEvent.press(api.getByTestId(`teaching-choice-${model.guided.correct}`));
    expect(api.getByTestId("teaching-guided-right")).toBeTruthy();
    expect(api.props.onAnswer).not.toHaveBeenCalled();
  });

  it("mounts Echo for a communication sentence_builder and gives Echo feedback without scoring", async () => {
    const segment = echoSentence();
    const model = segment.model as unknown as EchoSceneModel;
    const api = renderTeach(segment);
    await act(async () => {});
    expect(api.getByTestId("echo-studio")).toBeTruthy();
    expect(api.queryByTestId("sage-scene-view")).toBeNull();
    fireEvent.press(api.getByTestId("echo-skip"));
    const wrong = model.guided.correct === 0 ? 1 : 0;
    fireEvent.press(api.getByTestId(`echo-choice-${wrong}`));
    expect(api.getByText(model.guided.hints[0]!)).toBeTruthy();
    fireEvent.press(api.getByTestId(`echo-choice-${model.guided.correct}`));
    expect(api.getByText(model.guided.right)).toBeTruthy();
    expect(api.props.onAnswer).not.toHaveBeenCalled();
  });

  it("keeps the authored fallback when the domain's tutor lacks the kind", async () => {
    const echo = echoSentence();
    const api = renderTeach({ ...echo, domain: "writing", model: { ...echo.model, kind: "aac_board" } } as unknown as TeachingSegment);
    await act(async () => {});
    expect(api.queryByTestId("echo-studio")).toBeNull();
    expect(api.queryByTestId("sage-scene-view")).toBeNull();
  });

  it("passes the learner's reduced-motion preference to the studio even when the OS allows motion", async () => {
    const os = jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    const listener = jest.spyOn(AccessibilityInfo, "addEventListener").mockReturnValue({ remove: jest.fn() } as never);
    const motion = renderTeach(echoSentence(), { sessionId: "sess-motion" } as Partial<StepActivityProps>);
    await act(async () => {});
    expect(motion.queryByLabelText("Play")).toBeTruthy();
    motion.unmount();
    const reduced = renderTeach(echoSentence(), { sessionId: "sess-reduced", renderProfile: { reducedMotion: true } } as unknown as Partial<StepActivityProps>);
    await act(async () => {});
    expect(reduced.queryByLabelText("Play")).toBeNull();
    expect(reduced.getByTestId("echo-next")).toBeTruthy();
    os.mockRestore(); listener.mockRestore();
  });
});
