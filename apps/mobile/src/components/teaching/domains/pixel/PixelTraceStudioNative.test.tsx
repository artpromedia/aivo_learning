import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { generatePixelSegment } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { textTraceModelSchema } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-trace-model.js";
import { TRACE_FOCUSES } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-trace-scenarios.js";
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
describe("native pixel text studio", () => {
  it.each(TRACE_FOCUSES)("%s renders a line debugger and a complete guided cycle", async focus => {
    const segment = generatePixelSegment({ kind: "text_trace", focus, scenario: "shell-counter", gradeBand: "prek2" }, { segmentId: "native-text-" + focus })!;
    const model = textTraceModelSchema.parse(segment.model), onDone = jest.fn();
    const view = render(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={onDone} />);
    await act(async () => {});
    const press = (id: string) => fireEvent.press(view.getByTestId(id));
    expect(view.getByTestId("pixel-text-state")).toBeTruthy();
    expect(view.getByTestId("pixel-instruction-next")).toBeDisabled();
    expect(view.getByTestId("teaching-play")).toBeDisabled();
    press("teaching-next"); press("teaching-next");
    expect(view.getByTestId("pixel-line-current").props.children).toContain("2");
    press("pixel-instruction-back");
    expect(view.getByTestId("pixel-line-current").props.children).toContain("1");
    press("pixel-instruction-next");
    expect(view.getByTestId("pixel-line-current").props.children).toContain("2");
    press("teaching-skip");
    expect(view.getByTestId("pixel-text-console").props.children).toBe("");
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
