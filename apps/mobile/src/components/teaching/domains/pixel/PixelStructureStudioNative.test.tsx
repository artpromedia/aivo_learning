import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { generatePixelSegment } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { dataStructureModelSchema } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-structure-model.js";
import { STRUCTURE_FOCUSES } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-structure-scenarios.js";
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
describe("native pixel structure studio", () => {
  it.each(STRUCTURE_FOCUSES)("%s renders memory and a complete unscored structure cycle", async focus => {
    const segment = generatePixelSegment({ kind: "data_structure", focus, scenario: "shell-tray", gradeBand: "prek2" }, { segmentId: "native-structure-" + focus })!;
    const model = dataStructureModelSchema.parse(segment.model), onDone = jest.fn();
    const view = render(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={onDone} />);
    await act(async () => {});
    const press = (id: string) => fireEvent.press(view.getByTestId(id));
    expect(view.getByTestId("pixel-structure-state")).toBeTruthy();
    expect(view.getByTestId("pixel-structure-output").props.children).toBe("");
    if (focus === "bit-value") expect(view.getByTestId("pixel-structure-bits")).toBeTruthy();
    if (focus === "encoding") expect(view.getByTestId("pixel-structure-codebooks")).toBeTruthy();
    for (let i = 1; i < model.beats.length; i++) press("teaching-next");
    expect(view.getByTestId("pixel-structure-output").props.children).toBe(model.beats.at(-1)!.state.derived.snapshot.output);
    if (focus === "bit-value" || focus === "encoding") expect(view.getByTestId("pixel-structure-bits")).toBeTruthy();
    press("teaching-skip");
    expect(view.getByTestId("pixel-structure-output").props.children).toBe("");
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
