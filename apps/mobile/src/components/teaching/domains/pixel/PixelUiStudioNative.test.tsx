import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { generatePixelSegment } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { uiEventFlowModelSchema } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-ui-model.js";
import { UI_FOCUSES } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-ui-scenarios.js";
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
describe("native pixel UI-event studio", () => {
  it.each(UI_FOCUSES)("%s renders UI event state and a complete unscored cycle", async focus => {
    const segment = generatePixelSegment({ kind: "ui_event_flow", focus, scenario: "oak-interface", gradeBand: "68" }, { segmentId: "native-ui-" + focus })!;
    const model = uiEventFlowModelSchema.parse(segment.model), onDone = jest.fn();
    const view = render(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={onDone} />);
    await act(async () => {});
    const press = (id: string) => fireEvent.press(view.getByTestId(id));
    expect(view.getByTestId("pixel-ui-state")).toBeTruthy();
    expect(view.getByTestId("pixel-ui-event").props.children).toBe("");
    expect(view.getByTestId("pixel-ui-focus").props.children).toBe("");
    expect(view.queryByTestId("pixel-ui-code")).toBeNull(); press("pixel-ui-code-toggle"); expect(view.getByTestId("pixel-ui-code")).toBeTruthy();
    for (let i = 1; i < model.beats.length; i++) {
      press("teaching-next");
      expect(view.getByTestId("pixel-ui-preview").props.children).toBe(model.beats[i]!.state.derived.snapshot.preview);
    }
    const final = model.beats.at(-1)!.state.derived.snapshot;
    expect(view.getByTestId("pixel-ui-event").props.children).toBe(final.event ?? "");
    expect(view.getByTestId("pixel-ui-focus").props.children).toBe(final.focusPath.join(" → "));
    expect(view.getByTestId("pixel-ui-memory").props.children).toBe(JSON.stringify({ count: final.count, mode: final.mode, status: final.status }));
    press("pixel-ui-code-toggle"); expect(view.queryByTestId("pixel-ui-code")).toBeNull();
    press("teaching-skip");
    expect(view.getByTestId("pixel-ui-event").props.children).toBe("");
    expect(view.getByTestId("pixel-ui-focus").props.children).toBe("");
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
