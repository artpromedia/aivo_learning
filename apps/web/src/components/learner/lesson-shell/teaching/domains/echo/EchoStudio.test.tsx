// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { getTeachingDomain, type Lesson } from "@aivo/lesson-shell";
import type { EchoSceneModel } from "@aivo/lesson-shell/client";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";
import { EchoTeachingStudio } from "./index";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SKILLS = ["aivo.speech.k.two-symbol-messages", "ccss.ela.k.sl.3", "asha.speech.k.vocabulary", "asha.speech.1.grammar", "ccss.ela.2.sl.2", "asha.school.prag.repair", "asha.school.narr.story", "aivo.speech.k.produce-k-g-f", "aivo.speech.5.vary-pitch-loudness", "aivo.speech.12.maintenance-plan"];
const COMPARE = ["conversation_map", "story_sequence", "sound_contrast", "phrase_contour", "message_composer"];

function segmentFor(skillId: string) {
  const lesson = { steps: [{ id: "t1", stage: "learn", kind: "teach", prompt: "", hints: [] }] } as unknown as Lesson;
  const attached = getTeachingDomain("echo")!.attach!(lesson, { tutorSlug: "echo", templateId: "echo-test", skillCode: skillId })!;
  const segment = attached.steps[0]!.teaching!;
  expect(segment, skillId).toBeTruthy();
  return { segment, model: segment.model as unknown as EchoSceneModel };
}

function mount(node: React.ReactNode) {
  const host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(node));
  const click = (selector: string) => act(() => { const el = host.querySelector(selector) as HTMLButtonElement; expect(el, selector).toBeTruthy(); el.click(); });
  const textButton = (text: string) => act(() => { const el = [...host.querySelectorAll("button")].find(b => b.textContent === text)!; expect(el, text).toBeTruthy(); el.click(); });
  return { host, click, textButton, unmount: () => { act(() => root.unmount()); host.remove(); } };
}

it.each(SKILLS)("renders and guides %s through a fresh unscored turn, sending nothing without a provider", skillId => {
  const { segment, model } = segmentFor(skillId);
  const request = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response());
  const onDone = vi.fn();
  const props = { segment, interestSlug: "trains", largeText: true, reducedMotion: true, awaitingNext: false, onDone } as unknown as TeachingStudioProps;
  const { host, click, textButton, unmount } = mount(<EchoTeachingStudio {...props} />);
  expect(host.querySelector("[data-testid=echo-scene]")).toBeTruthy();
  const bridge = model.kind === "aac_board" ? "train map" : "train route";
  expect(host.textContent).toContain(bridge); textButton("plain"); expect(host.textContent).not.toContain(bridge);
  textButton("allSteps"); expect(host.textContent).toContain(model.beats[1]!.caption); textButton("backToPlayer");
  click("[data-testid=echo-next]"); click("[data-testid=echo-next]");
  click("[data-testid=echo-choice-0]"); expect(onDone).not.toHaveBeenCalled();
  if (model.family === "echo-08") expect(host.textContent).toContain("visualOnly");
  if (model.family === "echo-09") expect(host.textContent).toContain("optionalVoice");
  if (model.family === "echo-10") expect(host.textContent).toContain("previewOnly");
  if (COMPARE.includes(model.kind)) expect(host.querySelector("[data-testid=echo-response]")?.textContent).toContain(model.guided.choices[0]!.label);
  click("[data-testid=echo-choice-1]"); click("[data-testid=echo-guided-next]");
  textButton("noItIsNot"); textButton("showWhy"); click("[data-testid=echo-next]");
  click("[data-testid=echo-choice-1]"); click("[data-testid=echo-guided-next]");
  expect(onDone).not.toHaveBeenCalled(); textButton("readyToPractice"); textButton("readyToPractice");
  expect(onDone).toHaveBeenCalledTimes(1); expect(onDone).toHaveBeenCalledWith();
  act(() => (host.querySelector("summary") as HTMLElement).click());
  textButton("typed"); expect(host.querySelector("textarea")).toBeTruthy();
  textButton("spoken"); expect(host.textContent).toContain("noRecording");
  textButton("practised"); expect(host.textContent).toContain("participation");
  expect(onDone).toHaveBeenCalledTimes(1);
  if (COMPARE.includes(model.kind)) {
    textButton("watchAgain"); click("[data-testid=echo-next]"); click("[data-testid=echo-next]"); textButton("skipTogether");
    expect(host.textContent).toContain(model.misconception.prompt);
    expect(onDone).toHaveBeenCalledTimes(1);
  }
  expect(request).not.toHaveBeenCalled(); request.mockRestore();
  unmount();
});

