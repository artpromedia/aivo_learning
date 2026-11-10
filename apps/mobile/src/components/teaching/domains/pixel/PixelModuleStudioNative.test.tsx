import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { generatePixelSegment } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { moduleContractModelSchema } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-module-model.js";
import { MODULE_FOCUSES } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-module-scenarios.js";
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
describe("native pixel module studio", () => {
  it.each(MODULE_FOCUSES)("%s renders procedure state and a complete unscored cycle", async focus => {
    const segment = generatePixelSegment({ kind: "module_contract", focus, scenario: "garden-module", gradeBand: "68" }, { segmentId: "native-module-" + focus })!;
    const model = moduleContractModelSchema.parse(segment.model), onDone = jest.fn();
    const view = render(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={onDone} />);
    await act(async () => {});
    const press = (id: string) => fireEvent.press(view.getByTestId(id));
    expect(view.getByTestId("pixel-module-state")).toBeTruthy();
    expect(view.getByTestId("pixel-module-return").props.children).toBe("");
    expect(view.getByTestId("pixel-module-error").props.children).toBe("");
    for (let i = 1; i < model.beats.length; i++) {
      press("teaching-next");
      if (model.beats[i]!.state.derived.stack.length) expect(view.getByText(model.beats[i]!.state.derived.stack[0]!)).toBeTruthy();
    }
    const final = model.beats.at(-1)!.state.derived;
    expect(view.getByTestId("pixel-module-return").props.children).toBe(final.returnLabel);
    expect(view.getByTestId("pixel-module-caller").props.children).toBe(JSON.stringify(final.snapshot.variables));
    expect(view.getByTestId("pixel-module-object").props.children).toBe(JSON.stringify(final.snapshot.object));
    expect(view.getByTestId("pixel-module-console").props.children).toBe(final.snapshot.console.join(", "));
    expect(view.getByTestId("pixel-module-error").props.children).toBe(final.snapshot.error ?? "");
    press("teaching-skip");
    expect(view.getByTestId("pixel-module-return").props.children).toBe("");
    expect(view.getByTestId("pixel-module-error").props.children).toBe("");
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
