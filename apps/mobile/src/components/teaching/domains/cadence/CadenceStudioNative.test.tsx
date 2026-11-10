import * as React from "react";
import { act, fireEvent, render, cleanup } from "@testing-library/react-native";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";
import { AccessibilityInfo, Text } from "react-native";
import type { TeachingSegment } from "@aivo/lesson-shell/client";
import { CadenceStateView } from "./CadenceStateView";
import { CadenceStudioNative } from "./CadenceStudioNative";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";
import { cadencePracticeEvidence } from "./useCadence";
import { fixtures } from "./fixtures.test-helper";
import type { Model, PitchState } from "./view-types";
jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
afterEach(() => { cleanup(); jest.restoreAllMocks(); jest.useRealTimers(); });
async function mount(index = 0, provider = true, initialCursor?: { stage: string; beat: number }) {
  const send = jest.fn(), done = jest.fn(), cursor = jest.fn(), segment = fixtures[index] as unknown as TeachingSegment;
  const studio = <CadenceStudioNative segment={segment} tutorName="Cadence" tutorColor={C.slateInk2} interestSlug={null} large={false} awaitingNext={false} initialCursor={initialCursor} onCursorChange={cursor} onDone={done} />;
  const api = render(provider ? <TeachingTelemetryProvider stepId="step" onTeachingEvent={send}>{studio}</TeachingTelemetryProvider> : studio);
  await act(async () => {});
  return { ...api, send, done, cursor, model: segment.model as unknown as Model };
}
fixtures.forEach((fixture, index) => it("renders and guides " + fixture.model.kind, async () => {
  const api = await mount(index), { model } = api;
  expect(api.getByTestId("cadence-" + model.kind)).toBeTruthy();
  expect(api.send.mock.calls.filter(([type]) => type === "teaching_beat_viewed")).toHaveLength(1);
  fireEvent.press(api.getByTestId("cadence-skip"));
  expect(api.queryByTestId("cadence-feedback")).toBeNull();
  expect(api.getByTestId("cadence-choice-0").props.accessibilityState).toEqual(api.getByTestId("cadence-choice-1").props.accessibilityState);
  fireEvent.press(api.getByTestId("cadence-choice-" + ((model.guided.correct + 1) % 3)));
  fireEvent.press(api.getByTestId("cadence-choice-" + model.guided.correct));
  const attempts = api.send.mock.calls.filter(([type]) => type === "teaching_guided_attempt");
  expect(attempts).toHaveLength(2);
  expect(attempts[0]![2]).toMatchObject({ pickedCount: 1, correct: false, hintIndex: 1 });
  expect(attempts[1]![2]).toMatchObject({ pickedCount: 2, correct: true, hintIndex: 1 });
  expect(api.send.mock.calls.filter(([type]) => type === "teaching_skipped")).toHaveLength(1);
}));
it("runs the full unscored flow and emits one event per action", async () => {
  const api = await mount(), { model } = api;
  const press = (id: string) => fireEvent.press(api.getByTestId(id));
  press("cadence-skip"); press("cadence-choice-" + model.guided.correct); press("cadence-task-next"); press("cadence-no"); press("cadence-reteach");
  expect(api.send.mock.calls.filter(([type]) => type === "teaching_misconception_answered")).toHaveLength(1);
  expect(api.send.mock.calls.filter(([type]) => type === "teaching_reteach_viewed")).toHaveLength(1);
  for (let i = 1; i < model.misconception.reteach.length; i++) press("cadence-next");
  press("cadence-turn"); press("cadence-choice-" + model.misconception.fresh.correct); press("cadence-task-next");
  press("cadence-create-" + model.create.options[0]!.id); press("cadence-save"); press("cadence-create-next"); press("cadence-done"); press("cadence-done");
  expect(api.done).toHaveBeenCalledTimes(1);
  expect(cadencePracticeEvidence(true, 1, 0)).toEqual({ kind: "guided_practice", masteryEligible: false });
});
it("restores and publishes the exact server stage and beat", async () => {
  const api = await mount(2, true, { stage: "reteach", beat: 1 });
  expect(api.getByText(api.model.misconception.reteach[1]!.caption)).toBeTruthy();
  expect(api.cursor).toHaveBeenLastCalledWith({ stage: "reteach", beat: 1 });
  fireEvent.press(api.getByTestId("cadence-turn"));
  expect(api.getByTestId("cadence-studio-fresh")).toBeTruthy();
  expect(api.cursor).toHaveBeenLastCalledWith({ stage: "fresh", beat: 0 });
});
it.each(["guided", "misconception", "fresh", "create", "done"])("restores stage %s", async stage => {
  const api = await mount(0, true, { stage, beat: 0 });
  expect(api.getByTestId("cadence-studio-" + stage)).toBeTruthy();
  expect(api.cursor).toHaveBeenCalledTimes(1);
});
it("works without a telemetry provider", async () => {
  const api = await mount(0, false);
  fireEvent.press(api.getByTestId("cadence-skip")); fireEvent.press(api.getByTestId("cadence-choice-" + api.model.guided.correct));
  expect(api.send).not.toHaveBeenCalled();
});
it("plays and pauses steps only on request", async () => {
  jest.useFakeTimers(); jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  const api = await mount();
  act(() => jest.advanceTimersByTime(5000)); expect(api.getByText(api.model.beats[0]!.caption)).toBeTruthy();
  fireEvent.press(api.getByTestId("cadence-play")); act(() => jest.advanceTimersByTime(5000));
  expect(api.getByText(api.model.beats[1]!.caption)).toBeTruthy();
  fireEvent.press(api.getByTestId("cadence-play")); act(() => jest.advanceTimersByTime(5000));
  expect(api.getByText(api.model.beats[1]!.caption)).toBeTruthy();
});
it("disables automatic stepping for reduced motion", async () => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  const api = await mount();
  expect(api.getByTestId("cadence-play").props.accessibilityState.disabled).toBe(true);
  fireEvent.press(api.getByTestId("cadence-next"));
  expect(api.getByText(api.model.beats[1]!.caption)).toBeTruthy();
});

