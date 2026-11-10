import { TeachingTelemetryProvider } from "@mobile/components/teaching/TeachingTelemetry";
import * as React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { getTeachingDomain, type Lesson, type TeachingSegment } from "@aivo/lesson-shell";
import { speak } from "@mobile/speak";
import type { TeachingStudioNativeProps } from "../../../../TeachingStudioNative";
import { ChronoTeachingStudioNative, chronoTeachingDomain } from "../index";
import { CHRONO_KINDS, type ChronoKind, type ChronoModel } from "../types";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
const skills: Record<ChronoKind, string> = {
  "chrono-timeline": "aivo.social-studies.1.biography-story-strip", "chrono-civic-process": "aivo.social-studies.1.helpers-solve-problems", "chrono-place-map": "aivo.social-studies.1.hot-cold-places-sort", "chrono-economic-choice": "aivo.social-studies.1.needs-first-shopping", "chrono-source-inquiry": "aivo.social-studies.1.school-then-now", "chrono-cause-consequence": "aivo.social-studies.10.decolonization-paths", "chrono-claim-check": "aivo.social-studies.4.ad-tricks-spot",
};
function generated(kind: ChronoKind, skillId = skills[kind]): TeachingSegment {
  const lesson = { title: "Social studies practice", steps: [{ id: "teach", stage: "learn", kind: "teach", prompt: "Look at the supplied example." }] } as Lesson;
  return getTeachingDomain("chrono")!.attach!(lesson, { tutorSlug: "chrono", templateId: "native-studio", graphSkillIds: [skillId] })!.steps[0]!.teaching!;
}
const fixtures = Object.fromEntries(CHRONO_KINDS.map((kind) => [kind, generated(kind)])) as Record<ChronoKind, TeachingSegment>;
it("keeps guided and fresh captions and headings free of choice text for every mapped skill", () => {
  const catalogue = JSON.parse(readFileSync(resolve(process.cwd(), "../../packages/skill-graphs/data/catalogue.generated.json"), "utf8")) as { skills: { id: string; subject: string }[] };
  let mapped = 0;
  const kinds = new Set<string>();
  for (const skill of catalogue.skills.filter((row) => row.subject === "social-studies")) {
    const segment = generated("chrono-source-inquiry", skill.id);
    if (!segment) continue;
    mapped += 1;
    const model = segment.model as unknown as ChronoModel;
    kinds.add(model.kind);
    for (const task of [model.guided, model.fresh]) {
      const headings = [...task.state.display.sources.map((source) => source.title), ...task.state.display.lanes.map((lane) => lane.label), ...(task.statement ? [task.statement] : [])];
      if (model.kind === "chrono-economic-choice") headings.push(task.state.display.title);
      for (const heading of headings) for (const choice of task.presentation.choices) expect(heading.toLowerCase().includes(choice.label.toLowerCase())).toBe(false);
      if (model.kind === "chrono-source-inquiry") expect(task.state.display.context).toBeUndefined();
    }
  }
  expect(mapped).toBe(502);
  expect(kinds.size).toBe(7);
});
async function mount(segment = fixtures["chrono-timeline"], overrides: Partial<TeachingStudioNativeProps> = {}, onTeachingEvent?: ReturnType<typeof jest.fn>) {
  const props: TeachingStudioNativeProps = { segment, tutorName: "Your guide", tutorColor: "unused", interestSlug: null, large: false, awaitingNext: false, onDone: jest.fn(), ...overrides };
  const ui = render(onTeachingEvent ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={onTeachingEvent}><ChronoTeachingStudioNative {...props} /></TeachingTelemetryProvider> : <ChronoTeachingStudioNative {...props} />);
  await act(async () => undefined);
  return { ...ui, props };
}
beforeEach(() => { jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true); });
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });
describe("native Chrono studios with generated domain segments", () => {
  it("renders the civic evidence-case variant without an early evaluated reading", async () => {
    const segment = generated("chrono-civic-process", "aivo.social-studies.5.constitution-purpose"); const model = segment.model as unknown as ChronoModel; const ui = await mount(segment);
    expect(ui.getByText(model.beats[0]!.state.display.sources[0]!.original)).toBeTruthy();
    fireEvent.press(ui.getByRole("button", { name: "Your turn" }));
    expect(ui.getByText(model.guided.prompt)).toBeTruthy(); expect(ui.queryByTestId("chrono-feedback")).toBeNull();
    fireEvent.press(ui.getByTestId("chrono-choice-0")); expect(ui.getByTestId("chrono-feedback").props.children).toContain(model.guided.presentation.responses[0]!.explanation);
  });
  for (const kind of CHRONO_KINDS) it(`${kind}: model, guided choice, misconception, reteach and fresh task stay unscored`, async () => {
    const segment = fixtures[kind]; const model = segment.model as unknown as ChronoModel; const ui = await mount(segment);
    const press = (name: string) => fireEvent.press(ui.getByRole("button", { name }));
    expect(chronoTeachingDomain.kinds).toContain(kind);
    expect(ui.getByTestId(`chrono-view-${kind}`)).toBeTruthy();
    expect(ui.getByTestId("chrono-caption").props.children).toBe(model.beats[0]!.caption);
    expect(ui.getByRole("button", { name: "Back" })).toBeDisabled();
    press("All steps"); for (const beat of [...model.beats, ...model.misconception.reteach]) expect(ui.getAllByText(beat.caption).length).toBeGreaterThan(0); press("Back to player");
    press("Your turn"); expect(ui.queryByTestId("chrono-feedback")).toBeNull(); expect(ui.getByRole("button", { name: "Continue" })).toBeDisabled();
    expect(ui.getAllByText(model.guided.prompt)).toHaveLength(1);
    for (const heading of ui.getAllByRole("header")) for (const choice of model.guided.presentation.choices) expect(String(heading.props.children).toLowerCase().includes(choice.label.toLowerCase())).toBe(false);
    press("Show a hint"); expect(ui.getByText(model.guided.hints[0]!)).toBeTruthy();
    expect(ui.getByTestId("chrono-choice-0").props.accessibilityState.selected).toBe(false);
    fireEvent.press(ui.getByTestId("chrono-choice-0")); expect(ui.getByTestId("chrono-feedback").props.children).toBe(model.guided.presentation.responses[0]!.explanation);
    expect(ui.getByTestId("chrono-choice-0").props.accessibilityState.selected).toBe(true);
    press("Continue"); expect(ui.getByText(model.misconception.claim)).toBeTruthy(); expect(model.misconception.claim).toMatch(/^Someone says: .*Is that right\?$/s);
    expect(ui.queryByText(model.misconception.explanation)).toBeNull(); press("I don't think so"); expect(ui.getByText(model.misconception.explanation)).toBeTruthy(); press("Look at the example again");
    expect(ui.getByTestId("chrono-caption").props.children).toBe(model.misconception.reteach[0]!.caption); fireEvent.press(ui.getByTestId("chrono-turn"));
    expect(ui.queryByTestId("chrono-feedback")).toBeNull(); expect(ui.getByRole("button", { name: "Finish practice" })).toBeDisabled(); fireEvent.press(ui.getByTestId("chrono-choice-0")); press("Finish practice"); expect(ui.props.onDone).toHaveBeenCalledTimes(1); expect(ui.getByRole("button", { name: "Finish practice" })).toBeDisabled();
  });
  it.each([null, {}, { kind: "unknown" }, { ...fixtures["chrono-timeline"].model, beats: [] }])("handles missing or malformed presentation data: %j", async (model) => {
    const ui = await mount({ ...fixtures["chrono-timeline"], model } as unknown as TeachingSegment); expect(ui.getByText("This example is unavailable. Please try another example.")).toBeTruthy(); expect(ui.props.onDone).not.toHaveBeenCalled();
  });
  it("provides the source original, separate support and an authored interest bridge", async () => {
    const segment = JSON.parse(JSON.stringify(fixtures["chrono-source-inquiry"])) as TeachingSegment;
    const model = segment.model as unknown as ChronoModel; const source = model.beats[0]!.state.display.sources[0]!; source.supportedReading = "Separate reading support."; source.bridge = "Separate interest connection.";
    const ui = await mount(segment); expect(ui.getAllByTestId("chrono-original")[0]!.props.children).toBe(source.original); expect(ui.getByText(source.supportedReading)).toBeTruthy(); expect(ui.getByText(source.bridge)).toBeTruthy();
  });
  it("provides map positions, a symbol key and an accessible image", async () => {
    const model = fixtures["chrono-place-map"].model as unknown as ChronoModel; const ui = await mount(fixtures["chrono-place-map"]); expect(ui.getByTestId("chrono-map").props.accessibilityRole).toBe("image");
    expect(ui.getByText("Map in words")).toBeTruthy(); for (const point of model.beats[0]!.state.display.map!.points) expect(ui.getByText(`${point.marker}. ${point.label}: ${point.symbolLabel}. ${point.positionLabel}`)).toBeTruthy();
  });
  it("supports back, replay, listening and in-app cursor resume", async () => {
    const ui = await mount(undefined, { cursorKey: "chrono-native-resume", large: true }); fireEvent.press(ui.getByTestId("chrono-next")); fireEvent.press(ui.getByRole("button", { name: "Listen to this step" })); expect(speak).toHaveBeenCalled(); fireEvent.press(ui.getByRole("button", { name: "Back" })); expect(ui.getByRole("button", { name: "Back" })).toBeDisabled(); fireEvent.press(ui.getByTestId("chrono-next")); fireEvent.press(ui.getByRole("button", { name: "Replay" })); expect(ui.getByRole("button", { name: "Back" })).toBeDisabled(); fireEvent.press(ui.getByTestId("chrono-next")); ui.unmount(); const resumed = await mount(undefined, { cursorKey: "chrono-native-resume" }); expect(resumed.getByText("Step 2 of 3")).toBeTruthy();
  });
  it("honours reduced motion and prevents parent completion while waiting", async () => {
    const ui = await mount(undefined, { awaitingNext: true }); expect(ui.queryByRole("button", { name: "Play steps" })).toBeNull(); fireEvent.press(ui.getByTestId("chrono-turn")); fireEvent.press(ui.getByTestId("chrono-choice-0")); expect(ui.getByRole("button", { name: "Continue" })).toBeDisabled(); expect(ui.props.onDone).not.toHaveBeenCalled();
  });
  it("plays only on request and stops when reduced motion changes", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    let change!: (enabled: boolean) => void; const remove = jest.fn(); jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((_event, handler) => { change = handler as (enabled: boolean) => void; return { remove }; });
    const ui = await mount(); await waitFor(() => expect(ui.getByRole("button", { name: "Play steps" })).toBeTruthy()); jest.useFakeTimers(); fireEvent.press(ui.getByRole("button", { name: "Play steps" })); act(() => { jest.advanceTimersByTime(5000); }); expect(ui.getByText("Step 2 of 3")).toBeTruthy(); act(() => change(true)); expect(ui.queryByRole("button", { name: "Pause playback" })).toBeNull(); ui.unmount(); expect(remove).toHaveBeenCalled();
  });
});
it("records one telemetry event per teaching action with task-local counts", async () => {
  const event = jest.fn(); const ui = await mount(undefined, {}, event);
  const press = (name: string) => fireEvent.press(ui.getByRole("button", { name }));
  const model = fixtures["chrono-timeline"].model as unknown as ChronoModel;
  expect(event.mock.calls.map((call) => call[0])).toEqual(["teaching_beat_viewed"]);
  press("Next step");
  expect(event.mock.calls.filter((call) => call[0] === "teaching_beat_viewed")).toHaveLength(2);
  press("Your turn");
  expect(event.mock.calls.filter((call) => call[0] === "teaching_skipped")).toHaveLength(1);
  press("Show a hint");
  for (const correct of [false, true]) {
    const index = model.guided.presentation.responses.findIndex((response) => response.accepted === correct);
    fireEvent.press(ui.getByTestId(`chrono-choice-${index}`));
  }
  expect(event.mock.calls.filter((call) => call[0] === "teaching_guided_attempt").map((call) => call[2])).toEqual([
    expect.objectContaining({ taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 }),
    expect.objectContaining({ taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 }),
  ]);
  press("Continue"); press("I think so"); press("I don't think so");
  expect(event.mock.calls.filter((call) => call[0] === "teaching_misconception_answered").map((call) => call[2].correct)).toEqual([false, true]);
  press("Look at the example again");
  expect(event.mock.calls.filter((call) => call[0] === "teaching_reteach_viewed")).toHaveLength(1);
  press("Try a new task");
  const index = 0; fireEvent.press(ui.getByTestId(`chrono-choice-${index}`));
  expect(event.mock.calls.filter((call) => call[0] === "teaching_guided_attempt").at(-1)?.[2]).toEqual(expect.objectContaining({ taskId: model.fresh.id, pickedCount: 1, correct: model.fresh.presentation.responses[0]!.accepted, hintIndex: 0 }));
});

