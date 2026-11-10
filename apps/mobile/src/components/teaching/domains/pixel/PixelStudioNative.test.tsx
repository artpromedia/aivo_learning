import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { generatePixelSegment } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { commandGridModelSchema } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-grid-model.js";
import { GRID_FOCUSES, type GridFocus } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-grid-scenarios.js";
import { PixelStudioNative } from "./PixelStudioNative";
import { pixelTeachingDomain } from "./index";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
jest.mock("@mobile/i18n", () => ({
  useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
    const messages = jest.requireActual<Record<string, unknown>>("../../../../messages/en.json");
    const web = jest.requireActual<Record<string, unknown>>("@messages/en.json");
    const lookup = (catalog: unknown) => (ns + "." + key).split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], catalog);
    const value = lookup(messages) ?? lookup(web);
    if (typeof value !== "string") throw new Error("Missing translation: " + key);
    return Object.entries(values ?? {}).reduce((s, [k, v]) => s.replaceAll("{" + k + "}", String(v)), value);
  },
}));
async function setup(focus: GridFocus = "follow-cards", cursorKey?: string, interestSlug: string | null = null) {
  const segment = generatePixelSegment({ kind: "command_grid", focus, scenario: focus === "sequence" ? "two-cards-home" : "parcel-corner", gradeBand: "prek2" }, { segmentId: "native-" + focus })!;
  const model = commandGridModelSchema.parse(segment.model), onDone = jest.fn();
  const view = render(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={interestSlug} large awaitingNext={false} cursorKey={cursorKey} onDone={onDone} />);
  await act(async () => {});
  return { view, model, onDone };
}
describe("native pixel command grid", () => {
  it.each(GRID_FOCUSES)("%s renders and completes a guided, claim, reteach and fresh cycle without scoring", async focus => {
    expect(pixelTeachingDomain.kinds).toEqual(["command_grid", "block_events", "text_trace", "debug_test", "data_structure", "algorithm_trace", "module_contract", "ui_event_flow"]);
    const { view, model, onDone } = await setup(focus);
    const press = (id: string) => fireEvent.press(view.getByTestId(id));
    expect(view.getByTestId("pixel-state")).toBeTruthy();
    expect(view.getByTestId("pixel-robot")).toBeTruthy();
    expect(view.getByTestId("pixel-robot").props.accessibilityLabel).toContain(model.beats[0]!.state.derived.square);
    expect(view.getByText(model.beats[0]!.state.derived.square)).toBeTruthy();
    expect(view.getByTestId("pixel-trace")).toBeTruthy();
    expect(view.getByTestId("teaching-play")).toBeDisabled();
    expect(view.queryByTestId("teaching-choice-0")).toBeNull();
    press("teaching-next"); press("teaching-skip");
    expect(view.getByTestId("teaching-guided-next")).toBeDisabled();
    press("teaching-choice-" + (model.guided.correct + 1) % 3);
    expect(view.getByTestId("teaching-hint")).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    press("teaching-choice-" + model.guided.correct);
    expect(view.getByTestId("teaching-guided-right")).toBeTruthy();
    press("teaching-guided-next");
    expect(view.getByTestId("teaching-reteach")).toBeDisabled();
    press("teaching-claim-yes"); expect(view.getByText(model.misconception.feedbackYes)).toBeTruthy();
    press("teaching-claim-no"); expect(view.getByText(model.misconception.feedbackNo)).toBeTruthy();
    press("teaching-reteach"); press("teaching-next"); press("teaching-your-turn");
    press("teaching-choice-" + model.misconception.fresh.correct);
    press("teaching-guided-next"); expect(onDone).not.toHaveBeenCalled();
    press("teaching-done"); press("teaching-done"); expect(onDone).toHaveBeenCalledTimes(1);
    expect(view.queryByText(/mastery|score:\s*\d|points earned/i)).toBeNull();
  });
  it("offers static steps, a plain version and in-session cursor resume", async () => {
    const { view, model } = await setup("sequence", "native-resume", "space");
    fireEvent.press(view.getByTestId("teaching-use-plain"));
    expect(view.getByText(model.beats[0]!.caption)).toBeTruthy();
    fireEvent.press(view.getByTestId("teaching-next"));
    fireEvent.press(view.getByTestId("teaching-all"));
    expect(view.getByTestId("teaching-static")).toBeTruthy();
    expect(view.getAllByTestId("pixel-state")).toHaveLength(model.beats.length + 2);
    view.unmount();
    const resumed = await setup("sequence", "native-resume");
    expect(resumed.view.getByText(model.beats[1]!.caption)).toBeTruthy();
  });
  it("resets the player for another lesson segment", async () => {
    const { view, onDone } = await setup();
    fireEvent.press(view.getByTestId("teaching-skip"));
    const segment = generatePixelSegment({ kind: "command_grid", focus: "sequence", scenario: "two-cards-home", gradeBand: "prek2" }, { segmentId: "another-native-segment" })!;
    view.rerender(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large={false} awaitingNext={false} onDone={onDone} />);
    await act(async () => {});
    expect(view.getByTestId("teaching-studio-model")).toBeTruthy();
    expect(view.queryByTestId("teaching-choice-0")).toBeNull();
  });
  it("does not offer or apply a client override to a server realization", async () => {
    const { view, model, onDone } = await setup("sequence", "native-server-picture", "space");
    expect(view.getByTestId("teaching-use-plain")).toBeTruthy();
    const base = generatePixelSegment({ kind: "command_grid", focus: "sequence", scenario: "two-cards-home", gradeBand: "prek2" }, { segmentId: "native-sequence" })!;
    const segment = { ...base, realization: { variant: "plain" } };
    view.rerender(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug="space" large awaitingNext={false} onDone={onDone} />);
    await act(async () => {});
    expect(view.queryByTestId("teaching-use-plain")).toBeNull();
    expect(view.getByText(model.beats[0]!.caption)).toBeTruthy();
  });
});
