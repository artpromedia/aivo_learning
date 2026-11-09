import * as React from "react";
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
async function mount(segment = fixtures["chrono-timeline"], overrides: Partial<TeachingStudioNativeProps> = {}) {
  const props: TeachingStudioNativeProps = { segment, tutorName: "Your guide", tutorColor: "unused", interestSlug: null, large: false, awaitingNext: false, onDone: jest.fn(), ...overrides };
  const ui = render(<ChronoTeachingStudioNative {...props} />);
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
