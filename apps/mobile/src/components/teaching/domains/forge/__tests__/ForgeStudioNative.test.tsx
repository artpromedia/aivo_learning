import * as React from "react";
import { TeachingTelemetryProvider } from "../../../TeachingTelemetry";
import { fireEvent, render } from "@testing-library/react-native";
import { generateForgeSegment } from "@aivo/lesson-shell/client";
import type { ForgeModel } from "@aivo/lesson-shell/client";
import { getTeachingStudioForKind } from "../../registry";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
const SPECS = {
  forge_design_cycle: { focus: "iterate", scenario: "water-filter", gradeBand: "68" },
  forge_structure: { focus: "truss", scenario: "king-post-60", gradeBand: "912" },
  forge_mechanism: { focus: "lever", scenario: "crowbar", gradeBand: "68" },
  forge_circuit: { focus: "led_resistor", scenario: "red-led-5v", gradeBand: "68" },
} as const;
function setup(kind: keyof typeof SPECS, extra: Record<string, unknown> = {}, onTeachingEvent?: jest.Mock, detached = false) {
  const segment = generateForgeSegment(SPECS[kind], { segmentId: `native-${kind}` })!;
  const Studio = getTeachingStudioForKind(kind)!;
  const props = { segment, tutorName: "Forge", tutorColor: "currentColor", interestSlug: null, large: false, awaitingNext: false, onDone: jest.fn(), ...extra };
  return { ...render(detached ? <><TeachingTelemetryProvider stepId="other" onTeachingEvent={onTeachingEvent}>{null}</TeachingTelemetryProvider><Studio {...props} /></> : onTeachingEvent ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={onTeachingEvent}><Studio {...props} /></TeachingTelemetryProvider> : <Studio {...props} />), props, model: (props.segment as typeof segment).model as unknown as ForgeModel };
}
describe("ForgeStudioNative", () => {
  for (const kind of Object.keys(SPECS) as (keyof typeof SPECS)[]) it(`does not dispatch outside a provider for ${kind}`, () => {
    const events = jest.fn();
    const { model, getByTestId } = setup(kind, {}, events, true);
    const click = (id: string) => fireEvent.press(getByTestId(id));
    click("teaching-skip");
    click(`teaching-choice-${model.guided.correct}`);
    click("teaching-guided-next");
    click("teaching-claim-yes");
    click("teaching-reteach");
    expect(events).not.toHaveBeenCalled();
  });
  for (const kind of Object.keys(SPECS) as (keyof typeof SPECS)[]) {
    for (const stage of ["model", "reteach", "guided", "misconception", "fresh", "done"]) it(`restores ${kind} at ${stage} and reports only moves`, () => {
      const onCursorChange = jest.fn();
      const { getByTestId, model } = setup(kind, { initialCursor: { stage, beat: stage === "model" || stage === "reteach" ? 1 : 0 }, onCursorChange });
      expect(onCursorChange).not.toHaveBeenCalled();
      if (stage === "model" || stage === "reteach") {
        const beats = stage === "model" ? model.beats : model.misconception.reteach;
        expect(getByTestId("teaching-caption").props.children).toBe(beats[Math.min(1, beats.length - 1)]!.caption);
        fireEvent.press(getByTestId(beats.length > 2 ? "teaching-next" : "teaching-your-turn"));
        expect(onCursorChange).toHaveBeenCalledTimes(1);
        expect(onCursorChange).toHaveBeenLastCalledWith({ stage: beats.length > 2 ? stage : stage === "model" ? "guided" : "fresh", beat: beats.length > 2 ? 2 : 0 });
      } else {
        expect(getByTestId(`teaching-studio-${stage}${stage === "guided" || stage === "fresh" ? `-${stage}` : ""}`)).toBeTruthy();
      }
    });
    it(`falls back on an invalid cursor for ${kind}`, () => {
      const { getByTestId, model } = setup(kind, { initialCursor: { stage: "invalid", beat: -4 } });
      expect(getByTestId("teaching-caption").props.children).toBe(model.beats[0]!.caption);
    });
  }

  for (const kind of Object.keys(SPECS) as (keyof typeof SPECS)[]) it(`emits each unscored action once for ${kind}`, () => {
    const events = jest.fn();
    const { model, getByTestId } = setup(kind, {}, events);
    const press = (id: string) => fireEvent.press(getByTestId(id));
    const calls = (type: string) => events.mock.calls.filter(([event]) => event === type);
    expect(calls("teaching_beat_viewed")).toHaveLength(1);
    press("teaching-next");
    expect(calls("teaching_beat_viewed")).toHaveLength(2);
    press("teaching-skip");
    expect(calls("teaching_skipped")).toHaveLength(1);
    press(`teaching-choice-${(model.guided.correct + 1) % 3}`);
    press(`teaching-choice-${model.guided.correct}`);
    expect(calls("teaching_guided_attempt")).toHaveLength(2);
    expect(calls("teaching_guided_attempt")[0]![2]).toMatchObject({ pickedCount: 1, correct: false, hintIndex: 1 });
    expect(calls("teaching_guided_attempt")[1]![2]).toMatchObject({ pickedCount: 2, correct: true, hintIndex: 1 });
    press("teaching-guided-next");
    press("teaching-claim-no");
    expect(calls("teaching_misconception_answered")).toHaveLength(1);
    expect(calls("teaching_misconception_answered")[0]![2]).toMatchObject({ correct: !model.misconception.claimHolds });
    press("teaching-reteach");
    expect(calls("teaching_reteach_viewed")).toHaveLength(1);
    expect(calls("teaching_beat_viewed")).toHaveLength(3);
    expect(events.mock.calls.every(([type]) => type.startsWith("teaching_"))).toBe(true);
  });

  for (const kind of Object.keys(SPECS) as (keyof typeof SPECS)[]) it(`renders ${kind} from the engine and completes its guided check`, () => {
    const { getByTestId, getAllByTestId, queryByTestId, props, model } = setup(kind);
    expect(getByTestId("teaching-caption").props.children).toBe(model.beats[0]!.caption);
    expect(getByTestId("forge-figure").props.accessibilityLabel).toBe(model.beats[0]!.state.derived.figure.alt);
    expect(getAllByTestId("forge-row")).toHaveLength(model.beats[0]!.state.derived.rows.length);
    expect(queryByTestId("teaching-choice-0")).toBeNull();
    fireEvent.press(getByTestId("teaching-skip"));
    expect(queryByTestId("forge-verdict")).toBeNull();
    fireEvent.press(getByTestId(`teaching-choice-${(model.guided.correct + 1) % 3}`));
    expect(getByTestId("teaching-hint")).toBeTruthy();
    fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`));
    expect(getByTestId("teaching-guided-right")).toBeTruthy();
    fireEvent.press(getByTestId("teaching-guided-next"));
    expect(getByTestId("teaching-studio-misconception")).toBeTruthy();
    expect(props.onDone).not.toHaveBeenCalled();
  });
  it("walks misconception, reteach, fresh and Done once without scoring, with large text and a static view", () => {
    const { getByTestId, getByText, props, model } = setup("forge_circuit", { large: true });
    fireEvent.press(getByText("See all steps"));
    expect(getByTestId("teaching-static")).toBeTruthy();
    fireEvent.press(getByText("Back to one step at a time"));
    fireEvent.press(getByTestId("teaching-skip")); fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
    fireEvent.press(getByTestId("teaching-claim-no")); fireEvent.press(getByTestId("teaching-reteach"));
    for (let i = 1; i < model.misconception.reteach.length; i++) fireEvent.press(getByTestId("teaching-next"));
    fireEvent.press(getByTestId("teaching-your-turn")); fireEvent.press(getByTestId(`teaching-choice-${model.misconception.fresh.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
    fireEvent.press(getByTestId("teaching-done")); fireEvent.press(getByTestId("teaching-done"));
    expect(props.onDone).toHaveBeenCalledTimes(1);
  });
});