it.each(SKILLS)("sends one unscored teaching event per action for %s", skillId => {
  const { segment, model } = segmentFor(skillId);
  const segmentId = segment.segmentId;
  const onTeachingEvent = vi.fn();
  let seen = 0;
  const take = () => { const out = onTeachingEvent.mock.calls.slice(seen); seen = onTeachingEvent.mock.calls.length; for (const [, stepId] of out) expect(stepId).toBe("echo-step"); return out.map(([type, , payload]) => [type, payload]); };
  const props = { segment, interestSlug: null, largeText: false, reducedMotion: true, awaitingNext: false, onDone: vi.fn() } as unknown as TeachingStudioProps;
  const { click, textButton, unmount } = mount(<TeachingTelemetryProvider stepId="echo-step" onTeachingEvent={onTeachingEvent}><EchoTeachingStudio {...props} /></TeachingTelemetryProvider>);
  expect(take()).toEqual([["teaching_beat_viewed", { segmentId, beat: 0, beatId: model.beats[0]!.id, stage: "model" }]]);
  click("[data-testid=echo-skip]");
  expect(take()).toEqual([["teaching_skipped", { segmentId, stage: "model" }]]);
  const wrong = model.guided.correct === 0 ? 1 : 0;
  click(`[data-testid=echo-choice-${wrong}]`);
  expect(take()).toEqual([["teaching_guided_attempt", { segmentId, taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 }]]);
  click(`[data-testid=echo-choice-${model.guided.correct}]`);
  expect(take()).toEqual([["teaching_guided_attempt", { segmentId, taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 }]]);
  click("[data-testid=echo-guided-next]");
  expect(take()).toEqual([]);
  textButton("noItIsNot");
  expect(take()).toEqual([["teaching_misconception_answered", { segmentId, claimId: model.misconception.id, correct: !model.misconception.claimHolds }]]);
  textButton("showWhy");
  // Reteach beat 0 shares the provider's (segmentId, beat) debounce key with model beat 0.
  expect(take()).toEqual([["teaching_reteach_viewed", { segmentId }]]);
  for (let beat = 1; beat < model.misconception.reteach.length; beat++) {
    click("[data-testid=echo-next]");
    expect(take()).toEqual([["teaching_beat_viewed", { segmentId, beat, beatId: model.misconception.reteach[beat]!.id, stage: "reteach" }]]);
  }
  click("[data-testid=echo-next]");
  expect(take()).toEqual([]);
  const fresh = model.misconception.fresh;
  click(`[data-testid=echo-choice-${fresh.correct}]`);
  expect(take()).toEqual([["teaching_guided_attempt", { segmentId, taskId: fresh.id, pickedCount: 1, correct: true, hintIndex: 0 }]]);
  click("[data-testid=echo-guided-next]"); textButton("readyToPractice");
  expect(take()).toEqual([]);
  if (COMPARE.includes(model.kind)) {
    textButton("watchAgain"); click("[data-testid=echo-skip]");
    expect(take()).toEqual([["teaching_skipped", { segmentId, stage: "model" }]]);
    textButton("skipTogether");
    expect(take()).toEqual([["teaching_skipped", { segmentId, stage: "guided" }]]);
  }
  unmount();
});
