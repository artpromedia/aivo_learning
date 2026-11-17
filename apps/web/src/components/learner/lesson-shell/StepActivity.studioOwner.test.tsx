// @vitest-environment jsdom
import * as React from "react";
import { act, waitFor, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTeachingDomain, getTutorShell, type ClientStep, type Lesson, type TeachingSegment } from "@aivo/lesson-shell";
import type { EchoSceneModel } from "@aivo/lesson-shell/client";
import { generateSageSegment, sageModel } from "../../../../../../packages/lesson-shell/src/teaching/domains/sage-generators";
import { StepActivity, type StepActivityProps } from "./StepActivity";
import { getTeachingStudioForKind, getTeachingStudioForSegment } from "./teaching/domains/registry";
import { SageStudio } from "./teaching/domains/sage/SageStudio";
import { EchoTeachingStudio } from "./teaching/domains/echo";

vi.mock("next-intl", () => {
  const translate = Object.assign((key: string) => key, { has: () => false, rich: (key: string) => key, raw: () => undefined });
  return { useLocale: () => "en", useTranslations: () => translate };
});

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 202 })));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.sessionStorage.clear(); });

const sageSentence = () => generateSageSegment({ kind: "sentence_builder", family: "WRITE-03", mode: "complete_sentence" }, { segmentId: "sage-sentence" })!;
function echoSentence() {
  const lesson = { steps: [{ id: "t1", stage: "learn", kind: "teach", prompt: "", hints: [] }] } as unknown as Lesson;
  return getTeachingDomain("echo")!.attach!(lesson, { tutorSlug: "echo", templateId: "echo-test", skillCode: "asha.speech.1.grammar" })!.steps[0]!.teaching!;
}

async function renderTeach(segment: TeachingSegment, overrides: Partial<StepActivityProps> = {}) {
  const step = { id: "t1", kind: "teach", prompt: "", hints: [], teaching: segment } as unknown as ClientStep;
  const props = {
    step, lesson: { id: "lesson-1", steps: [step] }, renderProfile: null, tutor: getTutorShell(segment.domain === "communication" ? "echo" : "sage")!,
    phase: "practice", awaitingNext: false, onAnswer: vi.fn(async () => null), onNext: vi.fn(), onExit: vi.fn(), onVoiceUnsupported: vi.fn(), online: true,
    ...overrides,
  } as unknown as StepActivityProps;
  let rendered!: ReturnType<typeof render>;
  await act(async () => { rendered = render(<StepActivity {...props} />); });
  await waitFor(() => expect(rendered.container.textContent?.trim()).not.toBe(""));
  return { ...rendered, props };
}

describe("studio dispatch follows the segment's owning tutor, not the bare kind", () => {
  it("both tutors share sentence_builder, so the kind alone picks nobody", () => {
    const sage = sageSentence(), echo = echoSentence();
    expect(sage.domain).toBe("writing");
    expect(echo.domain).toBe("communication");
    expect(echo.model.kind).toBe("sentence_builder");
    expect(getTeachingStudioForKind("sentence_builder")).toBeNull();
    expect(getTeachingStudioForSegment(sage)).toBe(SageStudio);
    expect(getTeachingStudioForSegment(echo)).toBe(EchoTeachingStudio);
    expect(getTeachingStudioForSegment({ domain: "writing", model: { kind: "aac_board" } })).toBeNull();
    expect(getTeachingStudioForSegment({ domain: "not-a-domain", model: { kind: "sentence_builder" } })).toBeNull();
  });

  it("a Sage writing sentence_builder mounts Sage, takes a guided pick and gives Sage feedback without scoring", async () => {
    const segment = sageSentence();
    const model = sageModel(segment);
    const { props } = await renderTeach(segment);
    expect(screen.queryByTestId("echo-studio")).toBeNull();
    expect(await screen.findByTestId("sage-scene-view")).toBeTruthy();
    fireEvent.click(screen.getByTestId("teaching-skip"));
    fireEvent.click(screen.getByTestId(`teaching-choice-${model.guided.correct}`));
    expect(screen.getByTestId("teaching-guided-right").textContent).toContain(model.guided.right);
    expect(props.onAnswer).not.toHaveBeenCalled();
  });

  it("an Echo communication sentence_builder mounts Echo, takes a guided pick and gives Echo feedback without scoring", async () => {
    const segment = echoSentence();
    const model = segment.model as unknown as EchoSceneModel;
    const { props } = await renderTeach(segment);
    expect(await screen.findByTestId("echo-studio")).toBeTruthy();
    expect(screen.queryByTestId("sage-scene-view")).toBeNull();
    fireEvent.click(screen.getByTestId("echo-skip"));
    const wrong = model.guided.correct === 0 ? 1 : 0;
    fireEvent.click(screen.getByTestId(`echo-choice-${wrong}`));
    expect(screen.getByText(model.guided.hints[0]!)).toBeTruthy();
    fireEvent.click(screen.getByTestId(`echo-choice-${model.guided.correct}`));
    expect(screen.getByText(model.guided.right)).toBeTruthy();
    expect(screen.getByTestId("echo-guided-next")).toBeTruthy();
    expect(props.onAnswer).not.toHaveBeenCalled();
  });

  it("a payload its domain's tutor does not implement keeps the authored fallback, never another tutor's studio", async () => {
    const echo = echoSentence();
    await renderTeach({ ...echo, domain: "writing", model: { ...echo.model, kind: "aac_board" } } as unknown as TeachingSegment);
    expect(screen.queryByTestId("echo-studio")).toBeNull();
    expect(screen.queryByTestId("sage-scene-view")).toBeNull();
  });

  it("a fresh tab resumes Sage at the server cursor for this segment", async () => {
    const segment = sageSentence();
    await renderTeach(segment, {
      sessionId: "sess-fresh",
      teaching: { teachingVariant: null, teachingAssistance: null, teachingCursor: { stepId: "t1", segmentId: segment.segmentId, stage: "guided", beat: 0, at: "2026-01-01T00:00:00.000Z" } },
    } as unknown as Partial<StepActivityProps>);
    expect((await screen.findByTestId("teaching-studio")).getAttribute("data-stage")).toBe("guided");
  });
});
