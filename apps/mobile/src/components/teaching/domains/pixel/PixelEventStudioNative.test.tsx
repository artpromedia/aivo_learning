import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { generatePixelSegment } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { blockEventsModelSchema } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-event-model.js";
import { EVENT_FOCUSES } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-event-scenarios.js";
import { PixelStudioNative } from "./PixelStudioNative";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
jest.mock("@mobile/i18n", () => ({
  useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
    const mobile = jest.requireActual<Record<string, unknown>>("../../../../messages/en.json");
    const web = jest.requireActual<Record<string, unknown>>("@messages/en.json");
    const lookup = (catalog: unknown) => (ns + "." + key).split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], catalog);
    const value = lookup(mobile) ?? lookup(web);
    if (typeof value !== "string") throw new Error("Missing translation: " + key);
    return Object.entries(values ?? {}).reduce((s, [k, v]) => s.replaceAll("{" + k + "}", String(v)), value);
  },
}));
describe("native pixel event studio", () => {
  it.each(EVENT_FOCUSES)("%s renders a sprite, event blocks and a complete guided cycle", async focus => {
    const segment = generatePixelSegment({ kind: "block_events", focus, scenario: "garden-bells", gradeBand: "prek2" }, { segmentId: "native-events-" + focus })!;
    const model = blockEventsModelSchema.parse(segment.model), onDone = jest.fn();
    const view = render(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={onDone} />);
    await act(async () => {});
    const press = (id: string) => fireEvent.press(view.getByTestId(id));
    expect(view.getByTestId("pixel-event-state")).toBeTruthy();
    expect(view.getByTestId("pixel-sprite").props.accessibilityLabel).toContain(model.beats[0]!.state.derived.sprite.square);
    expect(view.getByText("when tap")).toBeTruthy();
    expect(view.getByTestId("teaching-play")).toBeDisabled();
    press("teaching-next"); expect(view.getByTestId("pixel-event-trace")).toBeTruthy();
    press("teaching-skip");
    expect(view.getByTestId("pixel-event-console").props.children).toBe("");
    expect(view.getByTestId("teaching-guided-next")).toBeDisabled();
    press("teaching-choice-" + (model.guided.correct + 1) % 3);
    expect(view.getByTestId("teaching-hint")).toBeTruthy();
    press("teaching-choice-" + model.guided.correct); press("teaching-guided-next");
    press("teaching-claim-no"); expect(view.getByText(model.misconception.feedbackNo)).toBeTruthy();
    press("teaching-reteach"); press("teaching-next"); press("teaching-your-turn");
    press("teaching-choice-" + model.misconception.fresh.correct); press("teaching-guided-next");
    expect(onDone).not.toHaveBeenCalled();
    press("teaching-done"); press("teaching-done"); expect(onDone).toHaveBeenCalledTimes(1);
  });
});
