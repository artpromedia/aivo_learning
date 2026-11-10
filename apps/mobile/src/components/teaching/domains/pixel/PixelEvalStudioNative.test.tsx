import * as React from "react";
import { AccessibilityInfo, Text } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { generateModelEvalModel, evalModelSchema, EVAL_FOCUSES, type TeachingSegment } from "@aivo/lesson-shell/client";
import { PixelStudioNative } from "./PixelStudioNative";
import { PixelEvalStateView } from "./PixelEvalStateView";
import { pixelTeachingDomain } from "./index";
import { TeachingTelemetryProvider } from "@mobile/components/teaching/TeachingTelemetry";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
jest.mock("@mobile/i18n", () => ({
  useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
    const messages = require("../../../../messages/en.json"), web = require("@messages/en.json");
    const lookup = (catalog: unknown) => (ns + "." + key).split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], catalog);
    const value = lookup(messages) ?? lookup(web);
    if (typeof value !== "string") throw new Error("Missing translation: " + key);
    return Object.entries(values ?? {}).reduce((s, [k, v]) => s.replaceAll("{" + k + "}", String(v)), value);
  },
}));
describe("native pixel model evaluation studio", () => {
  it.each(EVAL_FOCUSES)("%s renders a split-aware model board and derived facts and an unscored telemetry cycle", async focus => {
    const model = evalModelSchema.parse(generateModelEvalModel({ kind: "model_eval", focus, scenario: "lab-workbench", gradeBand: "68" }, "eval-" + focus));
    const segment = { version: "teaching-segment/v1", segmentId: "eval-" + focus, domain: "coding", model } as unknown as TeachingSegment;
    const onDone = jest.fn(), events = jest.fn();
    expect(pixelTeachingDomain.kinds).toContain("model_eval");
    const view = render(<TeachingTelemetryProvider stepId="teach" onTeachingEvent={events}><PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={onDone} /></TeachingTelemetryProvider>);
    await act(async () => {});
    const click = (id: string) => fireEvent.press(view.getByTestId(id));
    const text = (id: string) => view.getByTestId(id).props.children;
    expect(view.getByTestId("pixel-eval-board")).toBeTruthy();
    if (focus === "chart-guess") {
      expect(view.getByTestId("pixel-eval-chart")).toBeTruthy();
      expect(view.getByTestId("pixel-eval-point-0").props.style).toMatchObject({ left: 0, top: 112 });
      expect(view.getByTestId("pixel-eval-point-2").props.style).toMatchObject({ left: 232, top: 0 });
    }
    for (const split of ["train", "validation", "test"] as const) expect(view.getByTestId("pixel-eval-" + split).findAllByType(Text)).toHaveLength(model.beats[0]!.state.program[split].length + 1);
    expect(text("pixel-eval-sandbox")).toContain("Fixture models only");
    expect(view.queryByTestId("pixel-eval-code")).toBeNull();
    click("pixel-eval-code-toggle"); expect(view.getByTestId("pixel-eval-code")).toBeTruthy();
    const payloads = (type: string) => events.mock.calls.filter(call => call[0] === type).map(call => call[2]);
    expect(text("pixel-eval-result")).toBe("");
    expect(payloads("teaching_beat_viewed")).toEqual([{ segmentId: segment.segmentId, beat: 0, beatId: model.beats[0]!.id, stage: "model" }]);
    for (let i = 1; i < model.beats.length; i++) {
      click("teaching-next");
      expect(text("pixel-eval-result")).toBe(model.beats[i]!.state.derived.snapshot.result ?? "");
    }
    expect(payloads("teaching_beat_viewed")).toHaveLength(model.beats.length);
    const final = model.beats.at(-1)!.state.derived.snapshot;
    expect(view.getByTestId("pixel-eval-metrics").findAllByType(Text)).toHaveLength(final.metrics.length + final.predictions.length + 1);
    expect(view.getByTestId("pixel-eval-facts").findAllByType(Text)).toHaveLength(final.facts.length + 1);
    click("teaching-skip");
    expect(text("pixel-eval-result")).toBe("");
    expect(payloads("teaching_skipped")).toEqual([{ segmentId: segment.segmentId, stage: "model" }]);
    click("teaching-choice-" + (model.guided.correct + 1) % 3);
    click("teaching-choice-" + model.guided.correct);
    expect(payloads("teaching_guided_attempt")).toEqual([
      { segmentId: segment.segmentId, taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
      { segmentId: segment.segmentId, taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 },
    ]);
    click("teaching-guided-next"); click("teaching-claim-yes"); click("teaching-claim-no");
    expect(payloads("teaching_misconception_answered")).toEqual([
      { segmentId: segment.segmentId, claimId: model.misconception.id, correct: model.misconception.claimHolds },
      { segmentId: segment.segmentId, claimId: model.misconception.id, correct: !model.misconception.claimHolds },
    ]);
    click("teaching-reteach");
    expect(payloads("teaching_reteach_viewed")).toEqual([{ segmentId: segment.segmentId }]);
    expect(text("pixel-eval-result")).toBe(model.misconception.reteach[0]!.state.derived.snapshot.result);
    click("teaching-next");
    expect(text("pixel-eval-result")).toBe(model.misconception.reteach[1]!.state.derived.snapshot.result);
    click("teaching-your-turn");
    expect(text("pixel-eval-result")).toBe("");
    click("teaching-choice-" + model.misconception.fresh.correct);
    expect(payloads("teaching_guided_attempt")[2]).toEqual({ segmentId: segment.segmentId, taskId: model.misconception.fresh.id, pickedCount: 1, correct: true, hintIndex: 0 });
    click("teaching-guided-next"); expect(onDone).not.toHaveBeenCalled();
    click("teaching-done"); click("teaching-done"); expect(onDone).toHaveBeenCalledTimes(1);
  });
  it("works without a telemetry provider", async () => {
    const model = generateModelEvalModel({ kind: "model_eval", focus: "chart-guess", scenario: "lab-workbench", gradeBand: "68" }, "no-provider")!;
    const segment = { version: "teaching-segment/v1", segmentId: "no-provider", domain: "coding", model } as unknown as TeachingSegment;
    const view = render(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={jest.fn()} />);
    await act(async () => {});
    fireEvent.press(view.getByTestId("teaching-skip"));
    fireEvent.press(view.getByTestId("teaching-choice-" + model.guided.correct));
    expect(view.getByTestId("teaching-guided-right")).toBeTruthy();
  });
  it("renders empty and missing-evidence model states without inventing facts", () => {
    const state = { evaluation: "workbench" as const, program: { caseId: "empty", dataVersion: "empty-v1", modelVersion: "empty-v1", train: [], validation: [], test: [], candidates: [], pipeline: [] }, derived: { snapshot: { result: null as string | null, facts: [] }, trace: [] } };
    const view = render(<PixelEvalStateView state={state} large />);
    expect(view.getByTestId("pixel-eval-result").props.children).toBe("");
    expect(view.getByTestId("pixel-eval-facts").findAllByType(Text)).toHaveLength(1);
    state.derived.snapshot.result = "empty: no independent evidence";
    view.rerender(<PixelEvalStateView state={state} large />);
    expect(view.getByTestId("pixel-eval-result").props.children).toBe("empty: no independent evidence");
  });
});
