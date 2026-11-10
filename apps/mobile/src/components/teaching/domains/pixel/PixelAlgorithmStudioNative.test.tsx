import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { generatePixelSegment } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { algorithmTraceModelSchema } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-algorithm-model.js";
import { ALGORITHM_FOCUSES } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-algorithm-scenarios.js";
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
describe("native pixel algorithm studio", () => {
  it.each(ALGORITHM_FOCUSES)("%s renders algorithm counts and a complete unscored cycle", async focus => {
    const segment = generatePixelSegment({ kind: "algorithm_trace", focus, scenario: "garden-cards", gradeBand: "prek2" }, { segmentId: "native-algorithm-" + focus })!;
    const model = algorithmTraceModelSchema.parse(segment.model), onDone = jest.fn();
    const view = render(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={onDone} />);
    await act(async () => {});
    const press = (id: string) => fireEvent.press(view.getByTestId(id));
    expect(view.getByTestId("pixel-algorithm-state")).toBeTruthy();
    expect(view.getByTestId("pixel-algorithm-output").props.children).toBe("");
    expect(view.queryByTestId("pixel-algorithm-runs")).toBeNull();
    for (let i = 1; i < model.beats.length; i++) {
      press("teaching-next");
      if (model.beats[i]!.state.derived.snapshot.frames.length > 0) expect(view.getAllByText(/sum[(]/).length).toBeGreaterThan(1);
    }
    const final = model.beats.at(-1)!.state.derived.snapshot;
    expect(view.getByTestId("pixel-algorithm-output").props.children).toBe(final.result);
    expect(view.getByTestId("pixel-algorithm-comparisons").props.children).toContain(final.comparisons);
    expect(view.getByTestId("pixel-algorithm-operations").props.children).toContain(final.operations);
    if (focus === "compare-search") expect(view.getByTestId("pixel-algorithm-runs")).toBeTruthy();
    press("teaching-skip");
    expect(view.getByTestId("pixel-algorithm-output").props.children).toBe("");
    expect(view.queryByTestId("pixel-algorithm-runs")).toBeNull();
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
