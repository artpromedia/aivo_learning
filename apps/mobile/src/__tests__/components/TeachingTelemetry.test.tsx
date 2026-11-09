import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { Button } from "react-native";
import { TeachingTelemetryProvider, useTeachingTelemetry } from "../../components/teaching/TeachingTelemetry";

function Actions() {
  const telemetry = useTeachingTelemetry();
  return <Button title="act" onPress={() => {
    telemetry.beatViewed({ segmentId: "seg", beat: 1 });
    telemetry.guidedAttempt({ segmentId: "seg", pickedCount: 1, correct: true });
    telemetry.misconceptionAnswered({ segmentId: "seg", correct: false });
    telemetry.reteachViewed({ segmentId: "seg" });
    telemetry.skipped({ segmentId: "seg", stage: "model" });
    telemetry.cursor({ segmentId: "seg", stage: "guided", beat: 0 });
  }} />;
}

it("sends validated teaching actions and no-ops without a provider", () => {
  const onTeachingEvent = jest.fn();
  const api = render(<TeachingTelemetryProvider stepId="step" onTeachingEvent={onTeachingEvent}><Actions /></TeachingTelemetryProvider>);
  fireEvent.press(api.getByText("act"));
  expect(onTeachingEvent.mock.calls.map(([type]) => type)).toEqual([
    "teaching_beat_viewed",
    "teaching_guided_attempt",
    "teaching_misconception_answered",
    "teaching_reteach_viewed",
    "teaching_skipped",
    "teaching_cursor",
  ]);
  api.unmount();
  const preview = render(<Actions />);
  expect(() => fireEvent.press(preview.getByText("act"))).not.toThrow();
});