it.each([{ stage: "model", beat: 1 }, { stage: "reteach", beat: 0 }])("restores server cursor %j without reporting mount", async (initialCursor) => {
  const onCursorChange = jest.fn(); const ui = await mount(undefined, { initialCursor, onCursorChange });
  const model = fixtures["chrono-timeline"].model as unknown as ChronoModel;
  expect(ui.getByTestId("chrono-caption").props.children).toBe((initialCursor.stage === "reteach" ? model.misconception.reteach : model.beats)[initialCursor.beat]!.caption);
  expect(onCursorChange).not.toHaveBeenCalled();
  fireEvent.press(ui.getByTestId("chrono-turn"));
  expect(onCursorChange).toHaveBeenCalledTimes(1);
  expect(onCursorChange).toHaveBeenCalledWith({ stage: initialCursor.stage === "reteach" ? "fresh" : "guided", beat: 0 });
});
it("does not count the final model handover as a skip or the static list as beat views", async () => {
  const event = jest.fn(); const ui = await mount(undefined, {}, event); const press = (name: string) => fireEvent.press(ui.getByRole("button", { name }));
  press("All steps"); press("Back to player");
  expect(event).toHaveBeenCalledTimes(1);
  press("Next step"); press("Next step"); press("Your turn");
  expect(event.mock.calls.filter((call) => call[0] === "teaching_skipped")).toHaveLength(0);
  expect(event.mock.calls.filter((call) => call[0] === "teaching_beat_viewed")).toHaveLength(3);
});
it.each([
  [{ stage: "unknown", beat: 1 }, 0],
  [{ stage: "model", beat: -10 }, 0],
  [{ stage: "model", beat: 999 }, 2],
  [{ stage: "model", beat: 1.5 }, 0],
])("validates and clamps initial cursor %j", async (initialCursor, expectedBeat) => {
  const onCursorChange = jest.fn(); const ui = await mount(undefined, { initialCursor, onCursorChange });
  const model = fixtures["chrono-timeline"].model as unknown as ChronoModel;
  expect(ui.getByTestId("chrono-caption").props.children).toBe(model.beats[expectedBeat]!.caption);
  expect(onCursorChange).not.toHaveBeenCalled();
});
