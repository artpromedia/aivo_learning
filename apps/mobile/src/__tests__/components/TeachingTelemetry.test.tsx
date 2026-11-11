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

/**
 * Mobile E2E run 43040626948, iOS shard 1: the lesson walk tapped Next 28
 * times on the reteach step ("Let's look again", Step 1 of 2) and the step
 * never advanced. The host screen hands the studio a handler whose identity
 * changes on every render and which stores the event in state (TutorStage's
 * inline queueShellEvent behind useLessonSession's teachingEvent). The
 * telemetry object used to be rebuilt whenever that handler changed, and a
 * studio reports "reteach viewed" from an effect that depends on the
 * telemetry object, so in reteach every report caused a render and every
 * render caused a report: the screen re-rendered without end, its buttons
 * were remounted under the learner's finger, and the outbox filled with
 * duplicate events.
 */
function HostLikeTutorStage({ sent, renders }: { sent: string[]; renders: { count: number } }) {
  const [, setLedger] = React.useState(0);
  renders.count += 1;
  // A new function every render that sets host state on every event.
  // The cap only keeps a regression a failed assertion instead of a test
  // process that runs out of memory (the loop has no other end).
  const onTeachingEvent = (eventType: string) => {
    sent.push(eventType);
    if (sent.length <= 50) setLedger((n) => n + 1);
  };
  return (
    <TeachingTelemetryProvider stepId="step" onTeachingEvent={onTeachingEvent}>
      <StudioInReteach />
    </TeachingTelemetryProvider>
  );
}
function StudioInReteach() {
  const telemetry = useTeachingTelemetry();
  const [stage, setStage] = React.useState<"misconception" | "reteach">("misconception");
  // The studios' own effect (TeachingStudioNative, MathSceneStudioNative, …).
  React.useEffect(() => {
    if (stage === "reteach") telemetry.reteachViewed({ segmentId: "seg" });
  }, [stage, telemetry]);
  return <Button title={stage === "reteach" ? "in reteach" : "show me why"} onPress={() => setStage("reteach")} />;
}

it("a host handler that changes identity and sets state on every event does not make a studio re-report without end", () => {
  const sent: string[] = [];
  const renders = { count: 0 };
  const errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    const api = render(<HostLikeTutorStage sent={sent} renders={renders} />);
    const before = renders.count;
    fireEvent.press(api.getByText("show me why"));
    expect(api.getByText("in reteach")).toBeTruthy();
    // One entry into reteach is one report…
    expect(sent).toEqual(["teaching_reteach_viewed"]);
    // …and the host renders once for it, not until React gives up.
    expect(renders.count - before).toBeLessThanOrEqual(2);
    expect(errors.mock.calls.filter(([message]) => /Maximum update depth/.test(String(message)))).toEqual([]);
  } finally {
    errors.mockRestore();
  }
});

it("the telemetry object keeps its identity when only the host handler changes, and still calls the latest handler", () => {
  const seen: unknown[] = [];
  function Probe() {
    const telemetry = useTeachingTelemetry();
    seen.push(telemetry);
    return <Button title="report" onPress={() => telemetry.reteachViewed({ segmentId: "seg" })} />;
  }
  const first = jest.fn();
  const second = jest.fn();
  const api = render(<TeachingTelemetryProvider stepId="step" onTeachingEvent={first}><Probe /></TeachingTelemetryProvider>);
  api.rerender(<TeachingTelemetryProvider stepId="step" onTeachingEvent={second}><Probe /></TeachingTelemetryProvider>);
  expect(seen.length).toBeGreaterThanOrEqual(1);
  expect(new Set(seen).size).toBe(1);
  fireEvent.press(api.getByText("report"));
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledWith("teaching_reteach_viewed", "step", { segmentId: "seg" });
  // A different step is a different telemetry scope.
  api.rerender(<TeachingTelemetryProvider stepId="next-step" onTeachingEvent={second}><Probe /></TeachingTelemetryProvider>);
  expect(new Set(seen).size).toBe(2);
});