it("reads staff positions as sentences without naming the asked pitch", () => {
  const state = (fixtures[2]!.model as unknown as Model).guided.state;
  const api = render(<CadenceStateView kind="staff_reader" state={state} task focus="note_name" />);
  expect(api.getByText("No key signature.")).toBeTruthy();
  expect(api.getByText(/^Note 1: (?:on|in) /)).toBeTruthy();
  expect(api.queryByText(/staff step|Written key signs| · |in bar 1/)).toBeNull();
  (state as import("./view-types").StaffState).derived.names.forEach(name => expect(api.queryByText(name)).toBeNull());
});
it("provides visible timed listening clues and pitch patterns", async () => {
  const api = await mount(7); fireEvent.press(api.getByTestId("cadence-skip"));
  expect(api.getByText("At 0 seconds, look at these parts.")).toBeTruthy();
  expect(api.getAllByText(/beats per minute/).length).toBeGreaterThan(0);
  expect(api.getAllByText(/plays/).length).toBeGreaterThan(0);
});

it("formats fractional beat lengths as words", () => {
  function Fraction() {
    const t = useTranslations("learner.lesson.teaching.domains.cadence");
    return <Text>{t("beatLength", { part: "half", count: 0.5 })}</Text>;
  }
  expect(render(<Fraction />).getByText("half a beat")).toBeTruthy();
});

it("describes pitch positions without stating the highest named pitch", () => {
  const model = fixtures[3]!.model as unknown as Model, state = model.guided.state as PitchState;
  const api = render(<CadenceStateView kind="pitch_contour" state={state} task focus="highest_note" />);
  const asked = state.derived.names[state.notes.findIndex(n => n.midi === Math.max(...state.notes.map(n => n.midi)))]!;
  expect(api.queryByText(new RegExp(asked))).toBeNull();
  expect(api.getByText(/treble staff with no key signature/)).toBeTruthy();
  expect(api.getAllByText(/^Note \d+:/)).toHaveLength(state.notes.length);
});
