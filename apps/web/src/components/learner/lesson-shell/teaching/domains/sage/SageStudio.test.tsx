// @vitest-environment jsdom
import * as React from "react";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { getTeachingDomain, getTutorShell } from "@aivo/lesson-shell";
import { generateSageSegment, sageModel } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/sage-generators";
import { SageStudio } from "./SageStudio";
import { SAGE_KINDS } from "./sage-types";
import type { TeachingStudioProps } from "../../TeachingStudio";
it("does not evaluate a fresh practice draft", () => {
  const segment = generateSageSegment({ kind: "revision_lab", family: "WRITE-12", mode: "add_detail" }, { segmentId: "draft-telemetry" })!;
  window.sessionStorage.setItem("draft-telemetry", JSON.stringify({ segmentId: segment.segmentId, stage: "fresh", beat: 0 }));
  const onTeachingEvent = vi.fn();
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  act(() => root.render(<TeachingTelemetryProvider stepId="step" onTeachingEvent={onTeachingEvent}>
    <SageStudio segment={segment} tutor={getTutorShell("sage")!} largeText={false} reducedMotion awaitingNext={false} cursorKey="draft-telemetry" onDone={() => {}} />
  </TeachingTelemetryProvider>));
  const input = host.querySelector('[data-testid="teaching-draft-input"]') as HTMLTextAreaElement;
  act(() => {
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!.call(input, "");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const next = host.querySelector('[data-testid="teaching-guided-next"]') as HTMLButtonElement;
  expect(next.disabled).toBe(true);
  expect(host.querySelector('[data-testid="teaching-draft-needs-change"]')).not.toBeNull();
  expect(host.querySelector('[data-testid="teaching-studio"]')?.getAttribute("data-stage")).toBe("fresh");
  expect(onTeachingEvent).not.toHaveBeenCalled();
});


(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
const cases = [
  ["sound_boxes", "READ-01", "phoneme_segment"],
  ["sound_boxes", "READ-03", "digraph"],
  ["sound_boxes", "WRITE-02", "encode_cvc"],
  ["print_tracker", "READ-02", "word_boundaries"],
  ["morpheme_builder", "READ-04", "prefix"],
  ["phrase_reader", "READ-05", "phrasing"],
  ["word_meaning", "READ-06", "context_clue"],
  ["text_evidence", "READ-07", "story_map"],
  ["text_evidence", "READ-11", "compare_texts"],
  ["letter_formation", "WRITE-01", "stroke_order"],
  ["sentence_builder", "WRITE-03", "complete_sentence"],
  ["writing_planner", "WRITE-05", "narrative"],
  ["revision_lab", "WRITE-12", "add_detail"],
];
let root: ReturnType<typeof createRoot>;
let host: HTMLElement;
afterEach(() => { act(() => root?.unmount()); host?.remove(); vi.restoreAllMocks(); window.sessionStorage.clear(); });
it.each(cases)("renders %s %s through guided, repair and fresh without scoring", (kind, family, mode) => {
  const segment = generateSageSegment({ kind, family, mode }, { segmentId: "web-sage" })!;
  expect(segment).not.toBeNull();
  const model = sageModel(segment);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const props: TeachingStudioProps = { segment, tutor: getTutorShell("sage")!, interestSlug: null, largeText: false, reducedMotion: true, awaitingNext: false, onDone: vi.fn() };
  act(() => root.render(<SageStudio {...props} />));
  const click = (id: string) => act(() => (host.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click());
  expect(host.querySelector('[data-testid="sage-scene-view"]')).not.toBeNull();
  click("teaching-next");
  if (model.beats[0]!.state.passages) {
    expect(host.querySelector('[data-testid="sage-passage-0"]')?.textContent).toContain(model.beats[0]!.state.passages[0]!.sentences[0]);
    if (family === "READ-11") expect(host.querySelector('[data-testid="sage-passage-1"]')).not.toBeNull();
  } else if (model.beats[0]!.state.board) expect(host.querySelector('[data-testid="sage-writing-plan"]')).not.toBeNull();
  else expect(host.querySelector('[aria-current="step"]')).not.toBeNull();
  if (family === "READ-01") expect(host.querySelector('[data-testid="sage-scene-view"] ol')?.textContent).toBe("●");
  click("teaching-skip");
  click(`teaching-choice-${model.guided.correct}`);
  expect(host.querySelector('[data-testid="teaching-guided-right"]')?.textContent).toContain(model.guided.right);
  click("teaching-guided-next");
  click("teaching-claim-no");
  click("teaching-reteach");
  click("teaching-your-turn");
  if (model.misconception.fresh.action === "draft") {
    const input = host.querySelector('[data-testid="teaching-draft-input"]') as HTMLTextAreaElement;
    act(() => {
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!.call(input, "A learner-authored idea.");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  } else click(`teaching-choice-${model.misconception.fresh.correct}`);
  click("teaching-guided-next");
  expect(props.onDone).not.toHaveBeenCalled();
  click("teaching-done");
  click("teaching-done");
  expect(props.onDone).toHaveBeenCalledTimes(1);
});

function draftSetup(kind: string, family: string, mode: string, interestSlug: string | null = null) {
  const segment = generateSageSegment({ kind, family, mode }, { segmentId: `draft-${kind}` })!;
  const model = sageModel(segment);
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  const props: TeachingStudioProps = { segment, tutor: getTutorShell("sage")!, interestSlug, largeText: true, reducedMotion: true, awaitingNext: false, cursorKey: `draft-${kind}`, onDone: vi.fn() };
  const mount = () => act(() => root.render(<SageStudio {...props} />));
  const click = (id: string) => act(() => (host.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click());
  const input = () => host.querySelector('[data-testid="teaching-draft-input"]') as HTMLTextAreaElement;
  const edit = (text: string) => act(() => { Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!.call(input(), text); input().dispatchEvent(new Event("input", { bubbles: true })); });
  const remount = () => { act(() => root.unmount()); root = createRoot(host); mount(); };
  mount();
  const fresh = () => { click("teaching-skip"); click(`teaching-choice-${model.guided.correct}`); click("teaching-guided-next"); click("teaching-claim-no"); click("teaching-reteach"); click("teaching-your-turn"); };
  return { props, model, mount, click, input, edit, remount, fresh };
}

it.each(cases.slice(-4))("saves and restores empty and authored %s practice drafts without evaluating them", (kind, family, mode) => {
  const api = draftSetup(kind, family, mode); api.fresh();
  expect(api.input().value).toBe(api.model.misconception.fresh.draftSeed);
  expect(host.querySelector('[data-testid="teaching-choice-0"]')).toBeNull();
  expect(host.querySelector('[data-testid="teaching-draft-checklist"]')!.textContent).toContain(api.model.misconception.fresh.state.board!.checklist[0]);
  api.edit(""); api.remount(); expect(api.input().value).toBe("");
  api.edit("My own draft keeps my words."); api.remount(); expect(api.input().value).toBe("My own draft keeps my words.");
  expect(api.props.onDone).not.toHaveBeenCalled();
  api.click("teaching-guided-next"); api.click("teaching-done"); expect(api.props.onDone).toHaveBeenCalledTimes(1);
});

it("ignores whitespace-only edits and requires a normalized change, then undoes", () => {
  const api = draftSetup("revision_lab", "WRITE-12", "edit_conventions");
  api.fresh();
  const next = () => host.querySelector('[data-testid="teaching-guided-next"]') as HTMLButtonElement;
  const seed = api.model.misconception.fresh.draftSeed;
  expect(api.input().value).toBe(seed);
  expect(next().disabled).toBe(true);
  expect(host.querySelector('[data-testid="teaching-draft-needs-change"]')).not.toBeNull();
  api.edit(`${seed}\n`);
  expect(next().disabled).toBe(true);
  api.edit(`${seed}   `);
  expect(next().disabled).toBe(true);
  api.edit(`${seed} with new words`);
  expect(next().disabled).toBe(false);
  api.edit("");
  expect(next().disabled).toBe(true);
  api.edit(`${seed} with another change`);
  expect(next().disabled).toBe(false);
  api.click("teaching-draft-undo");
  expect(api.input().value).toBe("");
  expect(next().disabled).toBe(true);
  api.edit("x");
  expect(next().disabled).toBe(false);
});

it.each(["teaching-skip-draft", "teaching-paper-draft"])("%s records an explicit skip rather than learner work", (testId) => {
  const api = draftSetup("revision_lab", "WRITE-12", "edit_conventions");
  api.fresh();
  api.click(testId);
  expect(api.props.onDone).not.toHaveBeenCalled();
});

it("switches only the fresh writing topic and retains a separate draft for plain and interest themes", () => {
  const api = draftSetup("writing_planner", "WRITE-07", "opinion", "space");
  const unchanged = JSON.stringify(api.model.beats);
  expect(host.querySelector('[data-testid="teaching-theme-space"]')).toBeNull();
  api.fresh();
  expect(api.input().value).toBe(api.model.themes![1]!.seed);
  api.edit("My space draft."); api.click("teaching-theme-plain");
  expect(api.input().value).toBe(api.model.themes![0]!.seed);
  api.edit("My plain draft."); api.click("teaching-theme-space"); expect(api.input().value).toBe("My space draft.");
  api.remount(); expect(api.input().value).toBe("My space draft.");
  api.click("teaching-theme-plain"); expect(api.input().value).toBe("My plain draft.");
  expect(JSON.stringify(api.model.beats)).toBe(unchanged);
});

it("keeps editing usable when local storage is unavailable", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Storage unavailable"); });
  const api = draftSetup("revision_lab", "WRITE-12", "edit_conventions"); api.fresh();
  api.edit("A writer can keep drafting."); expect(api.input().value).toBe("A writer can keep drafting.");
  expect(host.querySelector('[data-testid="teaching-guided-next"]')!.hasAttribute("disabled")).toBe(false);
});

it("falls back safely from malformed cursor data without an interest selection", () => {
  const api = draftSetup("letter_formation", "WRITE-01", "stroke_order");
  act(() => root.unmount()); window.sessionStorage.setItem(api.props.cursorKey!, "{"); root = createRoot(host);
  act(() => root.render(<SageStudio {...api.props} interestSlug={undefined} />));
  expect(host.querySelector('[data-testid="teaching-studio"]')!.getAttribute("data-stage")).toBe("model");
});
it("keeps the local renderer kinds equal to the registered package kinds", () => {
  const schemas = getTeachingDomain("sage")!.modelSchemas;
  expect(schemas).toHaveLength(SAGE_KINDS.length);
  for (const kind of SAGE_KINDS) {
    const [, family, mode] = cases.find((item) => item[0] === kind)!;
    const segment = generateSageSegment({ kind, family, mode }, { segmentId: kind })!;
    expect(schemas.some((schema) => schema.safeParse(segment.model).success)).toBe(true);
  }
});

it("emits unscored teaching actions once and debounces revisited beats", () => {
  const segment = generateSageSegment({ kind: "sound_boxes", family: "READ-03", mode: "digraph" }, { segmentId: "telemetry-sage" })!;
  const model = sageModel(segment);
  const onTeachingEvent = vi.fn();
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  act(() => root.render(<TeachingTelemetryProvider stepId="step" onTeachingEvent={onTeachingEvent}>
    <SageStudio segment={segment} tutor={getTutorShell("sage")!} largeText={false} reducedMotion awaitingNext={false} onDone={() => {}} />
  </TeachingTelemetryProvider>));
  const click = (id: string) => act(() => (host.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click());
  const expected: unknown[][] = [];
  const event = (type: string, payload: Record<string, unknown>) => {
    expected.push([type, "step", { segmentId: segment.segmentId, ...payload }]);
    expect(onTeachingEvent.mock.calls).toEqual(expected);
  };
  event("teaching_beat_viewed", { beat: 0, beatId: model.beats[0]!.id, stage: "model" });
  click("teaching-next");
  event("teaching_beat_viewed", { beat: 1, beatId: model.beats[1]!.id, stage: "model" });
  act(() => Array.from(host.querySelectorAll("button")).find((button) => button.textContent === "back")!.click());
  expect(onTeachingEvent.mock.calls).toEqual(expected);
  click("teaching-skip");
  event("teaching_skipped", { stage: "model" });
  click(`teaching-choice-${(model.guided.correct + 1) % model.guided.choices.length}`);
  event("teaching_guided_attempt", { taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 });
  click(`teaching-choice-${model.guided.correct}`);
  event("teaching_guided_attempt", { taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 });
  click("teaching-guided-next"); click("teaching-claim-no");
  event("teaching_misconception_answered", { claimId: model.misconception.id, correct: !model.misconception.claimHolds });
  click("teaching-claim-yes");
  event("teaching_misconception_answered", { claimId: model.misconception.id, correct: model.misconception.claimHolds });
  click("teaching-reteach");
  event("teaching_reteach_viewed", {});
  click("teaching-your-turn");
  const task = model.misconception.fresh;
  click(`teaching-choice-${(task.correct + 1) % task.choices.length}`);
  event("teaching_guided_attempt", { taskId: task.id, pickedCount: 1, correct: false, hintIndex: 1 });
  click(`teaching-choice-${task.correct}`);
  event("teaching_guided_attempt", { taskId: task.id, pickedCount: 2, correct: true, hintIndex: 1 });
});
